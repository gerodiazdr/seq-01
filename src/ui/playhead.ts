/**
 * Registro imperativo del playhead: la cola visual llama a `setPlayhead` cuando el
 * audio alcanza cada semicorchea, sin pasar por el estado de React (punto de falla 3).
 */
type PlayheadFn = (tick: number | null) => void;

const listeners = new Set<PlayheadFn>();
let current: number | null = null;

/** Posición (ticks) dentro del pattern del grupo visible, o `null` con el transporte detenido. */
export function setPlayhead(tick: number | null): void {
  if (tick === current) return;
  current = tick;
  for (const fn of listeners) fn(tick);
}

export function onPlayhead(fn: PlayheadFn): () => void {
  listeners.add(fn);
  fn(current);
  return () => {
    listeners.delete(fn);
  };
}
