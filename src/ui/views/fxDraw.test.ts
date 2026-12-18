import { describe, expect, it } from 'vitest';
import { biquadDb, compOut, crushAt, delayTaps, eq3Db, filterDb } from './fxDraw';

describe('respuesta de los biquads (fórmulas de la spec de Web Audio)', () => {
  it('lowpass: plano abajo, Q en dB en el cutoff y −12 dB/oct arriba', () => {
    expect(biquadDb('lowpass', 20, 2000, 0)).toBeCloseTo(0, 1);
    expect(biquadDb('lowpass', 2000, 2000, 0)).toBeCloseTo(0, 1);
    expect(biquadDb('lowpass', 2000, 2000, 12)).toBeCloseTo(12, 1);
    const drop = biquadDb('lowpass', 8000, 1000, 0) - biquadDb('lowpass', 16000, 1000, 0);
    expect(drop).toBeGreaterThan(10);
  });

  it('peaking y shelves llegan a su ganancia', () => {
    expect(biquadDb('peaking', 1200, 1200, 0.9, 9)).toBeCloseTo(9, 1);
    expect(biquadDb('lowshelf', 20, 200, 1, -12)).toBeCloseTo(-12, 0);
    expect(biquadDb('highshelf', 20000, 5000, 1, 6)).toBeCloseTo(6, 0);
    expect(biquadDb('notch', 1000, 1000, 2)).toBeLessThan(-40);
  });

  it('el filter usa la misma Q que el efecto y el EQ3 plano no colorea', () => {
    expect(filterDb(2400, 0, 2400, 100)).toBeCloseTo(17.5, 1);
    expect(filterDb(20, 1, 2400, 20)).toBeLessThan(-40);
    for (const f of [50, 500, 5000, 15000]) expect(eq3Db(f, 0, 0, 1200, 0)).toBeCloseTo(0, 6);
  });
});

describe('compresor', () => {
  it('lineal bajo el umbral, ratio arriba, rodilla continua y makeup', () => {
    expect(compOut(-40, -18, 4, 6)).toBeCloseTo(-40);
    expect(compOut(-2, -18, 4, 6)).toBeCloseTo(-14);
    expect(compOut(-2, -18, 4, 6, 6)).toBeCloseTo(-8);
    const a = compOut(-21.0001, -18, 4, 6);
    const b = compOut(-20.9999, -18, 4, 6);
    expect(Math.abs(a - b)).toBeLessThan(0.001);
  });
});

describe('delay', () => {
  it('repite cada `time`, baja por el feedback y alterna lados en ping-pong', () => {
    const taps = delayTaps(0.25, 0.5, true, 4);
    expect(taps.map((t) => t.t)).toEqual([0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75]);
    expect(taps.at(-1)!.gain).toBeCloseTo(0.5 ** 6);
    expect(taps.slice(0, 3).map((t) => t.side)).toEqual(['L', 'R', 'L']);
    expect(delayTaps(0.25, 0, false, 4)).toHaveLength(1);
    expect(delayTaps(0.5, 0.9, false, 2).every((t) => t.side === 'C' && t.t <= 2)).toBe(true);
  });
});

describe('crusher', () => {
  it('retiene a `rate` y cuantiza a `bits`', () => {
    const ramp = (t: number) => t * 1000;
    expect(crushAt(ramp, 0.00049, 16, 1000)).toBe(0);
    expect(crushAt((t) => (t < 1 ? 0.3 : 0), 0.5, 2, 1000)).toBe(0.5);
    expect(crushAt(() => 0.3, 0, 1, 1000)).toBe(0);
  });
});
