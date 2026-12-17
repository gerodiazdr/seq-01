import { describe, expect, it } from 'vitest';
import { validateSpec } from '../../audio/params';
import { PLACEHOLDER_GROUPS, PLACEHOLDER_PARAMS } from './placeholder';

describe('datos de muestra', () => {
  it('los parámetros son schemas válidos', () => {
    expect(PLACEHOLDER_PARAMS.flatMap(validateSpec)).toEqual([]);
  });

  it('8 grupos de hasta 16 sonidos', () => {
    expect(PLACEHOLDER_GROUPS).toHaveLength(8);
    for (const g of PLACEHOLDER_GROUPS) expect(g.sounds.length).toBeLessThanOrEqual(16);
  });
});
