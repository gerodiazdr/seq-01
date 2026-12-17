/**
 * Reverb por convolución con IR generada (ruido con caída exponencial y filtrado).
 * Regenerar la IR en cada movimiento genera glitches (punto de falla 12): se hace con
 * debounce y crossfade entre dos ConvolverNode.
 */
import { dryWet, smooth, type FxParams, type FxUnit } from './types';

const DEBOUNCE_MS = 150;
const XFADE = 0.08;

/** IR estéreo: ruido decorrelacionado por canal, caída a −60 dB en `decay` s, más opaca con `damp`. */
export function generateIr(
  ctx: BaseAudioContext,
  decay: number,
  size: number,
  damp: number,
): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.round(sr * Math.min(10, decay * 1.1)));
  const ir = ctx.createBuffer(2, len, sr);
  const fadeIn = Math.round(sr * (0.002 + size * 0.025));
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let seed = ch === 0 ? 0x1234567 : 0x7654321;
    let lp = 0;
    for (let i = 0; i < len; i++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const noise = (seed >>> 0) / 0x80000000 - 1;
      const t = i / sr;
      // El filtro se cierra con el tiempo: más damp, cola más oscura.
      const k = Math.max(0.02, 1 - damp * 0.9 * Math.min(1, t / Math.max(0.05, decay)));
      lp += (noise - lp) * k;
      const env = Math.exp((-6.9 * t) / decay) * Math.min(1, i / fadeIn);
      d[i] = lp * env;
    }
  }
  // Normaliza la energía para que el nivel no cambie con el decay.
  let e = 0;
  for (let ch = 0; ch < 2; ch++) for (const v of ir.getChannelData(ch)) e += v * v;
  const g = 0.6 / Math.sqrt(e / 2 || 1);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i]! *= g;
  }
  return ir;
}

export function makeReverb(ctx: BaseAudioContext, p: FxParams): FxUnit {
  const dw = dryWet(ctx);
  const pre = ctx.createDelay(0.5);
  const convs = [ctx.createConvolver(), ctx.createConvolver()];
  const gains = [ctx.createGain(), ctx.createGain()];
  convs.forEach((c, i) => {
    c.normalize = false;
    dw.input.connect(pre);
    pre.connect(c).connect(gains[i]!).connect(dw.wet);
  });
  gains[1]!.gain.value = 0;
  let active = 0;
  let key = '';
  let timer: ReturnType<typeof setTimeout> | undefined;

  const regenerate = (q: FxParams) => {
    const next = 1 - active;
    convs[next]!.buffer = generateIr(ctx, q.decay! / 1000, q.size! / 100, q.damp! / 100);
    const t = ctx.currentTime;
    gains[active]!.gain.setTargetAtTime(0, t, XFADE / 3);
    gains[next]!.gain.setTargetAtTime(1, t, XFADE / 3);
    active = next;
  };

  const unit: FxUnit = {
    input: dw.input,
    output: dw.output,
    set(q) {
      smooth(pre.delayTime, q.predelay! / 1000, ctx);
      dw.setMix(q.mix! / 100);
      const k = `${q.decay}|${q.size}|${q.damp}`;
      if (k === key) return;
      const first = key === '';
      key = k;
      clearTimeout(timer);
      if (first) {
        convs[active]!.buffer = generateIr(ctx, q.decay! / 1000, q.size! / 100, q.damp! / 100);
      } else if (typeof setTimeout === 'undefined' || ctx instanceof OfflineAudioContext) {
        regenerate(q);
      } else {
        timer = setTimeout(() => regenerate(q), DEBOUNCE_MS);
      }
    },
    dispose() {
      clearTimeout(timer);
      [...dw.nodes, pre, ...convs, ...gains].forEach((n) => n.disconnect());
    },
  };
  unit.set(p, { bpm: 120, worklets: false });
  return unit;
}
