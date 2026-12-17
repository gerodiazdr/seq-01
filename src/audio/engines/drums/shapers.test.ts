import { describe, expect, it } from 'vitest';
import { crushCurve, driveCurve } from './shapers';
import { velocityGain } from './voice';

describe('curvas', () => {
  it('drive: monótona, normalizada a ±1 y cacheada', () => {
    const c = driveCurve(0.5);
    expect(c[0]).toBeCloseTo(-1, 6);
    expect(c[c.length - 1]).toBeCloseTo(1, 6);
    for (let i = 1; i < c.length; i++) expect(c[i]!).toBeGreaterThan(c[i - 1]!);
    expect(driveCurve(0.5)).toBe(c);
  });

  it('más drive comprime más', () => {
    const mid = (c: Float32Array) => c[Math.round(c.length * 0.6)]!;
    expect(mid(driveCurve(1))).toBeGreaterThan(mid(driveCurve(0.1)));
  });

  it('crush: 2^(bits) escalones', () => {
    const c = crushCurve(3);
    expect(new Set(Array.from(c)).size).toBe(9);
    expect(Math.max(...c)).toBe(1);
  });
});

describe('velocityGain', () => {
  it('127 = 1, curva de potencia 1,5', () => {
    expect(velocityGain(127)).toBe(1);
    expect(20 * Math.log10(velocityGain(100))).toBeCloseTo(-3.1, 1);
    expect(velocityGain(0)).toBeGreaterThan(0);
    expect(velocityGain(64)).toBeLessThan(velocityGain(100));
  });
});
