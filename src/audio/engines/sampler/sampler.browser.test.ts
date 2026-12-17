import { describe, expect, it } from 'vitest';
import { reverseBuffer } from '../../samples';
import { rms, TEST_SR } from '../../testing/render';
import { resolveSamplerParams } from './params';
import { SamplerVoice } from './voice';

/** Buffer de prueba: 0,5 s, rampa de amplitud creciente (para detectar el reverse). */
function testBuffer(): AudioBuffer {
  const b = new AudioBuffer({ length: TEST_SR / 2, numberOfChannels: 1, sampleRate: TEST_SR });
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++)
    d[i] = Math.sin((i / TEST_SR) * 2 * Math.PI * 300) * (i / d.length);
  return b;
}

async function render(
  params: Record<string, number>,
  offAt?: number,
  buffer = testBuffer(),
  seconds = 1.5,
) {
  const ctx = new OfflineAudioContext(1, TEST_SR * seconds, TEST_SR);
  const v = new SamplerVoice(
    ctx,
    ctx.destination,
    buffer,
    resolveSamplerParams(params),
    0,
    60,
    60,
    127,
  );
  if (offAt !== undefined) v.release(offAt);
  return (await ctx.startRendering()).getChannelData(0);
}

describe('sampler', () => {
  it('one-shot: suena la región entera aunque llegue el noteOff', async () => {
    const d = await render({ mode: 0 }, 0.05);
    expect(rms(d, 0.4, 0.48)).toBeGreaterThan(0.1);
    expect(rms(d, 0.52, 1)).toBe(0);
  });

  it('gate: el noteOff suelta con el release', async () => {
    const d = await render({ mode: 1, release: 30 }, 0.2);
    expect(rms(d, 0.1, 0.19)).toBeGreaterThan(0.01);
    expect(rms(d, 0.3, 0.5)).toBe(0);
  });

  it('loop: sigue sonando más allá del largo del sample hasta el noteOff', async () => {
    const d = await render({ mode: 2, start: 50, release: 20 }, 1.2);
    expect(rms(d, 0.8, 1.1)).toBeGreaterThan(0.05);
    expect(rms(d, 1.3, 1.5)).toBe(0);
  });

  it('reverse: con el buffer invertido (como lo arma el banco) empieza fuerte', async () => {
    const fwd = await render({ mode: 0 });
    const rev = await render({ mode: 0, reverse: 1 }, undefined, reverseBuffer(testBuffer()));
    expect(rms(fwd, 0.01, 0.05)).toBeLessThan(rms(fwd, 0.4, 0.45));
    expect(rms(rev, 0.01, 0.05)).toBeGreaterThan(rms(rev, 0.4, 0.45));
  });

  it('reverse con región: toma la misma porción del sample, espejada', async () => {
    // start 0 / end 50 al revés = la primera mitad, tocada desde su final.
    const rev = await render(
      { mode: 0, reverse: 1, start: 0, end: 50 },
      undefined,
      reverseBuffer(testBuffer()),
    );
    expect(rms(rev, 0.01, 0.05)).toBeGreaterThan(rms(rev, 0.2, 0.24));
    expect(rms(rev, 0.26, 0.5)).toBe(0);
  });

  it('start/end recortan la región y tune cambia la duración', async () => {
    const d = await render({ mode: 0, start: 0, end: 50 });
    expect(rms(d, 0.2, 0.24)).toBeGreaterThan(0.01);
    expect(rms(d, 0.26, 0.5)).toBe(0);
    const up = await render({ mode: 0, tune: 12 });
    expect(rms(up, 0.26, 0.5)).toBe(0);
  });
});
