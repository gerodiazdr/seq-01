import { describe, expect, it } from 'vitest';
import { createDefaultProject } from '../presets/defaultProject';
import type { Project } from '../state/projectModel';
import { createEngine } from './engine';
import { Mixer } from './mixer';
import { peak, rms, TEST_SR } from './testing/render';

/** Un seno de `freq` entrando al canal del sonido A1, con el proyecto dado. */
async function renderSine(freq: number, setup: (p: Project) => void, seconds = 0.5) {
  const ctx = new OfflineAudioContext(2, Math.round(TEST_SR * seconds), TEST_SR);
  const engine = createEngine(ctx, { meters: false });
  const mixer = new Mixer(engine);
  const p = createDefaultProject();
  setup(p);
  mixer.sync(p, true);
  const osc = ctx.createOscillator();
  osc.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = 0.25;
  osc.connect(g).connect(mixer.input(0, 0));
  osc.start(0);
  osc.stop(seconds / 2);
  const buf = await ctx.startRendering();
  return { data: buf.getChannelData(0), mixer };
}

describe('grafo de mezcla', () => {
  it('la tira: el lowpass apaga los agudos y el highpass los graves', async () => {
    const flat = await renderSine(5000, () => {});
    const lp = await renderSine(5000, (p) => (p.groups[0]!.sounds[0]!.strip.filter = -0.8));
    const flatLow = await renderSine(100, () => {});
    const hp = await renderSine(100, (p) => (p.groups[0]!.sounds[0]!.strip.filter = 0.8));
    expect(rms(lp.data, 0.1, 0.2)).toBeLessThan(rms(flat.data, 0.1, 0.2) * 0.05);
    expect(rms(hp.data, 0.1, 0.2)).toBeLessThan(rms(flatLow.data, 0.1, 0.2) * 0.05);
  });

  it('el drive satura (más pico relativo al RMS) y en 0 no toca la señal', async () => {
    const clean = await renderSine(200, () => {});
    const driven = await renderSine(200, (p) => (p.groups[0]!.sounds[0]!.strip.drive = 100));
    const crest = (d: Float32Array) => peak(d.subarray(4410, 8820)) / rms(d, 0.1, 0.2);
    expect(crest(driven.data)).toBeLessThan(crest(clean.data) * 0.9);
  });

  it('el envío A suena por el retorno; un throw manda la suma de grupos al envío', async () => {
    const dry = await renderSine(440, () => {}, 1.5);
    const sent = await renderSine(440, (p) => (p.groups[0]!.sounds[0]!.sendA = 100), 1.5);
    // Después de que corta el seno (0,75 s), solo queda la cola de la reverb.
    expect(rms(dry.data, 1, 1.4)).toBeLessThan(1e-6);
    expect(rms(sent.data, 1, 1.4)).toBeGreaterThan(1e-4);

    const ctx = new OfflineAudioContext(2, TEST_SR * 1.5, TEST_SR);
    const engine = createEngine(ctx, { meters: false });
    const mixer = new Mixer(engine);
    mixer.sync(createDefaultProject(), true);
    mixer.throws[0]!.gain.value = 1;
    const osc = ctx.createOscillator();
    osc.connect(mixer.input(0, 0));
    osc.start(0);
    osc.stop(0.75);
    const thrown = (await ctx.startRendering()).getChannelData(0);
    expect(rms(thrown, 1, 1.4)).toBeGreaterThan(1e-4);
  });
});
