import { describe, expect, it } from 'vitest';
import { hasNaN, peak, renderDrums, rms, toDb, zcrHz } from '../../testing/render';
import { DRUM_MODEL_IDS } from './index';

/** Normalización (levels.ts): con defaults y velocity 127, cada modelo pica en −6 dBFS ± 1,5. */
const TARGET_DB = -6;
const TOLERANCE_DB = 1.5;

describe('render offline de cada modelo (defaults, velocity 127, 2 s)', () => {
  for (const id of DRUM_MODEL_IDS) {
    it(id, async () => {
      const d = await renderDrums([{ model: id }], 2);
      const db = toDb(peak(d));
      expect(hasNaN(d)).toBe(false);
      expect(peak(d)).toBeLessThanOrEqual(1);
      expect(Math.abs(db - TARGET_DB), `${id} pica en ${db.toFixed(2)} dBFS`).toBeLessThan(
        TOLERANCE_DB,
      );
      expect(rms(d, 1.95, 2), `${id} no termina en silencio`).toBeLessThan(1e-5);
    });
  }
});

describe('carácter de las recetas', () => {
  it('kick boom: barrido desde arriba hasta la afinación, cola larga', async () => {
    const d = await renderDrums([
      { model: 'kickBoom', params: { tune: 50, pitch: 16, decay: 900 } },
    ]);
    expect(zcrHz(d, 0.002, 0.012)).toBeGreaterThan(80);
    expect(zcrHz(d, 0.15, 0.45)).toBeCloseTo(50, -1);
    expect(rms(d, 0.4, 0.5)).toBeGreaterThan(rms(d, 0.8, 0.9));
    expect(rms(d, 0.4, 0.5)).toBeGreaterThan(0.005);
  });

  it('kick punch: arranca en ~200 Hz y cae a ~55 en menos de 60 ms', async () => {
    const d = await renderDrums([
      { model: 'kickPunch', params: { tune: 55, pitch: 24, attack: 0 } },
    ]);
    expect(zcrHz(d, 0, 0.008)).toBeGreaterThan(120);
    expect(zcrHz(d, 0.06, 0.3)).toBeCloseTo(55, -1);
  });

  it('hat cerrado corto, abierto largo, ambos agudos', async () => {
    const closed = await renderDrums([{ model: 'hatClosed', params: { decay: 60 } }]);
    const open = await renderDrums([{ model: 'hatOpen', params: { decay: 450 } }]);
    expect(rms(closed, 0.1, 0.2)).toBeLessThan(1e-4);
    expect(rms(open, 0.1, 0.2)).toBeGreaterThan(1e-3);
    expect(zcrHz(open, 0.005, 0.1)).toBeGreaterThan(5000);
  });

  it('snare: el ruido (tone 100) es más brillante que el cuerpo (tone 0)', async () => {
    const body = await renderDrums([{ model: 'snareBoom', params: { tone: 0 } }]);
    const noise = await renderDrums([{ model: 'snareBoom', params: { tone: 100 } }]);
    expect(zcrHz(body, 0.005, 0.05)).toBeLessThan(600);
    expect(zcrHz(noise, 0.005, 0.05)).toBeGreaterThan(2000);
  });

  it('clap: ráfagas separadas antes de la cola', async () => {
    const d = await renderDrums([{ model: 'clap', params: { spread: 12 } }]);
    // Entre ráfagas el nivel cae claramente.
    expect(rms(d, 0.009, 0.0114)).toBeLessThan(rms(d, 0.0125, 0.016) * 0.6);
  });

  it('toms afinados donde dicen', async () => {
    for (const tune of [80, 120, 165]) {
      const d = await renderDrums([{ model: 'tom', params: { tune, noise: 0, pitch: 0 } }]);
      expect(zcrHz(d, 0.05, 0.25)).toBeCloseTo(tune, -1);
    }
  });

  it('la velocity cambia el nivel', async () => {
    const loud = await renderDrums([{ model: 'clave', velocity: 127 }]);
    const soft = await renderDrums([{ model: 'clave', velocity: 40 }]);
    expect(peak(soft)).toBeLessThan(peak(loud) * 0.3);
  });

  it('reverse crash crece hasta el final', async () => {
    const d = await renderDrums([{ model: 'reverseCrash', params: { decay: 1000 } }]);
    expect(rms(d, 0.9, 0.99)).toBeGreaterThan(rms(d, 0.1, 0.2) * 10);
  });
});
