/**
 * Mezcla (spec §4): canal por sonido (creado al primer uso), bus por grupo y dos buses
 * de envío globales.
 *
 * Sonido → tira (filtro + drive) → inserts → ducking → level/pan → bus de grupo (y envíos A/B)
 * bus de grupo → inserts → ducking → level/pan → suma de grupos
 * suma de grupos → throws (FX en vivo, Fase 7) → envíos A/B
 * envíos A/B → retornos (después de la suma: nunca vuelven a los envíos; punto de falla 31)
 *
 * A = reverb y B = delay, compartidos (punto de falla 13: no uno por sonido).
 */
import type { Engine } from './engine';
import { FxSlotNode, hasInserts, InsertChain } from './fx/slot';
import type { FxContext } from './fx/types';
import { smoothSet } from './smoothing';
import { ToneStrip } from './strip';
import { DuckEnvelope } from './duck';
import {
  computeGates,
  dbToGain,
  GROUP_COUNT,
  type FxSlot,
  type Project,
  type Strip as StripParams,
} from '../state/projectModel';

class Strip {
  readonly input: GainNode;
  /** Ganancia propia del ducking, separada del `level` (punto de falla 29). */
  readonly duck: GainNode;
  readonly duckEnv: DuckEnvelope;
  private readonly ctx: BaseAudioContext;
  private readonly level: GainNode;
  private readonly panner: StereoPannerNode;
  /** Tira fija: solo en los canales de sonido. */
  private readonly tone: ToneStrip | null;
  /** Último nodo antes de los inserts (la tira o la entrada). */
  private readonly preInserts: AudioNode;
  private chain: InsertChain | null = null;
  private analyser: AnalyserNode | null = null;
  private gain = -1;
  private pan = Number.NaN;
  readonly sends: GainNode[] = [];

  constructor(
    ctx: BaseAudioContext,
    destination: AudioNode,
    sendBuses: AudioNode[] = [],
    withTone = false,
  ) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.duck = ctx.createGain();
    this.duckEnv = new DuckEnvelope(this.duck.gain);
    this.level = ctx.createGain();
    this.panner = ctx.createStereoPanner();
    this.tone = withTone ? new ToneStrip(ctx) : null;
    if (this.tone) this.input.connect(this.tone.input);
    this.preInserts = this.tone?.output ?? this.input;
    this.preInserts.connect(this.duck);
    this.duck.connect(this.level).connect(this.panner).connect(destination);
    for (const bus of sendBuses) {
      const g = ctx.createGain();
      g.gain.value = 0;
      this.panner.connect(g).connect(bus);
      this.sends.push(g);
    }
  }

  set(levelDb: number, pan: number, audible: boolean): void {
    const g = audible ? dbToGain(levelDb) : 0;
    if (g !== this.gain) {
      if (this.gain < 0) this.level.gain.value = g;
      else smoothSet(this.level.gain, g, this.ctx);
      this.gain = g;
    }
    const p = Math.max(-1, Math.min(1, pan / 50));
    if (p !== this.pan) {
      if (Number.isNaN(this.pan)) this.panner.pan.value = p;
      else smoothSet(this.panner.pan, p, this.ctx);
      this.pan = p;
    }
  }

  /** Envíos post-fader, 0–100 %. */
  setSends(values: number[]): void {
    values.forEach((v, i) => {
      const g = this.sends[i];
      if (g) smoothSet(g.gain, Math.max(0, Math.min(1, v / 100)), this.ctx);
    });
  }

  setTone(s: StripParams): void {
    this.tone?.set(s);
  }

  /** La cadena de inserts se arma recién cuando hace falta (canales vacíos no cuestan). */
  setInserts(slots: readonly FxSlot[], c: FxContext): void {
    if (!this.chain && !hasInserts(slots)) return;
    if (!this.chain) {
      this.chain = new InsertChain(this.ctx);
      this.preInserts.disconnect(this.duck);
      this.preInserts.connect(this.chain.input);
      this.chain.output.connect(this.duck);
    }
    this.chain.apply(slots, c);
  }

  /** Salida post-fader (sin los envíos): de acá graba el resampleo de un grupo. */
  get output(): AudioNode {
    return this.panner;
  }

  /** Medidor post-fader: se crea recién cuando la vista MIX lo pide. */
  meter(): AnalyserNode {
    if (!this.analyser) {
      this.analyser = this.ctx.createAnalyser();
      // ~21 ms: cubre el tiempo entre dos frames sin perder picos.
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0;
      this.panner.connect(this.analyser);
    }
    return this.analyser;
  }

  releaseMeter(): void {
    if (!this.analyser) return;
    this.panner.disconnect(this.analyser);
    this.analyser = null;
  }

  dispose(): void {
    this.chain?.dispose();
    this.tone?.dispose();
    this.releaseMeter();
    for (const n of [this.input, this.duck, this.level, this.panner, ...this.sends]) n.disconnect();
  }
}

export type DuckDest =
  { kind: 'sound'; group: number; sound: number } | { kind: 'group'; group: number };
type DuckRoute = { dest: DuckDest; amount: number; release: number };

/** Rutas de ducking del proyecto, por fuente. */
export function duckRoutes(p: Project): Map<string, DuckRoute[]> {
  const map = new Map<string, DuckRoute[]>();
  const add = (src: { group: number; sound: number }, r: DuckRoute) => {
    const key = `${src.group}:${src.sound}`;
    map.set(key, [...(map.get(key) ?? []), r]);
  };
  p.groups.forEach((g, gi) => {
    if (g.duck)
      add(g.duck.source, {
        dest: { kind: 'group', group: gi },
        amount: g.duck.amount,
        release: g.duck.release,
      });
    g.sounds.forEach((s, si) => {
      if (s.duck)
        add(s.duck.source, {
          dest: { kind: 'sound', group: gi, sound: si },
          amount: s.duck.amount,
          release: s.duck.release,
        });
    });
  });
  return map;
}

export class Mixer {
  private readonly engine: Engine;
  private readonly groups: Strip[];
  private readonly sounds = new Map<string, Strip>();
  private readonly sendBuses: FxSlotNode[];
  /** Suma de grupos → envíos A/B (los throws de los FX en vivo); en 0 salvo durante un throw. */
  readonly throws: GainNode[];
  /** Ducking: fuente `g:s` → destinos (sonido o grupo) con su cantidad y release. */
  private duckRoutes = new Map<string, DuckRoute[]>();
  private gates: ReturnType<typeof computeGates> | null = null;
  /** Stem del export: solo suena este grupo (con sus envíos); el ducking sigue igual. */
  private stem: number | null = null;
  private project: Project | null = null;
  private fx: FxContext = { bpm: 120, worklets: false };

  constructor(engine: Engine) {
    this.engine = engine;
    this.sendBuses = [new FxSlotNode(engine.ctx), new FxSlotNode(engine.ctx)];
    for (const b of this.sendBuses) b.output.connect(engine.returns);
    this.throws = this.sendBuses.map((b) => {
      const g = engine.ctx.createGain();
      g.gain.value = 0;
      engine.input.connect(g).connect(b.input);
      return g;
    });
    this.groups = Array.from({ length: GROUP_COUNT }, () => new Strip(engine.ctx, engine.input));
  }

  /** Entrada del canal de un sonido (donde se conectan sus voces). */
  input(group: number, sound: number): AudioNode {
    const key = `${group}:${sound}`;
    let strip = this.sounds.get(key);
    if (!strip) {
      strip = new Strip(
        this.engine.ctx,
        this.groups[group]!.input,
        this.sendBuses.map((b) => b.input),
        true,
      );
      this.sounds.set(key, strip);
      if (this.project) this.applySound(this.project, computeGates(this.project), group, sound);
    }
    return strip.input;
  }

  /** Envolvente de ducking de un destino (null si ese canal todavía no existe). */
  duckEnvelope(dest: DuckDest): DuckEnvelope | null {
    if (dest.kind === 'group') return this.groups[dest.group]?.duckEnv ?? null;
    return this.sounds.get(`${dest.group}:${dest.sound}`)?.duckEnv ?? null;
  }

  /**
   * Sonó la fuente `gi:si` en `time`: bajan sus destinos (golpes programados o en vivo).
   * Una fuente que no se escucha (mute o solo de otro) no baja nada.
   */
  duckFrom(gi: number, si: number, time: number): void {
    const routes = this.duckRoutes.get(`${gi}:${si}`);
    if (!routes || !this.gates?.groups[gi] || !this.gates.sounds[gi]?.[si]) return;
    for (const r of routes) {
      // Un canal de sonido que nunca sonó no existe todavía: se crea para que el ducking
      // ya esté puesto si empieza a sonar durante la bajada.
      if (r.dest.kind === 'sound') this.input(r.dest.group, r.dest.sound);
      this.duckEnvelope(r.dest)?.trigger(time, r.amount, r.release);
    }
  }

  /**
   * Medidor de un canal (null si el canal de ese sonido todavía no existe: no se crean
   * canales para medir). Se sueltan todos juntos con `releaseMeters`.
   */
  meter(dest: DuckDest): AnalyserNode | null {
    const strip =
      dest.kind === 'group'
        ? this.groups[dest.group]
        : this.sounds.get(`${dest.group}:${dest.sound}`);
    return strip?.meter() ?? null;
  }

  /** Salida del bus de un grupo, sin envíos (resampleo). */
  groupOutput(group: number): AudioNode | null {
    return this.groups[group]?.output ?? null;
  }

  releaseMeters(): void {
    for (const g of this.groups) g.releaseMeter();
    for (const s of this.sounds.values()) s.releaseMeter();
  }

  /** Stop: los duckings programados a futuro se descartan. */
  cancelDucksAfter(time: number): void {
    for (const g of this.groups) g.duckEnv.cancelAfter(time);
    for (const s of this.sounds.values()) s.duckEnv.cancelAfter(time);
  }

  /**
   * Stem (spec §10): solo se escucha el grupo `group`, con sus envíos. Es una máscara de
   * salida: los demás grupos siguen sonando para el ducking aunque no salgan.
   */
  setStem(group: number | null): void {
    this.stem = group;
    if (this.project) this.sync(this.project, true);
  }

  /** Tempo (delays sincronizados) y si hay worklets (crusher). */
  setContext(c: Partial<FxContext>): void {
    this.fx = { ...this.fx, ...c };
    if (this.project) this.sync(this.project, true);
  }

  /** Aplica niveles, panes, mute/solo, envíos e inserts del proyecto (con suavizado). */
  sync(project: Project, force = false): void {
    const prev = force ? null : this.project;
    this.project = project;
    const gates = computeGates(project);
    this.gates = gates;
    if (!prev || prev.groups !== project.groups) this.duckRoutes = duckRoutes(project);
    const m = project.master;
    if (!prev || prev.master !== m) {
      this.engine.setMasterLevel(dbToGain(m.level));
      this.engine.setMasterInserts(m.inserts, this.fx);
      this.sendBuses[0]!.apply(m.sendA, this.fx);
      this.sendBuses[1]!.apply(m.sendB, this.fx);
      this.engine.setCeiling(m.ceiling ?? -1);
    }
    project.groups.forEach((g, gi) => {
      const strip = this.groups[gi]!;
      strip.set(g.level, g.pan, gates.groups[gi]! && this.inStem(gi));
      if (!prev || prev.groups[gi]?.inserts !== g.inserts) strip.setInserts(g.inserts, this.fx);
    });
    for (const key of this.sounds.keys()) {
      const [gi, si] = key.split(':').map(Number) as [number, number];
      this.applySound(project, gates, gi, si, prev);
    }
  }

  dispose(): void {
    for (const s of this.sounds.values()) s.dispose();
    for (const g of this.groups) g.dispose();
    for (const b of this.sendBuses) b.dispose();
    for (const t of this.throws) t.disconnect();
    this.sounds.clear();
  }

  private inStem(gi: number): boolean {
    return this.stem === null || this.stem === gi;
  }

  private applySound(
    p: Project,
    gates: ReturnType<typeof computeGates>,
    gi: number,
    si: number,
    prev: Project | null = null,
  ): void {
    const s = p.groups[gi]?.sounds[si];
    const strip = this.sounds.get(`${gi}:${si}`);
    if (!s || !strip) return;
    // El gate del grupo también va acá: si no, un grupo muteado seguiría sonando por los envíos.
    strip.set(s.level, s.pan, gates.sounds[gi]![si]! && gates.groups[gi]! && this.inStem(gi));
    strip.setSends([s.sendA, s.sendB]);
    if (!prev || prev.groups[gi]?.sounds[si]?.strip !== s.strip) strip.setTone(s.strip);
    if (!prev || prev.groups[gi]?.sounds[si]?.inserts !== s.inserts)
      strip.setInserts(s.inserts, this.fx);
  }
}
