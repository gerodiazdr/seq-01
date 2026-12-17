import { describe, expect, it } from 'vitest';
import { opDepths, opLayout } from './fm4Draw';

describe('diagrama de FM4', () => {
  it('profundidades: los que salen abajo, los moduladores arriba', () => {
    expect(opDepths(1)).toEqual([0, 1, 2, 3]); // D→C→B→A
    expect(opDepths(4)).toEqual([0, 1, 1, 2]); // diamante
    expect(opDepths(8)).toEqual([0, 0, 0, 0]); // aditivo
    expect(opDepths(11)).toEqual([0, 0, 1, 2]); // D→C→A, C→B
  });

  it('cajas sin superponerse', () => {
    for (let a = 1; a <= 11; a++) {
      const pos = opLayout(a, 0, 200);
      const keys = new Set(pos.map(([x, y]) => `${x},${y}`));
      expect(keys.size, `algoritmo ${a}`).toBe(4);
    }
  });
});
