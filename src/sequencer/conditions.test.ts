import { describe, expect, it } from 'vitest';
import { passesCondition } from './conditions';
import { euclid } from './euclid';

describe('condiciones', () => {
  it('A:B suena en la vuelta A de cada B', () => {
    const plays = (c: '1:2' | '2:2' | '3:4') =>
      Array.from({ length: 8 }, (_, loop) => passesCondition(c, loop, false));
    expect(plays('1:2')).toEqual([true, false, true, false, true, false, true, false]);
    expect(plays('2:2')).toEqual([false, true, false, true, false, true, false, true]);
    expect(plays('3:4')).toEqual([false, false, true, false, false, false, true, false]);
  });

  it('first, fill y sus contrarios', () => {
    expect([0, 1, 2].map((l) => passesCondition('first', l, false))).toEqual([true, false, false]);
    expect([0, 1].map((l) => passesCondition('notFirst', l, false))).toEqual([false, true]);
    expect(passesCondition('fill', 3, true)).toBe(true);
    expect(passesCondition('fill', 3, false)).toBe(false);
    expect(passesCondition('notFill', 3, true)).toBe(false);
    expect(passesCondition('always', 9, true)).toBe(true);
  });
});

describe('euclídeo', () => {
  const s = (p: boolean[]) => p.map((x) => (x ? 'x' : '.')).join('');
  it('reparte los golpes parejo y arranca en el paso 1', () => {
    expect(s(euclid(3, 8))).toBe('x..x..x.');
    expect(s(euclid(5, 8))).toBe('x.xx.xx.');
    expect(s(euclid(4, 16))).toBe('x...x...x...x...');
    expect(s(euclid(5, 12))).toMatch(/^x/);
    expect(euclid(5, 12).filter(Boolean)).toHaveLength(5);
    expect(s(euclid(0, 4))).toBe('....');
    expect(s(euclid(9, 4))).toBe('xxxx');
  });

  it('rotate corre el patrón a la derecha', () => {
    expect(s(euclid(3, 8, 1))).toBe('.x..x..x');
    expect(s(euclid(3, 8, -1))).toBe('..x..x.x');
  });
});
