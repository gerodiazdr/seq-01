/**
 * Cola de eventos visuales: el scheduler los empuja con el tiempo de contexto en
 * que van a sonar y un loop de rAF los consume cuando el audio los alcanza.
 */
export type VisualEvent = {
  time: number;
  /**
   * `step`: semicorchea (ref = posición en ticks dentro del pattern, group = grupo) ·
   * `pad`: golpe programado (ref = pad, group, value = velocity) ·
   * `count`: tiempo del count-in (ref = 1–4) · `recStart`: empieza a grabar ·
   * `song`: empieza una vuelta de escena en modo song (ref = entrada, group = escena,
   * value = vuelta) · `stop`: transporte detenido.
   */
  kind: 'step' | 'pad' | 'count' | 'recStart' | 'song' | 'stop';
  ref: number;
  group?: number;
  value?: number;
  /** En `step`: posición (ticks) de cada fila dentro de su vuelta (polimetría). */
  phases?: number[];
};

export const VISUAL_QUEUE_MAX = 2048;

export class VisualQueue {
  private events: VisualEvent[] = [];
  private readonly max: number;

  constructor(max = VISUAL_QUEUE_MAX) {
    this.max = max;
  }

  get size(): number {
    return this.events.length;
  }

  /** Inserta ordenado por tiempo (estable para tiempos iguales). */
  push(e: VisualEvent): void {
    const ev = this.events;
    let lo = 0;
    let hi = ev.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ev[mid]!.time <= e.time) lo = mid + 1;
      else hi = mid;
    }
    ev.splice(lo, 0, e);
    // Con la pestaña oculta no corre el rAF: se descartan los más viejos.
    if (ev.length > this.max) ev.splice(0, ev.length - this.max);
  }

  clear(): void {
    this.events.length = 0;
  }

  /** Mueve a `out` los eventos con `time <= now`, en orden. Devuelve cuántos movió. */
  drainInto(now: number, out: VisualEvent[]): number {
    const ev = this.events;
    let i = 0;
    while (i < ev.length && ev[i]!.time <= now) out.push(ev[i++]!);
    if (i > 0) ev.splice(0, i);
    return i;
  }
}
