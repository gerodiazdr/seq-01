/** LFO de las voces: seno, triángulo, cuadrada o sample & hold. Salida −1 a 1. */
export const LFO_WAVES = ['sine', 'tri', 'square', 's&h'] as const;
/** Divisiones de tempo para el rate sincronizado (en negras). */
export const LFO_SYNC = [
  'off',
  '1/1',
  '1/2',
  '1/4',
  '1/8',
  '1/16',
  '1/4T',
  '1/8T',
  '1/16T',
] as const;
const SYNC_BEATS = [0, 4, 2, 1, 0.5, 0.25, 2 / 3, 1 / 3, 1 / 6];

export function lfoRate(rateHz: number, sync: number, bpm: number): number {
  const beats = SYNC_BEATS[Math.round(sync)] ?? 0;
  return beats > 0 ? bpm / 60 / beats : rateHz;
}

export class Lfo {
  private phase = 0;
  private held = 0;
  private seed = 22222;

  next(wave: number, hz: number, sampleRate: number): number {
    const prev = this.phase;
    this.phase += hz / sampleRate;
    if (this.phase >= 1) this.phase -= Math.floor(this.phase);
    switch (wave) {
      case 1:
        return 1 - 4 * Math.abs(this.phase - 0.5);
      case 2:
        return this.phase < 0.5 ? 1 : -1;
      case 3:
        if (this.phase < prev) {
          this.seed = (this.seed * 1103515245 + 12345) >>> 0;
          this.held = (this.seed / 4294967296) * 2 - 1;
        }
        return this.held;
      default:
        return Math.sin(this.phase * 2 * Math.PI);
    }
  }
}
