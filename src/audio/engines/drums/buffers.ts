/**
 * Buffers compartidos por contexto: ruido blanco pregenerado e impulso de click.
 * Se cachean por contexto (WeakMap), nada global atado a un AudioContext.
 */
const NOISE_SECONDS = 2;
const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
const impulseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
const noisePhase = new WeakMap<BaseAudioContext, number>();

/** Ruido blanco determinístico (xorshift32): el mismo en vivo y en el export. */
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseCache.get(ctx);
  if (buf) return buf;
  buf = ctx.createBuffer(1, Math.round(ctx.sampleRate * NOISE_SECONDS), ctx.sampleRate);
  const data = buf.getChannelData(0);
  let s = 0x9e3779b9;
  for (let i = 0; i < data.length; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    data[i] = (s >>> 0) / 0x80000000 - 1;
  }
  noiseCache.set(ctx, buf);
  return buf;
}

/** Offset de lectura del ruido para la próxima voz (secuencia de razón áurea, determinística). */
export function nextNoiseOffset(ctx: BaseAudioContext): number {
  const phase = ((noisePhase.get(ctx) ?? 0) + 0.6180339887) % 1;
  noisePhase.set(ctx, phase);
  return phase * NOISE_SECONDS;
}

/** Impulso de 3 ms con caída exponencial rápida, para transientes de click. */
export function impulseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buf = impulseCache.get(ctx);
  if (buf) return buf;
  const n = Math.round(ctx.sampleRate * 0.003);
  buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buf.getChannelData(0);
  const tau = ctx.sampleRate * 0.0004;
  for (let i = 0; i < n; i++) data[i] = Math.exp(-i / tau) * (1 - i / n);
  impulseCache.set(ctx, buf);
  return buf;
}
