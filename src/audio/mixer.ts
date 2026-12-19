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
  private readonly ctx: BaseAudioContext;
  private readonly level: GainNode;
  private readonly panner: StereoPannerNode;
  /** Tira fija: solo en los canales de sonido. */
  private readonly tone: ToneStrip | null;
  /** Último nodo antes de los inserts (la tira o la entrada). */
  private readonly preInserts: AudioNode;
  private chain: InsertChain | null = null;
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

  dispose(): void {
    this.chain?.dispose();
    this.tone?.dispose();
    for (const n of [this.input, this.duck, this.level, this.panner, ...this.sends]) n.disconnect();
  }
}

export class Mixer {
  private readonly engine: Engine;
  private readonly groups: Strip[];
  private readonly sounds = new Map<string, Strip>();
  private readonly sendBuses: FxSlotNode[];
  /** Suma de grupos → envíos A/B (los throws de los FX en vivo); en 0 salvo durante un throw. */
  readonly throws: GainNode[];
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
      strip.set(g.level, g.pan, gates.groups[gi]!);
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
    strip.set(s.level, s.pan, gates.sounds[gi]![si]! && gates.groups[gi]!);
    strip.setSends([s.sendA, s.sendB]);
    if (!prev || prev.groups[gi]?.sounds[si]?.strip !== s.strip) strip.setTone(s.strip);
    if (!prev || prev.groups[gi]?.sounds[si]?.inserts !== s.inserts)
      strip.setInserts(s.inserts, this.fx);
  }
}
