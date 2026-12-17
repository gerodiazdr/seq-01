import { describe, expect, it } from 'vitest';
import { subtractValues } from '../subtract/params';
import { oscSample, SubtractSynth } from './subcore';

const SR = 48000;
const zcr = (d: Float32Array, a: number, b: number) => {
  let n = 0;
  for (let i = Math.round(a * SR) + 1; i < Math.round(b * SR); i++)
    if (d[i - 1]! < 0 !== d[i]! < 0) n++;
  return n / 2 / (b - a);
};
/** Brillo: energía de la derivada relativa a la de la señal (más agudos → más alto). */
const brightness = (d: Float32Array, a: number, b: number) => {
  let e = 0;
  let de = 0;
  for (let i = Math.round(a * SR) + 1; i < Math.round(b * SR); i++) {
    e += d[i]! ** 2;
    de += (d[i]! - d[i - 1]!) ** 2;
  }
  return Math.sqrt(de / e);
};
const rms = (d: Float32Array, a: number, b: number) => {
  let s = 0;
  for (let i = Math.round(a * SR); i < Math.round(b * SR); i++) s += d[i]! ** 2;
  return Math.sqrt(s / ((b - a) * SR));
};

function render(s: SubtractSynth, seconds: number, events: [number, () => void][] = []) {
  const out = new Float32Array(Math.round(seconds * SR));
  let pos = 0;
  for (const [t, fn] of [...events].sort((a, b) => a[0] - b[0])) {
    const f = Math.round(t * SR);
    s.render(out, pos, f);
    fn();
    pos = f;
  }
  s.render(out, pos, out.length);
  return out;
}

describe('osciladores polyBLEP', () => {
  it('saw y square en ±1 y sin escalones grandes en la discontinuidad', () => {
    const dt = 440 / SR;
    let maxStep = 0;
    let prev = oscSample(0, 0, dt, 0.5);
    for (let ph = dt; ph < 3; ph += dt) {
      const v = oscSample(0, ph % 1, dt, 0.5);
      maxStep = Math.max(maxStep, Math.abs(v - prev));
      prev = v;
    }
    // Un saw sin corrección salta 2 en el reset; con polyBLEP el salto se reparte.
    expect(maxStep).toBeLessThan(1.5);
    expect(Math.abs(oscSample(1, 0.25, dt, 0.5))).toBeCloseTo(1, 6);
  });
});

describe('SUBTRACT', () => {
  it('suena en la altura de la nota (filtro abierto, seno)', () => {
    const s = new SubtractSynth(SR);
    s.setParams(subtractValues({ wave1: 3, cutoff: 20000, envAmt: 0 }));
    s.noteOn(57, 100, 1);
    expect(zcr(render(s, 0.5), 0.1, 0.45)).toBeCloseTo(220, -1);
  });

  it('el accent (velocity ≥ 110) abre más el filtro', () => {
    const bright = (vel: number) => {
      const s = new SubtractSynth(SR);
      s.setParams(subtractValues({ cutoff: 300, envAmt: 60, accent: 100, fDecay: 400 }));
      s.noteOn(45, vel, 1);
      return brightness(render(s, 0.2), 0.01, 0.1);
    };
    expect(bright(120)).toBeGreaterThan(bright(100) * 1.3);
  });

  it('slide en mono: la nota ligada glidea, la suelta salta', () => {
    const s = new SubtractSynth(SR);
    s.setParams(subtractValues({ wave1: 3, cutoff: 20000, envAmt: 0, voices: 1, glide: 120 }));
    s.noteOn(57, 100, 1); // ligada con la siguiente
    const d = render(s, 1, [
      [0.3, () => s.noteOn(69, 100, 2)],
      [0.31, () => s.noteOff(1)],
    ]);
    // Justo después del cambio todavía está subiendo (entre 220 y 440 Hz).
    const mid = zcr(d, 0.3, 0.36);
    expect(mid).toBeGreaterThan(240);
    expect(mid).toBeLessThan(430);
    expect(zcr(d, 0.8, 0.98)).toBeCloseTo(440, -1);
    expect(s.activeVoices).toBe(1);
  });

  it('termina después del release y nunca da NaN con drive y reso al máximo', () => {
    const s = new SubtractSynth(SR);
    s.setParams(subtractValues({ drive: 100, reso: 100, noise: 100, sub: 100, aRelease: 100 }));
    for (let i = 0; i < 6; i++) s.noteOn(40 + i * 5, 127, i);
    const d = render(s, 1.2, [[0.4, () => s.allNotesOff()]]);
    expect(d.every((v) => Number.isFinite(v))).toBe(true);
    expect(rms(d, 0.1, 0.3)).toBeGreaterThan(0.01);
    expect(rms(d, 1, 1.2)).toBe(0);
  });
});
