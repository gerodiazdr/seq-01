import { describe, expect, it } from 'vitest';
import { CANVAS_H, CANVAS_W, fitCanvas } from './fit';

describe('fitCanvas', () => {
  it('1:1 en un viewport del tamaño del lienzo', () => {
    expect(fitCanvas(CANVAS_W, CANVAS_H)).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it('limita por el alto y centra en horizontal', () => {
    const f = fitCanvas(1920, 900);
    expect(f.scale).toBe(1);
    expect(f.x).toBe(240);
    expect(f.y).toBe(0);
  });

  it('limita por el ancho y centra en vertical', () => {
    const f = fitCanvas(1280, 1000);
    expect(f.scale).toBeCloseTo(1280 / 1440, 9);
    expect(f.x).toBe(0);
    expect(f.y).toBe(Math.round((1000 - 900 * f.scale) / 2));
  });

  it('escala hacia arriba en pantallas grandes', () => {
    expect(fitCanvas(2880, 1800).scale).toBe(2);
  });
});
