import { describe, expect, it } from 'vitest';
import { velocityForPad } from './performance';

describe('modo 16 velocidades', () => {
  it('del pad 1 (8) al pad 16 (127), en escalones parejos', () => {
    const v = Array.from({ length: 16 }, (_, i) => velocityForPad(i));
    expect(v[0]).toBe(8);
    expect(v[15]).toBe(127);
    for (let i = 1; i < 16; i++) expect(v[i]! - v[i - 1]!).toBeGreaterThanOrEqual(7);
  });
});
