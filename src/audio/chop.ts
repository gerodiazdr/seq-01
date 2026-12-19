/**
 * Chop (spec §5.4): corta la región de un sample en 4, 8 o 16 slices, en partes iguales
 * o por transientes. Análisis offline sobre los datos del AudioBuffer (puro, con tests).
 * Las slices son sonidos sampler que apuntan al mismo sample con otro start/end: no se
 * duplica el audio.
 */

export type Onset = { pos: number; strength: number };

const FRAME = 512;
const HOP = 256;

/**
 * Transientes en [from, to) (en samples): suba de energía (en dB) entre ventanas, con un
 * umbral adaptativo. `sensitivity` 0–100: más alto detecta más. Mínimo 50 ms entre cortes.
 */
export function detectOnsets(
  data: Float32Array,
  sampleRate: number,
  sensitivity: number,
  from = 0,
  to = data.length,
): Onset[] {
  const energies: number[] = [];
  for (let i = from; i + FRAME <= to; i += HOP) {
    let e = 0;
    for (let j = i; j < i + FRAME; j++) e += data[j]! * data[j]!;
    energies.push(10 * Math.log10(e / FRAME + 1e-10));
  }
  const flux = energies.map((e, i) => (i ? Math.max(0, e - energies[i - 1]!) : 0));
  if (flux.length < 3) return [];
  const mean = flux.reduce((a, b) => a + b, 0) / flux.length;
  const sd = Math.sqrt(flux.reduce((a, b) => a + (b - mean) ** 2, 0) / flux.length);
  const k = 3 - 2.5 * (Math.max(0, Math.min(100, sensitivity)) / 100);
  const threshold = Math.max(3, mean + k * sd);
  const minGap = Math.round((0.05 * sampleRate) / HOP);
  const out: Onset[] = [];
  let last = -Infinity;
  for (let i = 1; i < flux.length - 1; i++) {
    const f = flux[i]!;
    if (f < threshold || f < flux[i - 1]! || f < flux[i + 1]!) continue;
    if (i - last < minGap) {
      // Dentro del mínimo: queda el más fuerte.
      if (out.length && f > out.at(-1)!.strength)
        out[out.length - 1] = { pos: from + i * HOP, strength: f };
      continue;
    }
    out.push({ pos: from + i * HOP, strength: f });
    last = i;
  }
  return out;
}

/**
 * Cortes de las slices (en samples): `count + 1` bordes desde `start` hasta `end`.
 * Por transientes se usan los `count − 1` más fuertes; si hay menos, quedan menos slices.
 */
export function chopPoints(
  count: number,
  start: number,
  end: number,
  onsets: readonly Onset[] | null,
): number[] {
  if (end <= start) return [start, end];
  if (!onsets) {
    return Array.from({ length: count + 1 }, (_, i) =>
      Math.round(start + ((end - start) * i) / count),
    );
  }
  const minLen = (end - start) / (count * 8);
  const cuts = onsets
    .filter((o) => o.pos > start + minLen && o.pos < end - minLen)
    .sort((a, b) => b.strength - a.strength)
    .slice(0, count - 1)
    .map((o) => o.pos)
    .sort((a, b) => a - b);
  return [start, ...cuts, end];
}
