import { describe, expect, it } from 'vitest';
import { createDefaultProject } from '../presets/defaultProject';
import { createSound } from './projectModel';
import { findEmptyPad } from './resampleActions';

describe('resampleo', () => {
  it('el destino es el primer pad vacío desde el grupo actual, dando la vuelta', () => {
    const p = createDefaultProject();
    // B (PUNCH) y C (FM4) están llenos; D (SUBTRACT) tiene 8 sonidos.
    expect(findEmptyPad(p, 1)).toEqual({ gi: 3, si: 8 });
    expect(findEmptyPad(p, 5)).toEqual({ gi: 5, si: 0 });
    for (const g of p.groups)
      g.sounds = g.sounds.map((s) =>
        s.engine.type === 'empty'
          ? createSound({ name: 'x', engine: { type: 'fm4', params: {} } })
          : s,
      );
    expect(findEmptyPad(p, 0)).toBeNull();
  });
});
