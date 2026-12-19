/**
 * Generador euclídeo (GENERAR, spec §7): reparte `pulses` golpes lo más parejo posible
 * en `steps` pasos (Bjorklund) y los rota `rotate` pasos a la derecha.
 */
export function euclid(pulses: number, steps: number, rotate = 0): boolean[] {
  const n = Math.max(1, Math.round(steps));
  const k = Math.max(0, Math.min(n, Math.round(pulses)));
  let out: boolean[];
  if (k === 0 || k === n) out = Array.from({ length: n }, () => k === n);
  else {
    // Bjorklund: se van pegando los restos a los grupos hasta que queda uno solo.
    let a: boolean[][] = Array.from({ length: k }, () => [true]);
    let b: boolean[][] = Array.from({ length: n - k }, () => [false]);
    while (b.length > 1) {
      const m = Math.min(a.length, b.length);
      const joined = a.slice(0, m).map((x, i) => [...x, ...b[i]!]);
      b = a.length > m ? a.slice(m) : b.slice(m);
      a = joined;
    }
    out = [...a.flat(), ...b.flat()];
  }
  const r = ((Math.round(rotate) % n) + n) % n;
  return r ? [...out.slice(n - r), ...out.slice(0, n - r)] : out;
}

/** PRNG con seed (mulberry32): el humanize sale igual en la preview y al aplicar. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
