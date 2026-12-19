import { describe, expect, it } from 'vitest';
import { defaultGenerate, generateEvents } from './generate';

describe('GENERAR', () => {
  it('un 5 en 8 arma 5 golpes en la grilla de 1/16', () => {
    const g = { ...defaultGenerate(8, 100), pulses: 5 };
    const evs = generateEvents(g, 3, 60);
    expect(evs.map((e) => e.tick)).toEqual([0, 48, 72, 120, 144]);
    expect(evs.every((e) => e.sound === 3 && e.velocity === 100 && e.cond === 'always')).toBe(true);
  });

  it('el humanize es reproducible con la misma seed y queda en rango', () => {
    const g = { ...defaultGenerate(16, 100), pulses: 8, humVel: 40, humTime: 100, seed: 42 };
    const a = generateEvents(g, 0, 60);
    expect(generateEvents(g, 0, 60)).toEqual(a);
    expect(a.every((e) => e.velocity >= 60 && e.velocity <= 127 && e.tick >= 0)).toBe(true);
    expect(new Set(a.map((e) => e.velocity)).size).toBeGreaterThan(1);
    // Mover un parámetro (rotate) no cambia la variación del resto de los pasos.
    const rot = generateEvents({ ...g, rotate: 0, pulses: 16 }, 0, 60);
    expect(rot[2]!.velocity).toBe(generateEvents({ ...g, pulses: 16 }, 0, 60)[2]!.velocity);
  });

  it('probabilidad y condición se copian a cada golpe', () => {
    const evs = generateEvents(
      { ...defaultGenerate(4, 90), pulses: 2, probability: 70, cond: 5 },
      0,
      48,
    );
    expect(evs.every((e) => e.probability === 70 && e.cond === '1:2' && e.note === 48)).toBe(true);
  });
});
