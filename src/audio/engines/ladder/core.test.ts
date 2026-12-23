import { describe, expect, it } from 'vitest';
import { validateSpec } from '../../params';
import { LadderSynth } from './core';
import { LoopEnvelope } from './dsp';
import { LADDER_PARAMS, ladderValues } from './params';

const SR = 48000;

function synth(params: Record<string, number>) {
  const s = new LadderSynth(SR);
  s.setParams(ladderValues({ drift: 0, ...params }));
  return s;
}

function render(s: LadderSynth, seconds: number): Float32Array {
  const out = new Float32Array(Math.round(SR * seconds));
  for (let i = 0; i < out.length; i += 128) s.render(out, i, Math.min(out.length, i + 128));
  return out;
}

/** FFT radix-2 in place (re, im). */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len)
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k);
        const wi = Math.sin(ang * k);
        const ar = re[i + k + len / 2]! * wr - im[i + k + len / 2]! * wi;
        const ai = re[i + k + len / 2]! * wi + im[i + k + len / 2]! * wr;
        re[i + k + len / 2] = re[i + k]! - ar;
        im[i + k + len / 2] = im[i + k]! - ai;
        re[i + k]! += ar;
        im[i + k]! += ai;
      }
  }
}

/**
 * Energía fuera de los armónicos de `f0` sobre la total (aliasing). Ventana Blackman-Harris
 * (lóbulos a −92 dB): con una Hann, la fuga del fundamental tapa la medición.
 */
function inharmonicRatio(x: Float32Array, from: number, f0: number): number {
  const n = 16384;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n;
    const w =
      0.35875 - 0.48829 * Math.cos(a) + 0.14128 * Math.cos(2 * a) - 0.01168 * Math.cos(3 * a);
    re[i] = x[from + i]! * w;
  }
  fft(re, im);
  let total = 0;
  let harm = 0;
  for (let b = 1; b < n / 2; b++) {
    const pw = re[b]! ** 2 + im[b]! ** 2;
    total += pw;
    const f = (b * SR) / n;
    const k = Math.round(f / f0);
    if (k >= 1 && Math.abs(f - k * f0) <= (6 * SR) / n) harm += pw;
  }
  return (total - harm) / total;
}

/** Frecuencia por cruces por cero (con interpolación) en `[from, to)`. */
function zeroCrossFreq(x: Float32Array, from: number, to: number): number {
  let first = -1;
  let last = -1;
  let count = 0;
  for (let i = from + 1; i < to; i++) {
    if (x[i - 1]! < 0 && x[i]! >= 0) {
      const t = i - 1 + -x[i - 1]! / (x[i]! - x[i - 1]!);
      if (first < 0) first = t;
      last = t;
      count++;
    }
  }
  return ((count - 1) * SR) / (last - first);
}

const cents = (f: number, ref: number) => 1200 * Math.log2(f / ref);
const BASS = {
  wave1: 2,
  wave2: 3,
  oct2: -1,
  osc1Level: 100,
  osc2Level: 80,
  subLevel: 60,
  cutoff: 400,
  reso: 40,
  envAmt: 40,
  fDecay: 300,
  aSustain: 100,
};

describe('LADDER', () => {
  it('el schema es válido y entra en páginas de 8', () => {
    for (const spec of LADDER_PARAMS) expect(validateSpec(spec)).toEqual([]);
    const pages = new Map<string, number>();
    for (const s of LADDER_PARAMS) pages.set(s.page, (pages.get(s.page) ?? 0) + 1);
    for (const n of pages.values()) expect(n).toBeLessThanOrEqual(8);
    expect([...pages.keys()]).toEqual([
      'OSC',
      'MIX',
      'FILTER',
      'F-EG',
      'A-EG',
      'VOZ',
      'LFO',
      'MOD',
    ]);
  });

  it('con drive y feedback al máximo: sin NaN, sin DC y sin pasarse de 0 dBFS', () => {
    const s = synth({ ...BASS, drive: 100, feedback: 100, reso: 100 });
    s.noteOn(36, 127, 1);
    const x = render(s, 2);
    expect(x.every(Number.isFinite)).toBe(true);
    let mean = 0;
    let peak = 0;
    for (let i = SR; i < x.length; i++) {
      mean += x[i]!;
      peak = Math.max(peak, Math.abs(x[i]!));
    }
    mean /= x.length - SR;
    expect(Math.abs(mean)).toBeLessThan(1e-3);
    expect(peak).toBeLessThan(1);
    expect(peak).toBeGreaterThan(0.05);
  });

  it('el aliasing queda inaudible: el bass gordo con drive y feedback al máximo, el triángulo y el serrucho', () => {
    const cases: [Record<string, number>, number, number, number][] = [
      // El bass gordo suena una octava abajo (osc 2 y sub en −1): ese es su fundamental.
      [{ ...BASS, drive: 100, feedback: 100 }, 36, 0.5, 1e-5],
      [{ ...BASS, drive: 100, feedback: 100 }, 48, 0.5, 1e-5],
      [{ wave1: 1, cutoff: 20000, reso: 0 }, 96, 1, 1e-8],
      [{ wave1: 2, cutoff: 20000, reso: 0 }, 72, 1, 3e-5],
    ];
    for (const [params, note, octave, limit] of cases) {
      const s = synth({ osc1Level: 100, aSustain: 100, keyTrack: 0, ...params });
      s.noteOn(note, 127, 1);
      const x = render(s, 0.6);
      const f0 = 440 * 2 ** ((note - 69) / 12) * octave;
      expect(inharmonicRatio(x, SR * 0.2, f0)).toBeLessThan(limit);
    }
  });

  it('con la resonancia al máximo autooscila afinada con key track al 100 %', () => {
    for (const note of [48, 60, 72]) {
      const s = synth({
        osc1Level: 0,
        reso: 100,
        keyTrack: 100,
        cutoff: 440 * 2 ** ((60 - 69) / 12),
        aSustain: 100,
      });
      s.noteOn(note, 100, 1);
      const x = render(s, 2.5);
      const f = zeroCrossFreq(x, SR * 1.8, SR * 2.5);
      expect(Math.abs(cents(f, 440 * 2 ** ((note - 69) / 12)))).toBeLessThan(15);
    }
  });

  it('duo: la más grave en el osc 1, una tercera roba la más vieja y soltar no retrigerea', () => {
    const s = synth({ voices: 1, fAttack: 1, fDecay: 50, fSustain: 0, envAmt: 50 });
    s.noteOn(67, 100, 1);
    expect(s.oscNotes).toEqual([67, 67]);
    render(s, 0.3);
    s.noteOn(60, 100, 2);
    expect(s.oscNotes).toEqual([60, 67]);
    render(s, 0.02);
    // La segunda nota no vuelve a disparar la F-EG (sigue en 0, el sustain).
    expect(s.levels()[0]).toBeLessThan(1e-3);
    s.noteOn(72, 100, 3);
    expect(s.oscNotes).toEqual([60, 72]);
    s.noteOff(3);
    expect(s.oscNotes).toEqual([60, 67]);
    s.noteOff(2);
    // La que queda no salta de oscilador.
    expect(s.oscNotes).toEqual([67, 67]);
    render(s, 0.02);
    expect(s.levels()[0]).toBeLessThan(1e-3);
    expect(s.activeVoices).toBe(1);
  });

  it('mono: las notas ligadas glidean sin retrigger y la prioridad elige la nota', () => {
    const s = synth({ glide: 100, fAttack: 1, fDecay: 50, fSustain: 0, priority: 1 });
    s.noteOn(60, 100, 1);
    render(s, 0.3);
    s.noteOn(72, 100, 2);
    // Prioridad grave: sigue mandando la 60.
    expect(s.oscNotes).toEqual([60, 60]);
    s.noteOn(55, 100, 3);
    expect(s.oscNotes).toEqual([55, 55]);
    render(s, 0.02);
    expect(s.levels()[0]).toBeLessThan(1e-3);
    s.noteOff(3);
    expect(s.oscNotes).toEqual([60, 60]);
  });

  it('una envolvente en loop con attack y decay en 0 corre estable 5 minutos', () => {
    const env = new LoopEnvelope();
    env.set(0, 0, 0, 0, 0.1, true, SR);
    env.gate();
    let cycles = 0;
    let rising = false;
    let ok = true;
    for (let i = 0; i < SR * 300; i++) {
      const prev = env.value;
      const v = env.next();
      if (!(v >= 0 && v <= 1)) ok = false;
      if (v > prev && !rising) {
        cycles++;
        rising = true;
      } else if (v < prev) rising = false;
    }
    expect(ok).toBe(true);
    // Cada vuelta dura al menos 2 ms (1 ms por etapa): nunca un ciclo de duración cero.
    expect(cycles).toBeGreaterThan(1000);
    expect(cycles).toBeLessThanOrEqual((SR * 300) / 90);
  });
});
