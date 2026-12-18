import { describe, expect, it } from 'vitest';
import { loopWidth } from './songDraw';

describe('display de la song', () => {
  it('el display reparte el ancho por vueltas', () => {
    const b = (repeats: number) => ({ n: 1, name: 'x', repeats, state: '' as const });
    expect(loopWidth([b(4), b(4)], 672)).toBe(41);
    expect(loopWidth([b(32), b(32)], 672)).toBeCloseTo(676 / 64);
    expect(loopWidth([], 672)).toBe(41);
  });
});
