import { describe, expect, it } from 'vitest';
import { contrastRatio, hexToRgb, mix, onColor } from './color';
import { color, groupColor } from './palette';

describe('color', () => {
  it('parsea hex', () => {
    expect(hexToRgb('#FF5A1F')).toEqual([255, 90, 31]);
    expect(() => hexToRgb('red')).toThrow();
  });

  it('mezcla en los extremos y al medio', () => {
    expect(mix('#000000', '#FFFFFF', 0)).toBe('#000000');
    expect(mix('#000000', '#FFFFFF', 1)).toBe('#FFFFFF');
    expect(mix('#000000', '#FFFFFF', 0.5)).toBe('#808080');
  });

  it('contraste tinta/blanco ≈ 18.7', () => {
    expect(contrastRatio(color.ink, color.white)).toBeCloseTo(18.73, 1);
  });

  it('solo el azul lleva texto blanco', () => {
    const white = Object.entries(groupColor)
      .filter(([, hex]) => onColor(hex) === color.white)
      .map(([id]) => id);
    expect(white).toEqual(['B']);
  });
});
