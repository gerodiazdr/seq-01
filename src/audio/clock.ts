/**
 * Tiempo "audible": el momento del contexto que está saliendo por los parlantes.
 * La UI lo usa para sincronizar lo visual con lo que se escucha.
 */
export type ClockSnapshot = {
  currentTime: number;
  baseLatency?: number;
  outputLatency?: number;
  outputTimestamp?: { contextTime?: number; performanceTime?: number };
  /** `performance.now()` del momento de la lectura. */
  perfNow: number;
};

/**
 * El limiter del master (DynamicsCompressorNode) mira 6 ms adelante: retrasa toda la
 * salida esos 6 ms en Chrome, Firefox y Safari, que comparten la implementación (D-149).
 */
export const LIMITER_LOOKAHEAD = 0.006;

/**
 * Usa `getOutputTimestamp()` cuando es confiable; si no, descuenta la latencia de
 * salida (`baseLatency + outputLatency`) a `currentTime` (D-028). En los dos casos
 * descuenta también el lookahead del limiter.
 */
export function audibleTime(s: ClockSnapshot): number {
  const ts = s.outputTimestamp;
  if (ts?.contextTime && ts.performanceTime) {
    const t = ts.contextTime + (s.perfNow - ts.performanceTime) / 1000;
    if (t <= s.currentTime + 0.01 && t > s.currentTime - 1) return t - LIMITER_LOOKAHEAD;
  }
  return s.currentTime - (s.outputLatency ?? 0) - (s.baseLatency ?? 0) - LIMITER_LOOKAHEAD;
}

export function readClock(ctx: AudioContext, perfNow = performance.now()): ClockSnapshot {
  return {
    currentTime: ctx.currentTime,
    baseLatency: ctx.baseLatency,
    outputLatency: ctx.outputLatency,
    outputTimestamp: ctx.getOutputTimestamp?.(),
    perfNow,
  };
}

/** Latencia total de salida en segundos: la que informa el navegador más el limiter. */
export function outputLatencyOf(ctx: AudioContext): number {
  return (ctx.baseLatency ?? 0) + (ctx.outputLatency ?? 0) + LIMITER_LOOKAHEAD;
}
