import { describe, expect, it } from 'vitest';
import { cellX, playheadX } from './sequencerLayout';

describe('geometría de la grilla', () => {
  it('celdas de 47 px con 4 px entre pasos y 10 px entre tiempos', () => {
    expect(cellX(0)).toBe(159);
    expect(cellX(1)).toBe(159 + 51);
    expect(cellX(4)).toBe(159 + 4 * 51 + 6);
    expect(cellX(15) + 47).toBe(159 + 16 * 47 + 12 * 4 + 3 * 10);
  });

  it('el playhead cae en el hueco antes de la celda', () => {
    expect(playheadX(0)).toBe(156);
    expect(playheadX(4)).toBe(cellX(4) - 3);
  });
});
