/**
 * Registro imperativo del playhead: la cola visual llama a `setPlayhead` cuando el
 * audio alcanza cada semicorchea, sin pasar por el estado de React (punto de falla 3).
 */
/** `phases`: posición de cada fila dentro de su vuelta (filas con largo propio). */
type PlayheadFn = (tick: number | null, phases: readonly number[] | null) => void;

const listeners = new Set<PlayheadFn>();
let current: number | null = null;
let currentPhases: readonly number[] | null = null;

/** Posición (ticks) dentro del pattern del grupo visible, o `null` con el transporte detenido. */
export function setPlayhead(tick: number | null, phases: readonly number[] | null = null): void {
  if (tick === current && phases === currentPhases) return;
  current = tick;
  currentPhases = tick === null ? null : phases;
  for (const fn of listeners) fn(tick, currentPhases);
}

export function onPlayhead(fn: PlayheadFn): () => void {
  listeners.add(fn);
  fn(current, currentPhases);
  return () => {
    listeners.delete(fn);
  };
}
