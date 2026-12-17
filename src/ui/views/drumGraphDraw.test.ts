import { describe, expect, it } from 'vitest';
import { formatTick, timeTickStep } from './drumGraphDraw';

describe('eje de tiempo', () => {
  it('elige un paso que deja ≤ 5 marcas', () => {
    expect(timeTickStep(0.4)).toBe(0.1);
    expect(timeTickStep(0.08)).toBe(0.02);
    expect(timeTickStep(2)).toBe(0.5);
    expect(timeTickStep(3)).toBe(1);
  });

  it('formatea ms y s', () => {
    expect(formatTick(0)).toBe('0');
    expect(formatTick(0.1)).toBe('100 ms');
    expect(formatTick(1)).toBe('1 s');
    expect(formatTick(1.5)).toBe('1.50 s');
  });
});
