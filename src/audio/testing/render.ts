/** Utilidades para renderizar sonidos offline en los tests de navegador. */
import { getDrumModel, resolveDrumParams, type DrumModelId } from '../engines/drums';
import { VoiceBuilder } from '../engines/drums/voice';

export const TEST_SR = 44100;

export type Hit = {
  model: DrumModelId;
  params?: Partial<Record<string, number>>;
  velocity?: number;
  time?: number;
};

/** Renderiza golpes de drums directo al destino (sin limiter) y devuelve el canal izquierdo. */
export async function renderDrums(hits: Hit[], seconds = 2): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, Math.round(TEST_SR * seconds), TEST_SR);
  for (const h of hits) {
    const model = getDrumModel(h.model);
    const v = new VoiceBuilder(ctx, ctx.destination, h.time ?? 0);
    model.play(v, resolveDrumParams(model, h.params), h.velocity ?? 127, 0);
  }
  const buf = await ctx.startRendering();
  return buf.getChannelData(0);
}

export function peak(d: Float32Array, from = 0, to = d.length): number {
  let p = 0;
  for (let i = from; i < to; i++) p = Math.max(p, Math.abs(d[i]!));
  return p;
}

export function rms(d: Float32Array, fromS: number, toS: number): number {
  const a = Math.round(fromS * TEST_SR);
  const b = Math.min(d.length, Math.round(toS * TEST_SR));
  let s = 0;
  for (let i = a; i < b; i++) s += d[i]! ** 2;
  return Math.sqrt(s / Math.max(1, b - a));
}

export function hasNaN(d: Float32Array): boolean {
  for (let i = 0; i < d.length; i++) if (Number.isNaN(d[i]!)) return true;
  return false;
}

export const toDb = (g: number) => 20 * Math.log10(Math.max(g, 1e-12));

/** Frecuencia aproximada por cruces por cero en [fromS, toS). */
export function zcrHz(d: Float32Array, fromS: number, toS: number): number {
  const a = Math.round(fromS * TEST_SR);
  const b = Math.min(d.length, Math.round(toS * TEST_SR));
  let n = 0;
  for (let i = a + 1; i < b; i++) if (d[i - 1]! < 0 !== d[i]! < 0) n++;
  return n / 2 / ((b - a) / TEST_SR);
}
