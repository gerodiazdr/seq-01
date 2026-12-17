/**
 * Reloj del scheduler en un Web Worker: los timers del hilo principal se frenan en
 * pestañas en segundo plano, los de un worker no. Solo avisa; no toca audio.
 * Autocontenido a propósito (sin imports).
 */
type Message = { type: 'start'; interval: number } | { type: 'stop' };

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<Message>) => void) | null;
  postMessage: (msg: 'tick') => void;
};

let timer: ReturnType<typeof setInterval> | undefined;

scope.onmessage = (e) => {
  clearInterval(timer);
  timer = undefined;
  if (e.data.type === 'start')
    timer = setInterval(() => scope.postMessage('tick'), e.data.interval);
};
