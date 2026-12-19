import { describe, expect, it } from 'vitest';
import {
  FILTER_RETURN_S,
  LiveCore,
  LiveQueue,
  TAPE_START_S,
  XFADE_S,
  type CoreFx,
} from './liveCore';

type Ev = { frame: number; fx: CoreFx; on?: boolean; len?: number };

/** Pasa `x` (mono, a los dos canales) por el core en bloques de 128 con los eventos dados. */
function run(sr: number, x: Float32Array, events: Ev[]) {
  const core = new LiveCore(sr);
  const queue = new LiveQueue();
  for (const e of events)
    queue.push({ frame: e.frame, fx: e.fx, on: e.on ?? true, len: e.len ?? 0 });
  const outL = new Float32Array(x.length);
  const outR = new Float32Array(x.length);
  const bl = new Float32Array(128);
  const br = new Float32Array(128);
  const inR = new Float32Array(128);
  for (let f = 0; f < x.length; f += 128) {
    const n = Math.min(128, x.length - f);
    const inL = x.subarray(f, f + n);
    inR.set(inL);
    queue.render(core, inL, inR.subarray(0, n), bl, br, n, f);
    outL.set(bl.subarray(0, n), f);
    outR.set(br.subarray(0, n), f);
  }
  return { y: outL, r: outR, core };
}

const sine = (sr: number, hz: number, seconds: number, amp = 0.5) =>
  Float32Array.from(
    { length: Math.round(sr * seconds) },
    (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / sr),
  );

function noise(n: number, seed = 1) {
  let s = seed;
  return Float32Array.from({ length: n }, () => {
    s = (s * 1103515245 + 12345) >>> 0;
    return (s / 2 ** 32) * 2 - 1;
  });
}

const maxStep = (d: Float32Array, a: number, b: number) => {
  let m = 0;
  for (let i = a + 1; i < b; i++) m = Math.max(m, Math.abs(d[i]! - d[i - 1]!));
  return m;
};

const rms = (d: Float32Array, a: number, b: number) => {
  let s = 0;
  for (let i = a; i < b; i++) s += d[i]! ** 2;
  return Math.sqrt(s / (b - a));
};

const SR = 8000;
const XF = Math.round(XFADE_S * SR);

describe('FX en vivo (núcleo)', () => {
  it('sin efectos la salida es la entrada, bit a bit', () => {
    const x = noise(5000);
    const { y, r } = run(SR, x, []);
    expect(y).toEqual(x);
    expect(r).toEqual(x);
  });

  it('stutter: repite el fragmento que empieza en la entrada y al salir vuelve exacto', () => {
    const x = noise(SR * 2);
    const L = 500;
    const { y } = run(SR, x, [
      { frame: 2000, fx: 'stutter16', len: L },
      { frame: 4000, fx: 'stutter16', on: false },
    ]);
    // Primera pasada: la entrada tal cual (la entrada no tiene salto).
    for (let j = 0; j < L - XF; j++) expect(y[2000 + j]).toBe(x[2000 + j]);
    // Segunda y tercera pasada: el mismo fragmento.
    for (const rep of [1, 2])
      for (let j = 0; j < L - XF; j++) expect(y[2000 + rep * L + j]).toBe(x[2000 + j]);
    // Después del crossfade de salida, la entrada otra vez.
    for (let i = 4000 + XF; i < x.length; i++) expect(y[i]).toBe(x[i]);
  });

  it('las vueltas del stutter y la entrada no saltan', () => {
    const x = sine(SR, 110, 2);
    const { y } = run(SR, x, [
      { frame: 1999, fx: 'stutter8', len: 777 },
      { frame: 6000, fx: 'stutter8', on: false },
    ]);
    // Un seno de 110 Hz a 8 kHz cambia ~0,043 por muestra; un salto sería mucho más.
    expect(maxStep(y, 1500, 7000)).toBeLessThan(0.06);
  });

  it('reverse: el último tiempo al revés', () => {
    const x = noise(SR * 2, 7);
    const L = 1000;
    const p0 = 3000;
    const { y } = run(SR, x, [
      { frame: p0, fx: 'reverse', len: L },
      { frame: p0 + 2 * L, fx: 'reverse', on: false },
    ]);
    for (let n = XF; n < L - XF; n++) expect(y[p0 + n]).toBe(x[p0 - 1 - n]);
    for (let i = p0 + 2 * L + XF; i < x.length; i++) expect(y[i]).toBe(x[i]);
  });

  it('tape stop: frena (menos cruces por cero), se apaga y vuelve a la entrada al soltar', () => {
    const x = sine(SR, 400, 3);
    const p0 = SR;
    const { y } = run(SR, x, [
      { frame: p0, fx: 'tape' },
      { frame: p0 + SR, fx: 'tape', on: false },
    ]);
    const crossings = (a: number, b: number) => {
      let c = 0;
      for (let i = a + 1; i < b; i++) if (Math.sign(y[i]!) !== Math.sign(y[i - 1]!)) c++;
      return c;
    };
    const ref = crossings(p0 - 800, p0);
    expect(crossings(p0 + 0.35 * SR, p0 + 0.35 * SR + 800)).toBeLessThan(ref * 0.75);
    expect(rms(y, p0 + 0.7 * SR, p0 + 0.95 * SR)).toBeLessThan(1e-3);
    const back = p0 + SR + Math.ceil(TAPE_START_S * SR) + 1;
    for (let i = back; i < x.length; i++) expect(y[i]).toBe(x[i]);
  });

  it('crusher: escalones de 6 bits a ~8 kHz y al soltar, la entrada', () => {
    const sr = 48000;
    const x = sine(sr, 220, 1, 0.8);
    const { y } = run(sr, x, [
      { frame: 10000, fx: 'crusher' },
      { frame: 30000, fx: 'crusher', on: false },
    ]);
    const xf = Math.round(XFADE_S * sr);
    for (let i = 10000 + xf + 6; i < 30000; i++)
      expect(Math.abs(y[i]! * 32 - Math.round(y[i]! * 32))).toBeLessThan(1e-4);
    let runs = 0;
    for (let i = 20001; i < 21000; i++) if (y[i] !== y[i - 1]) runs++;
    expect(runs).toBeLessThan(1000 / 5);
    for (let i = 30000 + xf; i < x.length; i++) expect(y[i]).toBe(x[i]);
  });

  it('filtro LP: barre en un compás, apaga los agudos y vuelve suave a la entrada', () => {
    const sr = 48000;
    const x = noise(sr * 3, 3).map((v) => v * 0.5);
    const bar = sr; // un "compás" de 1 s
    const { y } = run(sr, x, [
      { frame: sr * 0.5, fx: 'lp', len: bar },
      { frame: sr * 1.6, fx: 'lp', on: false },
    ]);
    const hf = (a: number, b: number) => {
      let s = 0;
      for (let i = a + 1; i < b; i++) s += (y[i]! - y[i - 1]!) ** 2;
      return Math.sqrt(s / (b - a));
    };
    const before = hf(0.1 * sr, 0.45 * sr);
    expect(hf(1.5 * sr, 1.6 * sr)).toBeLessThan(before * 0.1);
    const back = Math.ceil(1.6 * sr + FILTER_RETURN_S * sr + XFADE_S * sr) + 2;
    for (let i = back; i < x.length; i++) expect(y[i]).toBe(x[i]);
    expect(maxStep(y, 0.5 * sr - 10, 0.5 * sr + 300)).toBeLessThan(2.1);
  });

  it('filtro HP: barre hacia arriba y se come los graves', () => {
    const sr = 48000;
    const x = sine(sr, 50, 2);
    const { y } = run(sr, x, [{ frame: 1000, fx: 'hp', len: sr / 2 }]);
    expect(rms(y, sr, 1.5 * sr)).toBeLessThan(rms(x, sr, 1.5 * sr) * 0.1);
  });

  it('de un efecto de tiempo a otro hay crossfade (sin saltos ni NaN)', () => {
    const x = sine(SR, 110, 3);
    const { y } = run(SR, x, [
      { frame: 2000, fx: 'stutter16', len: 400 },
      { frame: 4000, fx: 'reverse', len: 1200 },
      { frame: 6000, fx: 'stutter16', on: false },
      { frame: 9000, fx: 'tape' },
      { frame: 12000, fx: 'reverse', on: false },
      { frame: 15000, fx: 'tape', on: false },
    ]);
    expect(y.every(Number.isFinite)).toBe(true);
    expect(maxStep(y, 1000, 20000)).toBeLessThan(0.12);
    for (let i = 15000 + Math.ceil(TAPE_START_S * SR) + 2; i < x.length; i++)
      expect(y[i]).toBe(x[i]);
  });

  it('el display recibe los picos del fragmento del stutter cuando termina la primera pasada', () => {
    const x = sine(SR, 50, 1);
    const { core } = run(SR, x.subarray(0, 2000 + 300), [
      { frame: 2000, fx: 'stutter32', len: 250 },
    ]);
    expect(core.fragReady).toBe(true);
    expect(Math.max(...core.fragPeaks)).toBeGreaterThan(0.1);
  });
});
