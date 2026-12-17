import { clampBpm, clampSwing, swingTick, TempoMap } from './timing';

/** Ventana de scheduling: los eventos con tick (sin swing) en [fromTick, toTick). */
export type TransportWindow = {
  fromTick: number;
  toTick: number;
  /** Tick de grilla → tiempo de contexto, con el swing ya aplicado. Usarlo solo dentro del callback. */
  timeOf: (tick: number) => number;
};

export type TransportListener = {
  onWindow?: (w: TransportWindow) => void;
  onStart?: (time: number, tick: number) => void;
  onStop?: (time: number) => void;
};

export type TransportOptions = {
  bpm?: number;
  swing?: number;
  /** Cuánto hacia adelante se programa, en segundos. */
  lookahead?: number;
  /** Margen entre el play y el primer evento, en segundos. */
  startDelay?: number;
  /** Si el scheduler se atrasa más que esto, salta los eventos perdidos en vez de tirarlos todos juntos. */
  maxLateness?: number;
};

export const LOOKAHEAD = 0.1;
export const START_DELAY = 0.05;
export const MAX_LATENESS = 0.05;

/**
 * Transporte con lookahead. Un reloj externo llama a `pump()` cada ~25 ms; en cada
 * llamada se emite la ventana de ticks que cae entre lo ya programado y
 * `now() + lookahead`. Las ventanas son contiguas, así que ningún evento se pierde
 * ni se duplica.
 *
 * Tempo y swing se leen en cada `pump()`. Un cambio de tempo se ancla en el borde
 * de lo ya programado (D-024): lo que ya se programó no se mueve y lo nuevo sigue
 * sin saltos desde ahí.
 */
export class Transport {
  readonly tempo: TempoMap;
  lookahead: number;
  startDelay: number;
  maxLateness: number;
  /** Veces que el scheduler llegó tarde y saltó eventos (diagnóstico). */
  skips = 0;

  private readonly now: () => number;
  private readonly listeners = new Set<TransportListener>();
  private bpm: number;
  private swing: number;
  private playing = false;
  private scheduledTick = 0;

  constructor(now: () => number, opts: TransportOptions = {}) {
    this.now = now;
    this.bpm = clampBpm(opts.bpm ?? 120);
    this.swing = clampSwing(opts.swing ?? 50);
    this.lookahead = opts.lookahead ?? LOOKAHEAD;
    this.startDelay = opts.startDelay ?? START_DELAY;
    this.maxLateness = opts.maxLateness ?? MAX_LATENESS;
    this.tempo = new TempoMap(this.bpm);
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  setBpm(bpm: number): void {
    this.bpm = clampBpm(bpm);
  }

  setSwing(swing: number): void {
    this.swing = clampSwing(swing);
  }

  addListener(l: TransportListener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  start(tick = 0): void {
    if (this.playing) this.stop();
    const time = this.now() + this.startDelay;
    this.tempo.reset(tick, time, this.bpm);
    this.scheduledTick = tick;
    this.playing = true;
    for (const l of this.listeners) l.onStart?.(time, tick);
    this.pump();
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    const time = this.now();
    for (const l of this.listeners) l.onStop?.(time);
  }

  pump(): void {
    if (!this.playing) return;
    const now = this.now();
    const tempo = this.tempo;

    if (tempo.timeAt(this.scheduledTick) < now - this.maxLateness) {
      this.scheduledTick = tempo.tickAt(now);
      this.skips++;
    }
    if (tempo.current.bpm !== this.bpm) tempo.setBpmAt(this.scheduledTick, this.bpm);

    const toTick = tempo.tickAt(now + this.lookahead);
    if (toTick <= this.scheduledTick) return;

    const swing = this.swing;
    const w: TransportWindow = {
      fromTick: this.scheduledTick,
      toTick,
      timeOf: (tick) => tempo.timeAt(swingTick(tick, swing)),
    };
    this.scheduledTick = toTick;
    for (const l of this.listeners) l.onWindow?.(w);
  }
}

/** Ticks múltiplos de `step` dentro de [from, to). */
export function* ticksIn(from: number, to: number, step: number): Generator<number> {
  for (let t = Math.ceil(from / step) * step; t < to; t += step) yield t;
}
