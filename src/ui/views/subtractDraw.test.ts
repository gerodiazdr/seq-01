import { describe, expect, it } from 'vitest';
import { lp24Db } from './subtractDraw';

describe('curva del LP24', () => {
  it('plana abajo, cae 24 dB por octava arriba y resuena en el cutoff', () => {
    expect(lp24Db(10, 1000, 0)).toBeCloseTo(0, 1);
    const drop = lp24Db(8000, 1000, 0) - lp24Db(16000, 1000, 0);
    expect(drop).toBeGreaterThan(22);
    expect(drop).toBeLessThan(26);
    expect(lp24Db(1000, 1000, 0.9)).toBeGreaterThan(lp24Db(1000, 1000, 0) + 10);
  });
});
