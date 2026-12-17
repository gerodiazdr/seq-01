import { clampBpm } from '../audio/scheduler/timing';

/** Tap tempo: promedia los últimos toques; una pausa larga empieza de nuevo. */
export class TapTempo {
  private taps: number[] = [];
  private readonly resetAfterMs: number;
  private readonly maxTaps: number;

  constructor(resetAfterMs = 2000, maxTaps = 5) {
    this.resetAfterMs = resetAfterMs;
    this.maxTaps = maxTaps;
  }

  /** Registra un toque (en ms). Devuelve el BPM a partir del segundo toque. */
  tap(nowMs: number): number | null {
    const last = this.taps[this.taps.length - 1];
    if (last !== undefined && nowMs - last > this.resetAfterMs) this.taps = [];
    this.taps.push(nowMs);
    if (this.taps.length > this.maxTaps) this.taps.shift();
    if (this.taps.length < 2) return null;
    const avg = (nowMs - this.taps[0]!) / (this.taps.length - 1);
    return clampBpm(60000 / avg);
  }
}
