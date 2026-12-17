export const CLOCK_INTERVAL_MS = 25;

export type Clock = {
  start: () => void;
  stop: () => void;
  dispose: () => void;
};

/**
 * Reloj de ~25 ms para `Transport.pump()`. Corre en un worker; si el navegador no
 * puede crearlo, cae a `setInterval` en el hilo principal (se frena en segundo plano).
 */
export function createClock(onTick: () => void, interval = CLOCK_INTERVAL_MS): Clock {
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL('./clock.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = () => onTick();
  } catch {
    worker = null;
  }
  let fallback: ReturnType<typeof setInterval> | undefined;

  const stop = () => {
    worker?.postMessage({ type: 'stop' });
    clearInterval(fallback);
    fallback = undefined;
  };

  return {
    start() {
      stop();
      if (worker) worker.postMessage({ type: 'start', interval });
      else fallback = setInterval(onTick, interval);
    },
    stop,
    dispose() {
      stop();
      worker?.terminate();
      worker = null;
    },
  };
}
