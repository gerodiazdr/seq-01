import { describe, expect, it } from 'vitest';
import { stripFilter } from './strip';

describe('filtro de la tira', () => {
  it('en el centro no filtra; a la izquierda cierra el lowpass, a la derecha abre el highpass', () => {
    expect(stripFilter(0, 50)).toMatchObject({ lp: 20000, hp: 20 });
    const lp = stripFilter(-1, 0);
    expect(lp.lp).toBeCloseTo(80);
    expect(lp.hp).toBe(20);
    const hp = stripFilter(1, 0);
    expect(hp.hp).toBeCloseTo(10000);
    expect(hp.lp).toBe(20000);
    // Recorrido exponencial: a mitad de camino, la media geométrica.
    expect(stripFilter(-0.5, 0).lp).toBeCloseTo(Math.sqrt(20000 * 80), 3);
  });

  it('la resonancia va solo al filtro activo', () => {
    const f = stripFilter(-0.3, 100);
    expect(f.lpQ).toBeGreaterThan(10);
    expect(f.hpQ).toBeCloseTo(Math.SQRT1_2);
    expect(stripFilter(0, 100).lpQ).toBeCloseTo(Math.SQRT1_2);
  });
});
