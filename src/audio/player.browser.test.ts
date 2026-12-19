import { describe, expect, it } from 'vitest';
import { createDefaultProject } from '../presets/defaultProject';
import type { Project } from '../state/projectModel';
import { createEngine } from './engine';
import { Mixer } from './mixer';
import { createPlayer } from './player';
import { peak, rms, TEST_SR } from './testing/render';

async function render(
  seconds: number,
  play: (p: ReturnType<typeof createPlayer>) => void,
  project: Project = createDefaultProject(),
) {
  const ctx = new OfflineAudioContext(2, Math.round(TEST_SR * seconds), TEST_SR);
  const engine = createEngine(ctx, { meters: false });
  const mixer = new Mixer(engine);
  mixer.sync(project);
  const player = createPlayer(engine, mixer, () => project);
  play(player);
  const buf = await ctx.startRendering();
  return buf.getChannelData(0);
}

const BOOM = 0;
const CLOSED = 4;
const OPEN = 5;

describe('player', () => {
  it('el closed hat corta al open hat', async () => {
    const free = await render(1, (p) => p.trigger(BOOM, OPEN, 0, 127));
    const choked = await render(1, (p) => {
      p.trigger(BOOM, OPEN, 0, 127);
      p.trigger(BOOM, CLOSED, 0.2, 1);
    });
    expect(rms(free, 0.3, 0.4)).toBeGreaterThan(1e-6);
    // Los biquads de la tira dejan una cola infinitesimal (< −200 dB): silencio.
    expect(rms(choked, 0.3, 0.4)).toBeLessThan(1e-9);
  });

  it('un pad vacío no dispara nada', async () => {
    let ok = true;
    const d = await render(0.5, (p) => (ok = p.trigger(6, 0, 0, 127)));
    expect(ok).toBe(false);
    expect(peak(d)).toBe(0);
  });

  it('mute del sonido lo silencia', async () => {
    const project = createDefaultProject();
    project.groups[BOOM]!.sounds[0]!.mute = true;
    const d = await render(0.5, (p) => p.trigger(BOOM, 0, 0, 127), project);
    expect(peak(d)).toBe(0);
  });

  it('mute del grupo también calla sus envíos a la reverb y al delay', async () => {
    const project = createDefaultProject();
    project.groups[BOOM]!.sounds[2]!.sendA = 100;
    project.groups[BOOM]!.sounds[2]!.sendB = 100;
    const sent = await render(1, (p) => p.trigger(BOOM, 2, 0, 127), project);
    expect(rms(sent, 0.6, 0.9)).toBeGreaterThan(1e-5);
    project.groups[BOOM]!.mute = true;
    const muted = await render(1, (p) => p.trigger(BOOM, 2, 0, 127), project);
    expect(peak(muted)).toBe(0);
  });

  it('un beat completo de BOOM queda cerca de −6 dBFS sin pasar el limiter', async () => {
    const d = await render(2, (p) => {
      for (let i = 0; i < 4; i++) {
        const t = i * 0.5;
        p.trigger(BOOM, 0, t, 110);
        p.trigger(BOOM, CLOSED, t, 90);
        p.trigger(BOOM, CLOSED, t + 0.25, 70);
        if (i % 2 === 1) p.trigger(BOOM, 2, t, 110);
      }
    });
    const db = 20 * Math.log10(peak(d));
    expect(db).toBeGreaterThan(-12);
    expect(db).toBeLessThan(-3);
  });
});
