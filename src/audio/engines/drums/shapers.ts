/** Curvas de WaveShaper (puras, cacheadas por valor redondeado). */

const CURVE_SIZE = 2048;
const driveCache = new Map<number, Float32Array<ArrayBuffer>>();
const crushCache = new Map<number, Float32Array<ArrayBuffer>>();

/** Saturación suave tanh; `amount` 0–1. Normalizada para que ±1 siga dando ±1. */
export function driveCurve(amount: number): Float32Array<ArrayBuffer> {
  const key = Math.round(Math.min(1, Math.max(0, amount)) * 100);
  const cached = driveCache.get(key);
  if (cached) return cached;
  const k = 1 + (key / 100) * 9;
  const norm = Math.tanh(k);
  const curve = new Float32Array(CURVE_SIZE);
  for (let i = 0; i < CURVE_SIZE; i++) {
    const x = (i / (CURVE_SIZE - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / norm;
  }
  driveCache.set(key, curve);
  return curve;
}

/** Escalera de cuantización: simula la reducción de bits (el crusher real es un worklet, Fase 6). */
export function crushCurve(bits: number): Float32Array<ArrayBuffer> {
  const b = Math.round(Math.min(12, Math.max(1, bits)));
  const cached = crushCache.get(b);
  if (cached) return cached;
  const half = 2 ** (b - 1);
  const curve = new Float32Array(CURVE_SIZE * 2);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.round(x * half) / half;
  }
  crushCache.set(b, curve);
  return curve;
}
