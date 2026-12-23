import { describe, expect, it } from 'vitest';
import { createDefaultProject } from '../../../presets/defaultProject';
import { LADDER_PRESETS } from '../../../presets/ladder';
import { createEngine } from '../../engine';
import { Mixer } from '../../mixer';
import { createPlayer } from '../../player';
import { TEST_SR } from '../../testing/render';
import { loadSynthWorklet } from '../synth/node';

/** Un preset del grupo G por el worklet real: 1,25 s apretado y la cola. */
async function renderPreset(index: number, seconds = 4.5) {
  const ctx = new OfflineAudioContext(2, Math.round(TEST_SR * seconds), TEST_SR);
  expect(await loadSynthWorklet(ctx)).toBe(true);
  const engine = createEngine(ctx, { meters: false });
  const mixer = new Mixer(engine);
  const p = createDefaultProject();
  mixer.setContext({ worklets: true });
  mixer.sync(p, true);
  const player = createPlayer(
    engine,
    mixer,
    () => p,
    () => true,
  );
  player.syncParams(p);
  expect(player.trigger(6, index, 0.05, 100, 1.25)).toBe(true);
  await player.flush(5000);
  return (await ctx.startRendering()).getChannelData(0);
}

describe('LADDER en el worklet', () => {
  it('los 12 presets suenan sin NaN, sin pasar 0 dBFS y terminan en silencio', async () => {
    for (let i = 0; i < LADDER_PRESETS.length; i++) {
      const d = await renderPreset(i);
      let peak = 0;
      let tail = 0;
      for (let k = 0; k < d.length; k++) {
        const v = Math.abs(d[k]!);
        expect(Number.isFinite(v)).toBe(true);
        peak = Math.max(peak, v);
        if (k > d.length - TEST_SR * 0.1) tail = Math.max(tail, v);
      }
      expect(peak, LADDER_PRESETS[i]!.name).toBeGreaterThan(0.05);
      expect(peak, LADDER_PRESETS[i]!.name).toBeLessThanOrEqual(1);
      expect(tail, LADDER_PRESETS[i]!.name).toBeLessThan(1e-3);
    }
  }, 120000);
});
