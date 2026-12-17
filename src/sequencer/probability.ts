/**
 * Probabilidad reproducible (D-019): el mismo evento, en la misma vuelta del mismo
 * pattern, da siempre el mismo resultado (en vivo y en el export).
 */

/** FNV-1a de 32 bits. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: PRNG chico y de buena calidad para esto. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function passesProbability(
  patternId: string,
  loop: number,
  eventId: string,
  probability: number,
): boolean {
  if (probability >= 100) return true;
  if (probability <= 0) return false;
  return mulberry32(hash32(`${patternId}:${loop}:${eventId}`))() * 100 < probability;
}
