import { describe, expect, it } from 'vitest';
import { chopPoints, detectOnsets } from './chop';

const SR = 44100;

/** Un "break" de prueba: golpes de ruido con caída en las posiciones dadas (segundos). */
function hits(times: number[], seconds = 2): Float32Array {
  const d = new Float32Array(SR * seconds);
  let seed = 1;
  for (const t of times) {
    const at = Math.round(t * SR);
    for (let i = 0; i < SR * 0.15 && at + i < d.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0;
      d[at + i] = ((seed / 2 ** 32) * 2 - 1) * Math.exp(-i / (SR * 0.03));
    }
  }
  return d;
}

describe('chop', () => {
  it('partes iguales: count + 1 bordes dentro de la región', () => {
    expect(chopPoints(4, 0, 1000, null)).toEqual([0, 250, 500, 750, 1000]);
    expect(chopPoints(8, 100, 900, null)).toHaveLength(9);
  });

  it('encuentra los golpes de un break (±10 ms)', () => {
    const times = [0.25, 0.5, 0.75, 1.1, 1.5];
    const found = detectOnsets(hits(times), SR, 60).map((o) => o.pos / SR);
    expect(found).toHaveLength(times.length);
    found.forEach((t, i) => expect(Math.abs(t - times[i]!)).toBeLessThan(0.012));
  });

  it('por transientes usa los cortes más fuertes, en orden, dentro de la región', () => {
    const d = hits([0.25, 0.5, 0.75, 1.1, 1.5]);
    const onsets = detectOnsets(d, SR, 60);
    const pts = chopPoints(4, 0, d.length, onsets);
    expect(pts).toHaveLength(5);
    expect(pts[0]).toBe(0);
    expect(pts.at(-1)).toBe(d.length);
    expect([...pts].sort((a, b) => a - b)).toEqual(pts);
    // Con más slices que golpes, quedan menos slices.
    expect(chopPoints(16, 0, d.length, onsets).length).toBeLessThan(17);
  });

  it('el silencio no tiene transientes; más sensibilidad no detecta menos', () => {
    expect(detectOnsets(new Float32Array(SR), SR, 100)).toEqual([]);
    const d = hits([0.3, 0.9, 1.4]);
    expect(detectOnsets(d, SR, 100).length).toBeGreaterThanOrEqual(detectOnsets(d, SR, 0).length);
  });
});
