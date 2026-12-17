import { describe, expect, it } from 'vitest';
import { peak, rms, TEST_SR } from '../testing/render';
import { delaySeconds, FX_DEFS, FX_TYPES, resolveFxParams, type FxType } from './defs';
import { FxSlotNode } from './slot';

/** Pasa un click (impulso de 10 ms) o un seno por un efecto, en estéreo. */
async function process(
  type: FxType | null,
  params: Record<string, number> = {},
  opts: { seconds?: number; bypass?: boolean; sine?: boolean } = {},
) {
  const seconds = opts.seconds ?? 2;
  const ctx = new OfflineAudioContext(2, TEST_SR * seconds, TEST_SR);
  const src = ctx.createBufferSource();
  const b = ctx.createBuffer(1, opts.sine ? TEST_SR * seconds : TEST_SR * 0.01, TEST_SR);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++)
    d[i] = opts.sine ? Math.sin((i / TEST_SR) * 2 * Math.PI * 220) * 0.5 : 0.8 * (1 - i / d.length);
  src.buffer = b;
  const slot = new FxSlotNode(ctx);
  slot.apply(type ? { type, bypass: !!opts.bypass, params } : undefined, {
    bpm: 120,
    worklets: false,
  });
  src.connect(slot.input);
  slot.output.connect(ctx.destination);
  src.start(0);
  const out = await ctx.startRendering();
  return { l: out.getChannelData(0), r: out.getChannelData(1) };
}

describe('efectos', () => {
  for (const type of FX_TYPES) {
    it(`${type}: salida finita, acotada y no muda`, async () => {
      const { l, r } = await process(type, {}, { sine: true, seconds: 1 });
      for (const ch of [l, r]) {
        expect(ch.every((v) => Number.isFinite(v))).toBe(true);
        expect(peak(ch)).toBeLessThan(2);
      }
      expect(rms(l, 0.3, 0.9)).toBeGreaterThan(0.01);
    });
  }

  it('bypass: pasa la señal seca', async () => {
    const dry = await process(null, {}, { sine: true, seconds: 0.5 });
    const byp = await process('drive', { amount: 100 }, { sine: true, seconds: 0.5, bypass: true });
    expect(rms(byp.l, 0.2, 0.4)).toBeCloseTo(rms(dry.l, 0.2, 0.4), 3);
  });

  it('delay: los ecos caen en el tiempo del tempo (1/8 a 120 BPM = 0,25 s)', async () => {
    const t = delaySeconds(3, 120);
    expect(t).toBeCloseTo(0.25, 9);
    const { l } = await process('delay', {
      time: 3,
      feedback: 50,
      mix: 100,
      pingpong: 0,
      tone: 15000,
    });
    expect(rms(l, t, t + 0.012)).toBeGreaterThan(0.05);
    expect(rms(l, t + 0.05, 2 * t - 0.02)).toBeLessThan(0.005);
    expect(rms(l, 2 * t, 2 * t + 0.012)).toBeGreaterThan(0.02);
  });

  it('delay ping-pong: el primer eco a la izquierda, el segundo a la derecha', async () => {
    const t = 0.25;
    const { l, r } = await process('delay', {
      time: 3,
      feedback: 60,
      mix: 100,
      pingpong: 1,
      tone: 15000,
    });
    expect(rms(l, t, t + 0.012)).toBeGreaterThan(rms(r, t, t + 0.012) * 4);
    expect(rms(r, 2 * t, 2 * t + 0.012)).toBeGreaterThan(rms(l, 2 * t, 2 * t + 0.012) * 4);
  });

  it('reverb: la cola dura según el decay', async () => {
    const short = await process('reverb', { decay: 400, mix: 100 }, { seconds: 2 });
    const long = await process('reverb', { decay: 3000, mix: 100 }, { seconds: 2 });
    expect(rms(long.l, 0.8, 1.2)).toBeGreaterThan(rms(short.l, 0.8, 1.2) * 20);
    expect(rms(short.l, 1.2, 2)).toBeLessThan(1e-3);
  });

  it('los schemas tienen hasta 6 parámetros (con fx y bypass entran en 8 encoders)', () => {
    for (const t of FX_TYPES) {
      expect(FX_DEFS[t].params.length).toBeLessThanOrEqual(6);
      expect(Object.keys(resolveFxParams(FX_DEFS[t]))).toHaveLength(FX_DEFS[t].params.length);
    }
  });
});
