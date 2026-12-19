import { describe, expect, it } from 'vitest';
import { createDefaultProject } from '../presets/defaultProject';
import type { Project } from '../state/projectModel';
import { LIMITER_LOOKAHEAD as LOOKAHEAD } from './clock';
import { createEngine } from './engine';
import { Mixer } from './mixer';
import { createPlayer } from './player';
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

/** Un seno de 1 kHz en el canal de A1 y golpes de la fuente (B1, el kick de PUNCH). */
async function renderDuck(
  setup: (p: Project) => void,
  hits: (ctl: { mixer: Mixer; player: ReturnType<typeof createPlayer> }) => void,
  seconds = 1.2,
) {
  const ctx = new OfflineAudioContext(2, Math.round(TEST_SR * seconds), TEST_SR);
  const engine = createEngine(ctx, { meters: false });
  const mixer = new Mixer(engine);
  const p = createDefaultProject();
  // El kick casi no suena (−60 dB): lo que se mide es el destino.
  p.groups[1]!.sounds[0]!.level = -60;
  setup(p);
  mixer.sync(p, true);
  const player = createPlayer(engine, mixer, () => p);
  const osc = ctx.createOscillator();
  osc.frequency.value = 1000;
  const g = ctx.createGain();
  g.gain.value = 0.25;
  osc.connect(g).connect(mixer.input(0, 0));
  osc.start(0);
  osc.stop(seconds * 0.8);
  hits({ mixer, player });
  return (await ctx.startRendering()).getChannelData(0);
}

/** Salto más grande entre dos muestras seguidas (un click es un salto). */
function maxStep(d: Float32Array, fromS: number, toS: number): number {
  let m = 0;
  for (let i = Math.round(fromS * TEST_SR) + 1; i < Math.round(toS * TEST_SR); i++)
    m = Math.max(m, Math.abs(d[i]! - d[i - 1]!));
  return m;
}

const SOUND_DUCK = (p: Project) => {
  p.groups[0]!.sounds[0]!.duck = { source: { group: 1, sound: 0 }, amount: -12, release: 200 };
};

describe('ducking', () => {
  it('el golpe de la fuente baja el destino en ~3 ms, sin clicks, y vuelve en el release', async () => {
    const d = await renderDuck(SOUND_DUCK, ({ player }) => player.trigger(1, 0, 0.2, 127));
    const ref = rms(d, 0.1, 0.19);
    const db = (at: number) =>
      20 * Math.log10(rms(d, at + LOOKAHEAD - 0.005, at + LOOKAHEAD + 0.005) / ref);
    expect(db(0.21)).toBeLessThan(-10.5);
    expect(db(0.21)).toBeGreaterThan(-12.5);
    // A mitad del release (exponencial en dB): ~−6 dB.
    expect(db(0.303)).toBeGreaterThan(-7);
    expect(db(0.303)).toBeLessThan(-5);
    expect(Math.abs(db(0.45))).toBeLessThan(0.3);
    // El seno de 1 kHz salta como mucho ~0,036 por muestra; un click saltaría mucho más.
    expect(maxStep(d, 0.19, 0.3)).toBeLessThan(0.045);
  });

  it('golpes encimados reprograman desde el valor actual (sin saltos)', async () => {
    const d = await renderDuck(SOUND_DUCK, ({ player }) => {
      player.trigger(1, 0, 0.2, 127);
      player.trigger(1, 0, 0.26, 127);
    });
    const ref = rms(d, 0.1, 0.19);
    const at = 0.265 + LOOKAHEAD;
    expect(20 * Math.log10(rms(d, at, at + 0.01) / ref)).toBeLessThan(-10.5);
    expect(maxStep(d, 0.24, 0.3)).toBeLessThan(0.045);
  });

  it('el ducking de un grupo baja todo el bus; con la fuente muteada no baja', async () => {
    const groupDuck = (p: Project) => {
      p.groups[0]!.duck = { source: { group: 1, sound: 0 }, amount: -18, release: 100 };
    };
    const d = await renderDuck(groupDuck, ({ player }) => player.trigger(1, 0, 0.2, 127));
    const ref = rms(d, 0.1, 0.19);
    const at = 0.205 + LOOKAHEAD;
    expect(20 * Math.log10(rms(d, at, at + 0.006) / ref)).toBeLessThan(-15);
    const muted = await renderDuck(
      (p) => {
        groupDuck(p);
        p.groups[1]!.sounds[0]!.mute = true;
      },
      ({ player }) => player.trigger(1, 0, 0.2, 127),
    );
    expect(
      Math.abs(20 * Math.log10(rms(muted, 0.204, 0.214) / rms(muted, 0.1, 0.19))),
    ).toBeLessThan(0.3);
  });

  it('stop descarta los duckings programados a futuro', async () => {
    const d = await renderDuck(SOUND_DUCK, ({ player }) => {
      player.trigger(1, 0, 0.5, 127);
      player.cancelAfter(0.3);
    });
    expect(Math.abs(20 * Math.log10(rms(d, 0.5, 0.52) / rms(d, 0.1, 0.19)))).toBeLessThan(0.3);
  });
});
