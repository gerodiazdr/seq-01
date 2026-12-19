import { describe, expect, it } from 'vitest';
import { createDemoProject } from '../../presets/demo';
import { songLengthTicks } from '../../sequencer/song';
import { PPQ } from '../scheduler/timing';
import { ExportAborted, renderProject, stemGroups } from './render';

const peak = (chs: Float32Array[]) =>
  chs.reduce((m, d) => d.reduce((a, x) => Math.max(a, Math.abs(x)), m), 0);

describe('export offline', () => {
  it('una escena suena, no satura y sale igual dos veces (probabilidad incluida)', async () => {
    const p = createDemoProject();
    const a = await renderProject(p, { kind: 'scene', scene: 0 }, { sampleRate: 44100 });
    const b = await renderProject(p, { kind: 'scene', scene: 0 }, { sampleRate: 44100 });
    expect(peak(a.channels)).toBeGreaterThan(0.1);
    expect(peak(a.channels)).toBeLessThan(1);
    expect(a.channels[0]!.length).toBe(b.channels[0]!.length);
    let diff = 0;
    for (let i = 0; i < a.channels[0]!.length; i++)
      diff = Math.max(diff, Math.abs(a.channels[0]![i]! - b.channels[0]![i]!));
    // Iguales salvo el último bit del convolver (por debajo de un LSB de 24 bits).
    expect(diff).toBeLessThan(1e-5);
  }, 60000);

  it('la song dura lo que dice la lista más la cola, con los sintes del worklet', async () => {
    const p = createDemoProject();
    p.bpm = 200; // más corta
    const progress: string[] = [];
    const r = await renderProject(
      p,
      { kind: 'song' },
      {
        sampleRate: 48000,
        onProgress: (_d, _t, label) => progress.push(label),
      },
    );
    const seconds = ((songLengthTicks(p) / PPQ) * 60) / 200;
    expect(r.seconds).toBeCloseTo(seconds);
    expect(r.channels[0]!.length / 48000).toBeGreaterThan(seconds);
    expect(r.channels[0]!.length / 48000).toBeLessThan(seconds + 4);
    // El acid (grupo D, worklet) suena en la escena 2: hay energía en ese tramo.
    const s2 = r.channels[0]!.subarray(
      Math.round(48000 * seconds * (4 / 7)),
      Math.round(48000 * seconds * (5 / 7)),
    );
    expect(peak([s2])).toBeGreaterThan(0.05);
    expect(progress.some((l) => l.startsWith('escena 2 electro'))).toBe(true);
  }, 60000);

  it('se puede cancelar', async () => {
    const ac = new AbortController();
    const job = renderProject(
      createDemoProject(),
      { kind: 'song' },
      {
        sampleRate: 44100,
        signal: ac.signal,
        onProgress: (done) => done > 2 && ac.abort(),
      },
    );
    await expect(job).rejects.toBeInstanceOf(ExportAborted);
  }, 60000);

  it('stems: un WAV por grupo con sus envíos; sumados suenan como la mezcla sin limiter', async () => {
    const p = createDemoProject();
    const target = { kind: 'scene', scene: 0 } as const;
    // La escena house: PUNCH (B) y FM4 (C, con el bajo que baja con el kick de B).
    expect(stemGroups(p, target)).toEqual([1, 2]);
    const opts = { sampleRate: 44100, limiter: false };
    const mix = await renderProject(p, target, opts);
    const stems = await Promise.all(
      [1, 2].map((g) => renderProject(p, target, { ...opts, stem: g })),
    );
    let err = 0;
    let energy = 0;
    for (let i = 0; i < mix.channels[0]!.length; i++) {
      const sum = stems[0]!.channels[0]![i]! + stems[1]!.channels[0]![i]!;
      err += (sum - mix.channels[0]![i]!) ** 2;
      energy += mix.channels[0]![i]! ** 2;
    }
    // Menos de −60 dB de diferencia (el convolver varía en el último bit).
    expect(err / energy).toBeLessThan(1e-6);
    // Cada stem tiene lo suyo: el de C no tiene los golpes de B, pero sí su ducking.
    expect(peak(stems[0]!.channels)).toBeGreaterThan(0.1);
    expect(peak(stems[1]!.channels)).toBeGreaterThan(0.05);
  }, 90000);
});
