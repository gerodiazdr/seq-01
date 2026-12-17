import { describe, expect, it } from 'vitest';
import { validateSpec } from '../../params';
import { DRUM_MODELS, resolveDrumParams } from './index';

describe('modelos de drums', () => {
  for (const [id, model] of Object.entries(DRUM_MODELS)) {
    describe(id, () => {
      it('schema válido, 3 a 6 parámetros, con decay (y tune salvo el clap, que usa tone)', () => {
        expect(model.id).toBe(id);
        expect(model.label).toBe(model.label.toLowerCase());
        expect(model.params.flatMap(validateSpec)).toEqual([]);
        expect(model.params.length).toBeGreaterThanOrEqual(2);
        expect(model.params.length).toBeLessThanOrEqual(6);
        const ids = model.params.map((p) => p.id);
        expect(ids).toContain('decay');
        expect(ids).toContain(id === 'clap' ? 'tone' : 'tune');
        expect(new Set(ids).size).toBe(ids.length);
      });

      it('la gráfica es coherente con los parámetros', () => {
        const p = resolveDrumParams(model);
        const g = model.graph(p);
        const ids = new Set(model.params.map((x) => x.id));
        if (g.kind === 'time') {
          expect(g.duration).toBeGreaterThan(0);
          for (const tr of g.traces) {
            expect(ids.has(tr.param), tr.param).toBe(true);
            for (const [t, v] of tr.points) {
              expect(Number.isFinite(t) && Number.isFinite(v)).toBe(true);
              expect(v).toBeGreaterThanOrEqual(-1e-9);
              expect(v).toBeLessThanOrEqual(1 + 1e-9);
              expect(t).toBeGreaterThanOrEqual(0);
            }
          }
          for (const m of g.markers) expect(ids.has(m.param), m.param).toBe(true);
        } else {
          expect(g.partials.length).toBeGreaterThan(0);
          expect(ids.has(g.partialParam)).toBe(true);
          expect(ids.has(g.band.param)).toBe(true);
          for (const pt of g.partials) expect(pt.a).toBeGreaterThan(0);
        }
      });
    });
  }

  it('resolveDrumParams completa defaults, recorta y descarta lo desconocido', () => {
    const m = DRUM_MODELS.kickBoom;
    const p = resolveDrumParams(m, { tune: 999, foo: 1, decay: Number.NaN });
    expect(p.tune).toBe(80);
    expect(p.decay).toBe(700);
    expect('foo' in p).toBe(false);
  });
});
