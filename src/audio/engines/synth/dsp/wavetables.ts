/**
 * Tablas de onda con armónicos limitados (spec §5.2): seno y tri/saw/square de
 * 4/8/16/32 parciales. Además se baja la cantidad de parciales según la frecuencia
 * para que ninguno pase de Nyquist (sin aliasing).
 */
export const TABLE_SIZE = 2048;
export const PARTIALS = [4, 8, 16, 32] as const;
export type WaveShape = 'sine' | 'tri' | 'saw' | 'square';

/** Opciones visibles del parámetro `wave` (índice = valor). */
export const WAVE_OPTIONS = [
  'sine',
  'tri 4',
  'tri 8',
  'tri 16',
  'tri 32',
  'saw 4',
  'saw 8',
  'saw 16',
  'saw 32',
  'sq 4',
  'sq 8',
  'sq 16',
  'sq 32',
] as const;

function build(shape: WaveShape, partials: number): Float32Array {
  const t = new Float32Array(TABLE_SIZE + 1);
  for (let i = 0; i <= TABLE_SIZE; i++) {
    const x = (i / TABLE_SIZE) * Math.PI * 2;
    let v = 0;
    if (shape === 'sine') v = Math.sin(x);
    else {
      for (let n = 1; n <= partials; n++) {
        if (shape === 'saw') v += ((n % 2 ? 1 : -1) * Math.sin(n * x)) / n;
        else {
          const k = 2 * n - 1;
          v +=
            shape === 'square'
              ? Math.sin(k * x) / k
              : ((n % 2 ? 1 : -1) * Math.sin(k * x)) / (k * k);
        }
      }
    }
    t[i] = v;
  }
  let peak = 0;
  for (let i = 0; i < t.length; i++) peak = Math.max(peak, Math.abs(t[i]!));
  for (let i = 0; i < t.length; i++) t[i]! /= peak || 1;
  return t;
}

export const SINE = build('sine', 1);
const SHAPES: WaveShape[] = ['tri', 'saw', 'square'];
/** TABLES[shape][p] con p = índice en PARTIALS. */
export const TABLES: Float32Array[][] = SHAPES.map((s) => PARTIALS.map((p) => build(s, p)));

/**
 * Tabla para la opción `wave` a la frecuencia `freq`: la de más parciales que no
 * supere ni lo elegido ni Nyquist. Si ni 4 entran, seno.
 */
export function tableFor(wave: number, freq: number, sampleRate: number): Float32Array {
  if (wave <= 0) return SINE;
  const shape = Math.floor((wave - 1) / 4);
  const chosen = (wave - 1) % 4;
  const maxHarmonic = (sampleRate * 0.45) / Math.max(1, freq);
  for (let p = chosen; p >= 0; p--) {
    const highest = shape === 1 ? PARTIALS[p]! : 2 * PARTIALS[p]! - 1;
    if (highest <= maxHarmonic) return TABLES[shape]![p]!;
  }
  return SINE;
}

/** Lectura con interpolación lineal; `phase` en ciclos (cualquier valor). */
export function readTable(t: Float32Array, phase: number): number {
  const p = (phase - Math.floor(phase)) * TABLE_SIZE;
  const i = p | 0;
  const f = p - i;
  return t[i]! + (t[i + 1]! - t[i]!) * f;
}
