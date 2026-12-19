/**
 * Ganancia de normalización por modelo: con sus defaults y velocity 127, cada
 * modelo pica cerca de −6 dBFS (medido con render offline, ver drums.browser.test.ts).
 * El balance dentro de cada kit se hace con el nivel de cada sonido.
 */
export const NORM: Readonly<Record<string, number>> = {
  kickBoom: 0.5047,
  kickPunch: 0.4831,
  snareBoom: 0.4613,
  snarePunch: 0.2789,
  clap: 1.6255,
  hatClosed: 4.5973,
  // Mismo hat con decay largo: suma más energía y necesita 3,25 dB menos.
  hatOpen: 3.163,
  cymbal: 0.9583,
  tambourine: 0.6879,
  tom: 0.5087,
  conga: 0.5224,
  rim: 0.6266,
  cowbell: 0.5808,
  clave: 0.5188,
  shaker: 0.4732,
  zap: 0.5047,
  riser: 0.9152,
  downlifter: 0.9931,
  impact: 0.5242,
  subDrop: 0.5035,
  blip: 0.6637,
  bitPerc: 0.4164,
  noiseBurst: 1.1668,
  reverseCrash: 0.6831,
};

export function norm(id: string): number {
  return NORM[id] ?? 1;
}
