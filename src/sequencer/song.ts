/**
 * Escenas y song como datos: cuánto dura una vuelta de escena y la línea de tiempo
 * de la song (lista de escenas con repeticiones).
 */
import { TICKS_PER_BAR } from '../audio/scheduler/timing';
import type { Project, Scene } from '../state/projectModel';

export const MAX_SCENES = 16;
export const MAX_REPEATS = 64;

/** Una vuelta de escena: el pattern más largo de los que asigna (mínimo un compás). */
export function sceneLengthTicks(p: Project, scene: Scene): number {
  let len = 0;
  scene.patternByGroup.forEach((slot, gi) => {
    if (slot === null) return;
    const pattern = p.groups[gi]?.patterns[slot];
    if (pattern?.events.length) len = Math.max(len, pattern.lengthTicks);
  });
  return Math.max(TICKS_PER_BAR, len);
}

export type SongStep = {
  /** Índice en `project.song`. */
  entry: number;
  scene: number;
  repeats: number;
  /** Largo de una vuelta de la escena. */
  loopTicks: number;
  start: number;
  end: number;
};

/** Línea de tiempo de la song desde el tick 0; saltea las entradas cuya escena ya no existe. */
export function songTimeline(p: Project): SongStep[] {
  const out: SongStep[] = [];
  let t = 0;
  p.song.forEach((e, entry) => {
    const scene = p.scenes.findIndex((s) => s.id === e.sceneId);
    if (scene < 0) return;
    const loopTicks = sceneLengthTicks(p, p.scenes[scene]!);
    const repeats = Math.max(1, Math.min(MAX_REPEATS, Math.round(e.repeats)));
    out.push({ entry, scene, repeats, loopTicks, start: t, end: t + repeats * loopTicks });
    t += repeats * loopTicks;
  });
  return out;
}

export function songLengthTicks(p: Project): number {
  return songTimeline(p).at(-1)?.end ?? 0;
}

/** Entrada válida siguiente a `entry` (vuelve al principio al final), o null si la song está vacía. */
export function nextEntry(p: Project, entry: number): number | null {
  const valid = songTimeline(p).map((s) => s.entry);
  if (!valid.length) return null;
  return valid.find((e) => e > entry) ?? valid[0]!;
}

export function stepForEntry(p: Project, entry: number): SongStep | undefined {
  return songTimeline(p).find((s) => s.entry === entry);
}
