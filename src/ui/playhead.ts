/**
 * Registro imperativo del playhead: la cola visual llama a `setPlayhead` cuando el
 * audio alcanza cada semicorchea, sin pasar por el estado de React (punto de falla 3).
 */
type PlayheadFn = (step: number | null) => void;

const listeners = new Set<PlayheadFn>();
let current: number | null = null;

/** Paso actual del compás (0–15) o `null` con el transporte detenido. */
export function setPlayhead(step: number | null): void {
  if (step === current) return;
  current = step;
  for (const fn of listeners) fn(step);
}

export function onPlayhead(fn: PlayheadFn): () => void {
  listeners.add(fn);
  fn(current);
  return () => {
    listeners.delete(fn);
  };
}
