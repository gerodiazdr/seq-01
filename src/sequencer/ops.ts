/**
 * Operaciones puras sobre patterns. Los eventos son la verdad (spec §3): la vista de
 * pasos es una proyección de los eventos sobre una grilla que no se guarda.
 */
import type { NoteEvent, Pattern } from '../state/projectModel';
import { createEvent } from '../state/projectModel';

export type GridRes = '1/8' | '1/16' | '1/32' | '1/16T';
export const GRID_RESOLUTIONS: readonly GridRes[] = ['1/8', '1/16', '1/32', '1/16T'];
export const GRID_TICKS: Record<GridRes, number> = {
  '1/8': 48,
  '1/16': 24,
  '1/32': 12,
  '1/16T': 16,
};
/** La grilla se ve y se toca de a 16 celdas (una "página"; un compás en 1/16). */
export const CELLS_PER_PAGE = 16;

export const cellCount = (p: Pattern, step: number): number => Math.ceil(p.lengthTicks / step);
export const pageCount = (p: Pattern, step: number): number =>
  Math.max(1, Math.ceil(cellCount(p, step) / CELLS_PER_PAGE));

/** Celda de la grilla a la que pertenece un tick (el nudge de ±50 % no la cambia). */
export function cellOf(tick: number, step: number, cells: number): number {
  return Math.floor((tick + step / 2) / step) % cells;
}

export function eventsAt(p: Pattern, sound: number, cell: number, step: number): NoteEvent[] {
  const cells = cellCount(p, step);
  return p.events.filter((e) => e.sound === sound && cellOf(e.tick, step, cells) === cell);
}

/** Lleva un tick a [0, largo). */
export const wrapTick = (tick: number, length: number): number =>
  ((tick % length) + length) % length;

export type StepDefaults = { velocity: number; note: number };

/** Prende o apaga un paso. Devuelve si quedó prendido. */
export function toggleStep(
  p: Pattern,
  sound: number,
  cell: number,
  step: number,
  d: StepDefaults,
): boolean {
  const existing = eventsAt(p, sound, cell, step);
  if (existing.length) {
    const ids = new Set(existing.map((e) => e.id));
    p.events = p.events.filter((e) => !ids.has(e.id));
    return false;
  }
  p.events.push(
    createEvent({
      sound,
      tick: cell * step,
      lengthTicks: step,
      velocity: d.velocity,
      note: d.note,
    }),
  );
  return true;
}

export function removeSoundEvents(p: Pattern, sound: number): number {
  const before = p.events.length;
  p.events = p.events.filter((e) => e.sound !== sound);
  return before - p.events.length;
}

/** Cuantiza un tick de entrada (grabación): `q` en ticks o null para dejarlo libre. */
export function quantizeTick(tick: number, q: number | null, length: number): number {
  return wrapTick(q ? Math.round(tick / q) * q : Math.round(tick), length);
}

/** Nudge de un evento en % del paso (−50 a +49). */
export function nudgeOf(e: NoteEvent, step: number, cells: number): number {
  const cell = cellOf(e.tick, step, cells);
  let offset = e.tick - cell * step;
  const length = cells * step;
  if (offset > length / 2) offset -= length;
  return Math.round((offset / step) * 100);
}

/** Mueve un evento dentro de su celda: `percent` −50 a +49 del paso. */
export function setNudge(e: NoteEvent, percent: number, step: number, cells: number): void {
  const cell = cellOf(e.tick, step, cells);
  // En ticks enteros, sin llegar a la mitad del paso (si no, el evento cambiaría de celda).
  const offset = Math.max(
    -step / 2,
    Math.min(Math.ceil(step / 2) - 1, Math.round((percent / 100) * step)),
  );
  e.tick = wrapTick(cell * step + offset, cells * step);
}

/** Cambia el largo del pattern; los eventos que quedan afuera se descartan. */
export function setPatternLength(p: Pattern, ticks: number): void {
  p.lengthTicks = ticks;
  p.events = p.events.filter((e) => e.tick < ticks);
}
