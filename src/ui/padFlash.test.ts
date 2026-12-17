import { describe, expect, it, vi } from 'vitest';
import { flashPad, flashPeak, registerPadFlash } from './padFlash';

describe('flash de pads', () => {
  it('dispara el pad registrado y deja de hacerlo al desregistrar', () => {
    const fn = vi.fn();
    const off = registerPadFlash(3, fn);
    flashPad(3, 90);
    expect(fn).toHaveBeenCalledWith(90);
    off();
    flashPad(3);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('desregistrar un handler viejo no borra al nuevo', () => {
    const a = vi.fn();
    const b = vi.fn();
    const offA = registerPadFlash(5, a);
    registerPadFlash(5, b);
    offA();
    flashPad(5);
    expect(b).toHaveBeenCalledOnce();
  });

  it('el pico crece con la velocity', () => {
    expect(flashPeak(127)).toBe(1);
    expect(flashPeak(1)).toBeGreaterThan(0.35);
    expect(flashPeak(64)).toBeLessThan(flashPeak(100));
  });
});
