import { describe, expect, it } from 'vitest';
import { patternCells } from './patternDraw';

describe('resumen del pattern', () => {
  it('velocity máxima por celda de 1/16, una fila por sonido', () => {
    const cells = patternCells(
      [
        { sound: 0, tick: 0, velocity: 100 },
        { sound: 0, tick: 2, velocity: 120 }, // nudge chico: misma celda
        { sound: 2, tick: 96, velocity: 50 },
        { sound: 20, tick: 0, velocity: 127 }, // fuera de rango: se ignora
      ],
      384,
    );
    expect(cells).toHaveLength(16);
    expect(cells[0]).toHaveLength(16);
    expect(cells[0]![0]).toBe(120);
    expect(cells[2]![4]).toBe(50);
    expect(cells[1]!.every((v) => v === 0)).toBe(true);
    expect(patternCells([], 768)[0]).toHaveLength(32);
  });
});
