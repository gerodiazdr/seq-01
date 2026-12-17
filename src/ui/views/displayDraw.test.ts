import { describe, expect, it } from 'vitest';
import { TOUCH_FADE_MS, TOUCH_HOLD_MS, touchAlpha } from './displayDraw';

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
