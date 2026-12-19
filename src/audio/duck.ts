/**
 * Ducking por disparos (spec §6.3): cuando suena el sonido fuente, se programa en el
 * GainNode `duck` del destino una bajada a `amount` (~3 ms) y la vuelta a 1 en `release`.
 * No hace falta detector de envolvente: el scheduler ya sabe cuándo suena el kick, y el
 * mismo código corre en el contexto offline.
 *
 * La envolvente se lleva también de forma analítica: con golpes superpuestos se
 * reprograma desde el valor actual sin `cancelAndHoldAtTime` (que no está en Firefox;
 * puntos de falla 5 y 29), y la vista MIX lee la reducción sin AnalyserNode.
 */

export const DUCK_ATTACK = 0.003;

type Segment = { t0: number; from: number; floor: number; release: number };

/** Valor (ganancia lineal) de un segmento de ducking en `t`. */
export function duckValueAt(seg: Segment | null, t: number): number {
  if (!seg || t < seg.t0) return 1;
  const a = seg.t0 + DUCK_ATTACK;
  if (t < a) return seg.from + (seg.floor - seg.from) * ((t - seg.t0) / DUCK_ATTACK);
  const end = a + seg.release;
  if (t >= end) return 1;
  // Vuelta exponencial (en dB, lineal) de `floor` a 1.
  return seg.floor * (1 / seg.floor) ** ((t - a) / seg.release);
}

const floorOf = (amountDb: number) => Math.max(1e-4, 10 ** (Math.min(0, amountDb) / 20));
const releaseOf = (releaseMs: number) => Math.max(0.02, releaseMs / 1000);

/**
 * Ganancia en `t` para golpes de la fuente en `hits` (segundos, en orden): la misma
 * envolvente que programa `DuckEnvelope` (cada golpe arranca desde el valor del anterior).
 */
export function duckGainAt(
  hits: readonly number[],
  amountDb: number,
  releaseMs: number,
  t: number,
): number {
  const floor = floorOf(amountDb);
  const release = releaseOf(releaseMs);
  let seg: Segment | null = null;
  for (const h of hits) {
    if (h > t) break;
    seg = { t0: h, from: duckValueAt(seg, h), floor, release };
  }
  return duckValueAt(seg, t);
}

/** Envolvente de ducking de un destino (un GainNode). */
export class DuckEnvelope {
  private readonly param: AudioParam;
  private segs: Segment[] = [];

  constructor(param: AudioParam) {
    this.param = param;
  }

  /** Valor programado en `t` (la reducción que se escucha, si `t` es el tiempo audible). */
  valueAt(t: number): number {
    let seg: Segment | null = null;
    for (const s of this.segs) if (s.t0 <= t) seg = s;
    return seg ? duckValueAt(seg, t) : 1;
  }

  /** Un golpe de la fuente en `time`: baja a `amountDb` y vuelve en `releaseMs`. */
  trigger(time: number, amountDb: number, releaseMs: number): void {
    const floor = floorOf(amountDb);
    const release = releaseOf(releaseMs);
    const from = this.valueAt(time);
    // Lo programado después de `time` se reemplaza (los golpes llegan en orden de tiempo).
    this.segs = this.segs.filter((s) => s.t0 < time);
    this.segs.push({ t0: time, from, floor, release });
    if (this.segs.length > 64) this.segs.splice(0, this.segs.length - 64);
    const p = this.param;
    p.cancelScheduledValues(time);
    p.setValueAtTime(from, time);
    p.linearRampToValueAtTime(floor, time + DUCK_ATTACK);
    p.exponentialRampToValueAtTime(1, time + DUCK_ATTACK + release);
  }

  /** Stop: lo que venía después de `time` se descarta y vuelve a 1. */
  cancelAfter(time: number): void {
    this.segs = this.segs.filter((s) => s.t0 < time);
    const v = this.valueAt(time);
    this.segs = [];
    this.param.cancelScheduledValues(time);
    this.param.setValueAtTime(v, time);
    this.param.linearRampToValueAtTime(1, time + 0.01);
  }
}
