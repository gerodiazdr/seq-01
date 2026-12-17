import { describe, expect, it } from 'vitest';
import { findTrigger, TOUCH_FADE_MS, TOUCH_HOLD_MS, touchAlpha } from './displayDraw';

const touched = { label: 'tune', text: '55 Hz', encoder: 0, n: 0.4, at: 1000 };

describe('touchAlpha', () => {
  it('opaco durante el hold y transparente al terminar', () => {
    expect(touchAlpha(null, 0)).toBe(0);
    expect(touchAlpha(touched, 1000)).toBe(1);
    expect(touchAlpha(touched, 1000 + TOUCH_HOLD_MS - TOUCH_FADE_MS)).toBe(1);
    expect(touchAlpha(touched, 1000 + TOUCH_HOLD_MS - TOUCH_FADE_MS / 2)).toBeCloseTo(0.5, 9);
    expect(touchAlpha(touched, 1000 + TOUCH_HOLD_MS)).toBe(0);
  });
});

describe('findTrigger', () => {
  it('encuentra el primer cruce ascendente y si no hay, arranca en 0', () => {
    expect(findTrigger(new Float32Array([0.5, 0.2, -0.1, -0.3, 0.1, 0.4]), 6)).toBe(4);
    expect(findTrigger(new Float32Array([0.1, 0.2, 0.3]), 3)).toBe(0);
    expect(findTrigger(new Float32Array([-0.1, 0.1, -0.1, 0.1]), 1)).toBe(0);
  });
});
