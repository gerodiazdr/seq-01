import { describe, expect, it } from 'vitest';
import { FM4_INDEX, fm4Values } from '../fm4/params';
import { Fm4Synth } from './fm4core';

const SR = 48000;

function render(synth: Fm4Synth, seconds: number, events: [time: number, fn: () => void][] = []) {
  const out = new Float32Array(Math.round(seconds * SR));
  const sorted = [...events].sort((a, b) => a[0] - b[0]);
  let pos = 0;
  for (const [t, fn] of sorted) {
    const f = Math.min(out.length, Math.round(t * SR));
    synth.render(out, pos, f);
    fn();
    pos = f;
  }
  synth.render(out, pos, out.length);
  return out;
}

const zcr = (d: Float32Array, a: number, b: number) => {
  let n = 0;
  for (let i = Math.round(a * SR) + 1; i < Math.round(b * SR); i++)
    if (d[i - 1]! < 0 !== d[i]! < 0) n++;
  return n / 2 / (b - a);
};
const peak = (d: Float32Array) => d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const rms = (d: Float32Array, a: number, b: number) => {
  let s = 0;
  const i0 = Math.round(a * SR);
  const i1 = Math.round(b * SR);
  for (let i = i0; i < i1; i++) s += d[i]! ** 2;
  return Math.sqrt(s / (i1 - i0));
};

describe('FM4', () => {
  it('con los defaults suena un seno en la altura de la nota', () => {
    const s = new Fm4Synth(SR);
    s.noteOn(69, 127, 1);
    const d = render(s, 0.5);
    expect(zcr(d, 0.1, 0.4)).toBeCloseTo(440, -1);
    expect(peak(d)).toBeGreaterThan(0.1);
  });

  it('noteOff libera y la voz termina', () => {
    const s = new Fm4Synth(SR);
    s.setParams(fm4Values({ aRelease: 100 }));
    s.noteOn(60, 100, 1);
    const d = render(s, 1, [[0.2, () => s.noteOff(1)]]);
    expect(rms(d, 0.1, 0.2)).toBeGreaterThan(0.01);
    expect(rms(d, 0.6, 1)).toBe(0);
    expect(s.activeVoices).toBe(0);
  });

  it('8 voces como máximo y roba sin romper', () => {
    const s = new Fm4Synth(SR);
    for (let i = 0; i < 10; i++) s.noteOn(48 + i, 100, i);
    const d = render(s, 0.2);
    expect(s.activeVoices).toBe(8);
    expect(d.every((v) => Number.isFinite(v))).toBe(true);
  });

  it('mono: legato con una sola voz y glide hacia la nueva nota', () => {
    const s = new Fm4Synth(SR);
    s.setParams(fm4Values({ voices: 1, glide: 80 }));
    s.noteOn(57, 100, 1);
    const d = render(s, 1, [[0.3, () => s.noteOn(69, 100, 2)]]);
    expect(s.activeVoices).toBe(1);
    expect(zcr(d, 0.1, 0.28)).toBeCloseTo(220, -1);
    expect(zcr(d, 0.7, 0.95)).toBeCloseTo(440, -1);
  });

  it('todos los algoritmos con feedback y moduladores al máximo dan una salida finita y acotada', () => {
    for (let algo = 1; algo <= 11; algo++) {
      const s = new Fm4Synth(SR);
      s.setParams(
        fm4Values({
          algorithm: algo,
          aLevel: 100,
          bLevel: 100,
          cLevel: 100,
          dLevel: 100,
          aFeedback: 100,
          dFeedback: 100,
          dCoarse: 7,
          aWave: 8,
        }),
      );
      for (let n = 0; n < 4; n++) s.noteOn(48 + n * 4, 127, n);
      const d = render(s, 0.3);
      expect(
        d.every((v) => Number.isFinite(v)),
        `algoritmo ${algo}`,
      ).toBe(true);
      expect(peak(d), `algoritmo ${algo}`).toBeLessThan(2);
    }
  });

  it('cambiar de algoritmo en vivo no dispara el volumen', () => {
    const s = new Fm4Synth(SR);
    const base = fm4Values({ bLevel: 80, cLevel: 80, dLevel: 80 });
    s.setParams(base);
    s.noteOn(60, 110, 1);
    const before = render(s, 0.3);
    const after = new Float32Array(Math.round(0.3 * SR));
    for (let algo = 1; algo <= 11; algo++) {
      base[FM4_INDEX.algorithm!] = algo;
      s.setParams(base);
      s.render(
        after,
        Math.round(((algo - 1) / 11) * after.length),
        Math.round((algo / 11) * after.length),
      );
    }
    expect(peak(after)).toBeLessThan(peak(before) * 2.5);
  });

  it('un operador fijo ignora la nota', () => {
    const s = new Fm4Synth(SR);
    s.setParams(fm4Values({ aFixed: 1, aFreq: 1000 }));
    s.noteOn(40, 100, 1);
    expect(zcr(render(s, 0.3), 0.05, 0.25)).toBeCloseTo(1000, -1);
  });
});
