/**
 * Matemática de tiempo musical: ticks ↔ segundos de contexto, con cambios de
 * tempo y swing. Todo es puro (sin Web Audio) para poder testearlo.
 */

/** Resolución del secuenciador: ticks por negra. 1/16 = 24, 1/32 = 12, 1/16T = 16. */
export const PPQ = 96;
export const TICKS_PER_16TH = PPQ / 4;
export const TICKS_PER_8TH = PPQ / 2;
export const BEATS_PER_BAR = 4;
export const TICKS_PER_BAR = PPQ * BEATS_PER_BAR;

export const BPM_MIN = 40;
export const BPM_MAX = 240;
export const SWING_MIN = 50;
export const SWING_MAX = 75;

export function clampBpm(bpm: number): number {
  return Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(bpm * 10) / 10));
}

export function clampSwing(swing: number): number {
  return Math.min(SWING_MAX, Math.max(SWING_MIN, Math.round(swing)));
}

export function secondsPerTick(bpm: number): number {
  return 60 / (bpm * PPQ);
}

export type TempoAnchor = { tick: number; time: number; bpm: number };

/**
 * Mapa de tempo por tramos: cada ancla fija "en el tick X el tiempo es T y a
 * partir de ahí el tempo es B". Los tiempos se calculan siempre desde el ancla,
 * nunca acumulando incrementos, así que no hay deriva. Guarda las últimas anclas
 * para poder ubicar en ticks momentos que ya pasaron (playhead, grabación).
 */
export class TempoMap {
  private anchors: TempoAnchor[];
  private readonly maxAnchors: number;

  constructor(bpm = 120, maxAnchors = 32) {
    this.anchors = [{ tick: 0, time: 0, bpm }];
    this.maxAnchors = maxAnchors;
  }

  get current(): TempoAnchor {
    return this.anchors[this.anchors.length - 1]!;
  }

  reset(tick: number, time: number, bpm: number): void {
    this.anchors = [{ tick, time, bpm }];
  }

  /** Cambia el tempo desde `tick` en adelante. `tick` no puede ser anterior a la última ancla. */
  setBpmAt(tick: number, bpm: number): void {
    const time = this.timeAt(tick);
    while (this.anchors.length > 0 && this.current.tick >= tick) this.anchors.pop();
    this.anchors.push({ tick, time, bpm });
    if (this.anchors.length > this.maxAnchors) this.anchors.shift();
  }

  timeAt(tick: number): number {
    const a = this.find((x) => x.tick <= tick);
    return a.time + (tick - a.tick) * secondsPerTick(a.bpm);
  }

  tickAt(time: number): number {
    const a = this.find((x) => x.time <= time);
    return a.tick + (time - a.time) / secondsPerTick(a.bpm);
  }

  private find(pred: (a: TempoAnchor) => boolean): TempoAnchor {
    for (let i = this.anchors.length - 1; i >= 0; i--) {
      if (pred(this.anchors[i]!)) return this.anchors[i]!;
    }
    return this.anchors[0]!;
  }
}

/**
 * Swing como deformación del tiempo (D-017): dentro de cada corchea, el tick 24
 * (la semicorchea del medio) se mueve a `48 × swing %` y el resto se interpola
 * linealmente. Con 50 % no cambia nada; con 66,7 % la semicorchea cae en tresillo.
 * Solo retrasa: nunca adelanta un evento.
 */
export function swingTick(tick: number, swing: number): number {
  const mid = TICKS_PER_8TH * (clampSwing(swing) / 100);
  if (mid === TICKS_PER_16TH) return tick;
  const base = Math.floor(tick / TICKS_PER_8TH) * TICKS_PER_8TH;
  const p = tick - base;
  const w =
    p <= TICKS_PER_16TH
      ? p * (mid / TICKS_PER_16TH)
      : mid + (p - TICKS_PER_16TH) * ((TICKS_PER_8TH - mid) / TICKS_PER_16TH);
  return base + w;
}

/** Inversa de `swingTick`: de una posición sonora vuelve al tick de la grilla. */
export function unswingTick(tick: number, swing: number): number {
  const mid = TICKS_PER_8TH * (clampSwing(swing) / 100);
  if (mid === TICKS_PER_16TH) return tick;
  const base = Math.floor(tick / TICKS_PER_8TH) * TICKS_PER_8TH;
  const q = tick - base;
  const p =
    q <= mid
      ? q * (TICKS_PER_16TH / mid)
      : TICKS_PER_16TH + (q - mid) * (TICKS_PER_16TH / (TICKS_PER_8TH - mid));
  return base + p;
}
