import { describe, expect, it } from 'vitest';
import { adEnv, CHOKE_FADE, VoiceBuilder } from './voice';

const SR = 44100;

function rms(d: Float32Array, from: number, to: number): number {
  let s = 0;
  const a = Math.round(from * SR);
  const b = Math.round(to * SR);
  for (let i = a; i < b; i++) s += d[i]! ** 2;
  return Math.sqrt(s / Math.max(1, b - a));
}

/** Seno de 1 s con caída larga, opcionalmente cortado en `chokeAt`. */
async function render(chokeAt?: number) {
  const off = new OfflineAudioContext(1, SR, SR);
  const v = new VoiceBuilder(off, off.destination, 0.05);
  const o = v.osc('sine', 220);
  const env = v.gain(0);
  adEnv(env.gain, v.time, 0.5, 0.002, 0.8);
  o.connect(env).connect(v.out);
  v.run(o, v.time, v.time + 0.81);
  let done = false;
  v.onDone = () => (done = true);
  if (chokeAt !== undefined) v.choke(chokeAt);
  const buf = await off.startRendering();
  await new Promise((r) => setTimeout(r, 0));
  return { data: buf.getChannelData(0), done };
}

describe('VoiceBuilder', () => {
  it('la envolvente arranca y termina en 0 (sin escalones)', async () => {
    const { data } = await render();
    expect(Math.abs(data[Math.round(0.05 * SR)]!)).toBeLessThan(1e-3);
    expect(rms(data, 0.1, 0.2)).toBeGreaterThan(0.05);
    expect(rms(data, 0.9, 1)).toBe(0);
  });

  it('choke: silencio después del fade, sin cortar en seco', async () => {
    const { data } = await render(0.3);
    expect(rms(data, 0.25, 0.3)).toBeGreaterThan(0.05);
    expect(rms(data, 0.3 + CHOKE_FADE + 0.002, 0.5)).toBe(0);
    // Durante el fade el nivel baja de a poco: ningún salto mayor que el de un seno a 220 Hz.
    let maxStep = 0;
    for (let i = Math.round(0.299 * SR); i < Math.round(0.306 * SR); i++)
      maxStep = Math.max(maxStep, Math.abs(data[i]! - data[i - 1]!));
    expect(maxStep).toBeLessThan(0.5 * 2 * Math.PI * (220 / SR) * 1.2);
  });

  it('un choke antes del arranque deja la voz muda', async () => {
    const { data } = await render(0);
    expect(rms(data, 0, 1)).toBe(0);
  });
});
