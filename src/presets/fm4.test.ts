import { describe, expect, it } from 'vitest';
import { FM4_PARAMS, fm4Values } from '../audio/engines/fm4/params';
import { Fm4Synth } from '../audio/engines/synth/fm4core';
import { FM4_PRESETS } from './fm4';

const SR = 48000;
const ids = new Set(FM4_PARAMS.map((p) => p.id));

/** Una nota (velocity 100, 0,6 s) de cada preset: pico entre −14 y −4 dBFS, sin NaN. */
describe('presets de FM4', () => {
  it('16 presets, con parámetros que existen y en rango', () => {
    expect(FM4_PRESETS).toHaveLength(16);
    for (const pr of FM4_PRESETS) {
      for (const [k, v] of Object.entries(pr.params)) {
        expect(ids.has(k), `${pr.name}: ${k}`).toBe(true);
        const spec = FM4_PARAMS.find((p) => p.id === k)!;
        expect(v, `${pr.name}: ${k}`).toBeGreaterThanOrEqual(spec.min);
        expect(v, `${pr.name}: ${k}`).toBeLessThanOrEqual(spec.max);
      }
    }
  });

  for (const pr of FM4_PRESETS) {
    it(pr.name, () => {
      const s = new Fm4Synth(SR);
      s.setParams(fm4Values(pr.params));
      s.noteOn(pr.rootNote ?? 60, 100, 1);
      const out = new Float32Array(SR * 1.2);
      s.render(out, 0, SR * 0.6);
      s.noteOff(1);
      s.render(out, SR * 0.6, out.length);
      let peak = 0;
      for (const v of out) {
        expect(Number.isFinite(v)).toBe(true);
        peak = Math.max(peak, Math.abs(v));
      }
      const db = 20 * Math.log10(peak);
      expect(db, `${pr.name} pica en ${db.toFixed(1)} dBFS`).toBeGreaterThan(-14);
      expect(db, `${pr.name} pica en ${db.toFixed(1)} dBFS`).toBeLessThan(-4);
    });
  }
});
