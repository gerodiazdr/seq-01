/**
 * Gráficas del display para cada modelo, como datos puros. Cada trazo se asocia a
 * un parámetro: el display lo pinta con el color del encoder que lo controla.
 */
import { ENV_FLOOR } from './voice';

export type GraphPoint = readonly [t: number, v: number];

export type TimeTrace = {
  param: string;
  /** t en segundos, v en 0–1 (abajo → arriba). */
  points: GraphPoint[];
  dashed?: boolean;
  label?: string;
};

export type TimeGraph = {
  kind: 'time';
  duration: number;
  traces: TimeTrace[];
  /** Líneas verticales con etiqueta (por ejemplo, el decay). */
  markers: { param: string; t: number; label: string }[];
};

export type SpectrumGraph = {
  kind: 'spectrum';
  /** Parciales (Hz) con amplitud relativa 0–1. */
  partials: { f: number; a: number }[];
  partialParam: string;
  /** Banda que deja pasar el filtrado (Hz). */
  band: { lo: number; hi: number; param: string };
  /** Ruido de fondo 0–1 (platillos). */
  noise?: { a: number; param: string };
  decay: { ms: number; param: string };
};

export type DrumGraph = TimeGraph | SpectrumGraph;

const N = 48;

/** Envolvente AD: ataque lineal y caída exponencial a −60 dB en `decay` s. */
export function envTrace(
  param: string,
  attack: number,
  decay: number,
  peak = 0.95,
  start = 0,
  label?: string,
): TimeTrace {
  const points: GraphPoint[] = [
    [start, 0],
    [start + attack, peak],
  ];
  for (let i = 1; i <= N; i++) {
    const x = i / N;
    points.push([start + attack + x * decay, peak * ENV_FLOOR ** x]);
  }
  points.push([start + attack + decay + 0.005, 0]);
  return { param, points, label };
}

/** Barrido de frecuencia exponencial (constante `tau`) dibujado en escala log entre `vLow` y `vHigh`. */
export function sweepTrace(
  param: string,
  from: number,
  to: number,
  tau: number,
  duration: number,
  vLow: number,
  vHigh: number,
  label?: string,
): TimeTrace {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const span = Math.log(hi / lo) || 1;
  const points: GraphPoint[] = [];
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * duration;
    const f = to + (from - to) * Math.exp(-t / tau);
    points.push([t, vLow + (Math.log(f / lo) / span) * (vHigh - vLow)]);
  }
  return { param, points, label };
}

/** Rampa exponencial de frecuencia lineal en el tiempo (exponentialRamp). */
export function rampTrace(
  param: string,
  from: number,
  to: number,
  time: number,
  vLow: number,
  vHigh: number,
  label?: string,
): TimeTrace {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const span = Math.log(hi / lo) || 1;
  const points: GraphPoint[] = [];
  for (let i = 0; i <= N; i++) {
    const x = i / N;
    const f = from * (to / from) ** x;
    points.push([x * time, vLow + (Math.log(f / lo) / span) * (vHigh - vLow)]);
  }
  return { param, points, label };
}

export function hline(param: string, v: number, duration: number, label?: string): TimeTrace {
  return {
    param,
    points: [
      [0, v],
      [duration, v],
    ],
    dashed: true,
    label,
  };
}

/** Duración del eje de tiempo: un poco más que lo que dura el sonido, con mínimo y máximo. */
export function graphDuration(seconds: number, min = 0.2, max = 3): number {
  return Math.min(max, Math.max(min, seconds * 1.15));
}

export const hz = (f: number) =>
  f >= 1000 ? `${(f / 1000).toFixed(1)} kHz` : `${Math.round(f)} Hz`;
export const ms = (s: number) => (s >= 1 ? `${s.toFixed(2)} s` : `${Math.round(s * 1000)} ms`);
