import { describe, expect, it } from 'vitest';
import { DUCK_ATTACK, duckGainAt, DuckEnvelope } from './duck';

/** AudioParam de mentira: guarda las llamadas. */
function fakeParam() {
  const calls: [string, number, number][] = [];
  const p = {
    value: 1,
    cancelScheduledValues: (t: number) => calls.push(['cancel', 0, t]),
    setValueAtTime: (v: number, t: number) => calls.push(['set', v, t]),
    linearRampToValueAtTime: (v: number, t: number) => calls.push(['lin', v, t]),
    exponentialRampToValueAtTime: (v: number, t: number) => calls.push(['exp', v, t]),
  };
  return { p: p as unknown as AudioParam, calls };
}

describe('ducking', () => {
  it('baja a amount en ~3 ms y vuelve a 1 en release', () => {
    const { p, calls } = fakeParam();
    const d = new DuckEnvelope(p);
    d.trigger(1, -12, 200);
    const floor = 10 ** (-12 / 20);
    expect(calls).toEqual([
      ['cancel', 0, 1],
      ['set', 1, 1],
      ['lin', floor, 1 + DUCK_ATTACK],
      ['exp', 1, 1 + DUCK_ATTACK + 0.2],
    ]);
    expect(d.valueAt(0.5)).toBe(1);
    expect(d.valueAt(1 + DUCK_ATTACK)).toBeCloseTo(floor);
    // A mitad de la vuelta (exponencial): −6 dB.
    expect(20 * Math.log10(d.valueAt(1 + DUCK_ATTACK + 0.1))).toBeCloseTo(-6, 5);
    expect(d.valueAt(2)).toBe(1);
  });

  it('un golpe encima de otro arranca desde el valor actual (sin cancelAndHoldAtTime)', () => {
    const { p, calls } = fakeParam();
    const d = new DuckEnvelope(p);
    d.trigger(1, -12, 400);
    const mid = d.valueAt(1.1);
    calls.length = 0;
    d.trigger(1.1, -12, 400);
    expect(calls[1]).toEqual(['set', mid, 1.1]);
    expect(mid).toBeLessThan(1);
    expect(mid).toBeGreaterThan(10 ** (-12 / 20));
  });

  it('la curva del display coincide con lo que programa la envolvente', () => {
    const { p } = fakeParam();
    const d = new DuckEnvelope(p);
    const hits = [0.5, 0.62, 1.5];
    for (const h of hits) d.trigger(h, -10, 250);
    for (const t of [0.4, 0.5, 0.501, 0.55, 0.62, 0.7, 0.9, 1.49, 1.6, 3])
      expect(duckGainAt(hits, -10, 250, t)).toBeCloseTo(d.valueAt(t), 9);
  });

  it('stop vuelve a 1 desde donde estaba', () => {
    const { p, calls } = fakeParam();
    const d = new DuckEnvelope(p);
    d.trigger(1, -24, 300);
    calls.length = 0;
    d.cancelAfter(1.05);
    expect(calls.at(-1)).toEqual(['lin', 1, 1.06]);
    expect(d.valueAt(2)).toBe(1);
  });
});
