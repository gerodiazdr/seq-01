/**
 * GENERAR (spec §7): arma la fila de un sonido con un ritmo euclídeo y humanize.
 * Es una sesión de preview: nada se guarda hasta aplicar (Mod ↵), en una sola entrada
 * de undo. El humanize usa una seed fija por sesión, así la preview es lo que se aplica.
 */
import { CONDITIONS, type Condition, type NoteEvent } from '../state/projectModel';
import { euclid, seeded } from './euclid';

export type GenerateParams = {
  pulses: number;
  steps: number;
  rotate: number;
  velocity: number;
  /** Variación de velocity, 0–100 %. */
  humVel: number;
  /** Corrimiento de tiempo, 0–100 % de medio paso. */
  humTime: number;
  probability: number;
  /** Índice en CONDITIONS. */
  cond: number;
  seed: number;
};

const STEP = 24;

export function defaultGenerate(steps: number, velocity: number): GenerateParams {
  return {
    pulses: Math.max(1, Math.round(steps / 4)),
    steps,
    rotate: 0,
    velocity,
    humVel: 0,
    humTime: 0,
    probability: 100,
    cond: 0,
    seed: (Math.random() * 2 ** 32) >>> 0,
  };
}

/** Eventos de la fila generada (sin id), dentro de los primeros `steps` pasos de 1/16. */
export function generateEvents(
  g: GenerateParams,
  sound: number,
  note: number,
): Omit<NoteEvent, 'id'>[] {
  const rnd = seeded(g.seed);
  const cond: Condition = CONDITIONS[Math.round(g.cond)] ?? 'always';
  const out: Omit<NoteEvent, 'id'>[] = [];
  euclid(g.pulses, g.steps, g.rotate).forEach((on, i) => {
    // Se consumen siempre dos números por paso: mover un parámetro no cambia el resto.
    const a = rnd() * 2 - 1;
    const b = rnd() * 2 - 1;
    if (!on) return;
    const shift = Math.round(a * (g.humTime / 100) * (STEP / 2));
    const velocity = Math.round(g.velocity * (1 + b * (g.humVel / 100)));
    out.push({
      sound,
      tick: Math.max(0, i * STEP + shift),
      lengthTicks: STEP,
      note,
      velocity: Math.max(1, Math.min(127, velocity)),
      probability: Math.round(g.probability),
      ratchet: 1,
      cond,
    });
  });
  return out;
}
