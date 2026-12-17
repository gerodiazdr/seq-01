import { describe, expect, it } from 'vitest';
import { passesProbability } from './probability';

describe('probabilidad', () => {
  it('es determinística', () => {
    const a = Array.from({ length: 50 }, (_, k) => passesProbability('p', k, 'e', 50));
    const b = Array.from({ length: 50 }, (_, k) => passesProbability('p', k, 'e', 50));
    expect(a).toEqual(b);
  });

  it('respeta la proporción y los extremos', () => {
    const n = 4000;
    const hits = Array.from({ length: n }, (_, k) => passesProbability('pat', k, 'ev', 60)).filter(
      Boolean,
    ).length;
    expect(hits / n).toBeGreaterThan(0.56);
    expect(hits / n).toBeLessThan(0.64);
    expect(passesProbability('p', 0, 'e', 100)).toBe(true);
    expect(passesProbability('p', 0, 'e', 0)).toBe(false);
  });

  it('cambia entre vueltas y entre eventos', () => {
    const loops = new Set(Array.from({ length: 20 }, (_, k) => passesProbability('p', k, 'e', 50)));
    expect(loops.size).toBe(2);
  });
});
