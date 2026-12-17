/**
 * Registro imperativo de flashes de pad (D-012). Los pads visibles se registran
 * por índice; desde la Fase 1 la cola visual del scheduler llama a `flashPad`
 * cuando el audio alcanza el evento, sin pasar por React.
 */
type FlashFn = (velocity: number) => void;

const pads = new Map<number, FlashFn>();

export function registerPadFlash(index: number, fn: FlashFn): () => void {
  pads.set(index, fn);
  return () => {
    if (pads.get(index) === fn) pads.delete(index);
  };
}

export function flashPad(index: number, velocity = 100): void {
  pads.get(index)?.(velocity);
}

export const FLASH_ATTACK_MS = 60;
export const FLASH_DECAY_MS = 200;

/** Opacidad pico según la velocity (1–127). */
export function flashPeak(velocity: number): number {
  return 0.35 + 0.65 * Math.min(1, Math.max(0, velocity / 127));
}
