/**
 * Mezcla: un canal por sonido (creado al primer uso) y un bus por grupo.
 * Sonido → canal (level, pan, mute/solo) → bus de grupo → engine.input.
 * Los inserts y los envíos A/B llegan en la Fase 6.
 */
import type { Engine } from './engine';
import { smoothSet } from './smoothing';
import { computeGates, dbToGain, GROUP_COUNT, type Project } from '../state/projectModel';

class Strip {
  readonly input: GainNode;
  private readonly level: GainNode;
  private readonly panner: StereoPannerNode;
  private readonly ctx: BaseAudioContext;
  private gain = -1;
  private pan = Number.NaN;

  constructor(ctx: BaseAudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.level = ctx.createGain();
    this.panner = ctx.createStereoPanner();
    this.input.connect(this.level).connect(this.panner).connect(destination);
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

  dispose(): void {
    this.input.disconnect();
    this.level.disconnect();
    this.panner.disconnect();
  }
}

export class Mixer {
  private readonly engine: Engine;
  private readonly groups: Strip[];
  private readonly sounds = new Map<string, Strip>();
  private project: Project | null = null;

  constructor(engine: Engine) {
    this.engine = engine;
    this.groups = Array.from({ length: GROUP_COUNT }, () => new Strip(engine.ctx, engine.input));
  }

  /** Entrada del canal de un sonido (donde se conectan sus voces). */
  input(group: number, sound: number): AudioNode {
    const key = `${group}:${sound}`;
    let strip = this.sounds.get(key);
    if (!strip) {
      strip = new Strip(this.engine.ctx, this.groups[group]!.input);
      this.sounds.set(key, strip);
      if (this.project) this.applySound(this.project, computeGates(this.project), group, sound);
    }
    return strip.input;
  }

  /** Aplica niveles, panes y mute/solo del proyecto (con suavizado). */
  sync(project: Project): void {
    this.project = project;
    const gates = computeGates(project);
    project.groups.forEach((g, gi) => this.groups[gi]?.set(g.level, g.pan, gates.groups[gi]!));
    for (const key of this.sounds.keys()) {
      const [gi, si] = key.split(':').map(Number) as [number, number];
      this.applySound(project, gates, gi, si);
    }
  }

  dispose(): void {
    for (const s of this.sounds.values()) s.dispose();
    for (const g of this.groups) g.dispose();
    this.sounds.clear();
  }

  private applySound(
    p: Project,
    gates: ReturnType<typeof computeGates>,
    gi: number,
    si: number,
  ): void {
    const s = p.groups[gi]?.sounds[si];
    if (s) this.sounds.get(`${gi}:${si}`)?.set(s.level, s.pan, gates.sounds[gi]![si]!);
  }
}
