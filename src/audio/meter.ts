/** Matemática del medidor de pico del master (D-029). */

export const METER_SEGMENTS = 24;
export const METER_FLOOR_DB = -48;
/** Caída del medidor en dB por segundo. */
export const METER_DECAY_DB_PER_S = 24;

export function peakOf(buf: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = Math.abs(buf[i]!);
    if (v > peak) peak = v;
  }
  return peak;
}

export function gainToDb(gain: number): number {
  return gain > 0 ? 20 * Math.log10(gain) : -Infinity;
}

/** Segmentos encendidos: 2 dB cada uno, de −48 dB a 0 dBFS. */
export function litSegments(db: number): number {
  if (!(db > METER_FLOOR_DB)) return 0;
  const n = Math.floor((db - METER_FLOOR_DB) / (-METER_FLOOR_DB / METER_SEGMENTS));
  return Math.min(METER_SEGMENTS, n);
}

export type MeterZone = 'ok' | 'hot' | 'peak';

/** Zona de color de cada segmento (índice 0–23), como en el canvas: verde, amarillo, naranja. */
export function segmentZone(index: number): MeterZone {
  const t = (index + 1) / METER_SEGMENTS;
  if (t > 0.92) return 'peak';
  if (t > 0.75) return 'hot';
  return 'ok';
}

const MINUS = '−';

export function formatDb(db: number): string {
  if (!Number.isFinite(db) || db <= METER_FLOOR_DB - 12) return `${MINUS}∞`;
  const s = Math.abs(db).toFixed(1);
  return db < 0 && Number(s) !== 0 ? MINUS + s : s;
}

/** Sigue el pico al instante y cae a METER_DECAY_DB_PER_S. */
export class PeakFollower {
  value = 0;

  update(peak: number, dt: number): number {
    const decayed = this.value * 10 ** ((-METER_DECAY_DB_PER_S * dt) / 20);
    this.value = Math.max(peak, decayed);
    return this.value;
  }
}
