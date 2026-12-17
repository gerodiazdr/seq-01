import { describe, expect, it } from 'vitest';
import { SUBTRACT_PARAMS, subtractValues } from '../audio/engines/subtract/params';
import { SubtractSynth } from '../audio/engines/synth/subcore';
import { SUBTRACT_PRESETS } from './subtract';

const SR = 48000;

describe('presets de SUBTRACT', () => {
  it('parámetros que existen y en rango', () => {
    for (const pr of SUBTRACT_PRESETS) {
      for (const [k, v] of Object.entries(pr.params)) {
        const spec = SUBTRACT_PARAMS.find((p) => p.id === k);
        expect(spec, `${pr.name}: ${k}`).toBeDefined();
        expect(v).toBeGreaterThanOrEqual(spec!.min);
        expect(v).toBeLessThanOrEqual(spec!.max);
      }
    }
  });

  for (const pr of SUBTRACT_PRESETS) {
    it(pr.name, () => {
      const s = new SubtractSynth(SR);
      s.setParams(subtractValues(pr.params));
      s.noteOn(pr.rootNote ?? 60, 100, 1);
      const out = new Float32Array(SR * 1.2);
      s.render(out, 0, SR * 0.8);
      s.noteOff(1);
      s.render(out, SR * 0.8, out.length);
      const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      const db = 20 * Math.log10(peak);
      expect(db, `${pr.name} pica en ${db.toFixed(1)} dBFS`).toBeGreaterThan(-14);
      expect(db, `${pr.name} pica en ${db.toFixed(1)} dBFS`).toBeLessThan(-4);
    });
  }
});
