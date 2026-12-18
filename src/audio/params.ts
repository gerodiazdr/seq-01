/**
 * Schema de parámetros. Cada engine y cada efecto declaran sus parámetros con
 * este tipo; encoders, display y presets se generan a partir de él.
 */

export type ParamCurve = 'lin' | 'exp';
export type ParamUnit = '' | 'Hz' | 'ms' | 'dB' | '%' | 'st' | 'ct' | 'pan' | 'x';

export type ParamSpec = {
  id: string;
  /** Nombre corto, en inglés y en minúscula (`tune`, `decay`; `send A` nombra el bus). */
  label: string;
  min: number;
  max: number;
  default: number;
  /** `exp` requiere `min > 0`. */
  curve: ParamCurve;
  unit: ParamUnit;
  /** Página de encoders a la que pertenece (`MAIN`, `ENV`…). */
  page: string;
  /** Si existe, el valor se cuantiza a múltiplos de `step` desde `min`. */
  step?: number;
  /** Etiquetas para parámetros enumerados (el valor es el índice). */
  options?: readonly string[];
  /** El arco del encoder sale del centro (pan, transposición). */
  bipolar?: boolean;
  /** Formato propio del valor (gana sobre `unit` y `options`). */
  format?: (value: number) => string;
};

export const ENCODERS_PER_PAGE = 8;

const MINUS = '−';

export function clampParam(spec: ParamSpec, value: number): number {
  const v = Math.min(spec.max, Math.max(spec.min, value));
  if (spec.step === undefined) return v;
  const q = spec.min + Math.round((v - spec.min) / spec.step) * spec.step;
  return Math.min(spec.max, q);
}

/** Valor del parámetro → posición normalizada 0–1. */
export function toNormalized(spec: ParamSpec, value: number): number {
  const v = Math.min(spec.max, Math.max(spec.min, value));
  if (spec.max === spec.min) return 0;
  if (spec.curve === 'exp') return Math.log(v / spec.min) / Math.log(spec.max / spec.min);
  return (v - spec.min) / (spec.max - spec.min);
}

/** Posición normalizada 0–1 → valor del parámetro (cuantizado si tiene `step`). */
export function fromNormalized(spec: ParamSpec, n: number): number {
  const t = Math.min(1, Math.max(0, n));
  const v =
    spec.curve === 'exp'
      ? spec.min * (spec.max / spec.min) ** t
      : spec.min + (spec.max - spec.min) * t;
  return clampParam(spec, v);
}

/** Número con signo siempre (`+3.0`, `−3.0`, `0.0`). */
export function signed(v: number, digits: number): string {
  const s = Math.abs(v).toFixed(digits);
  if (Number(s) === 0) return s;
  return (v < 0 ? MINUS : '+') + s;
}

/** Número con signo menos tipográfico (`−1.0`). */
export function plain(v: number, digits = 1): string {
  const s = Math.abs(v).toFixed(digits);
  return v < 0 && Number(s) !== 0 ? MINUS + s : s;
}

/** Texto corto para el encoder y el display (`55 Hz`, `340 ms`, `−3.0 dB`, `C`). */
export function formatParam(spec: ParamSpec, value: number): string {
  if (spec.format) return spec.format(value);
  if (spec.options) return spec.options[Math.round(value)] ?? String(value);
  switch (spec.unit) {
    case 'Hz':
      if (value >= 1000) return `${(value / 1000).toFixed(value >= 10000 ? 1 : 2)} kHz`;
      return `${value.toFixed(value < 100 ? 1 : 0)} Hz`;
    case 'ms':
      if (value >= 1000) return `${(value / 1000).toFixed(2)} s`;
      return `${value.toFixed(value < 10 ? 1 : 0)} ms`;
    case 'dB':
      return `${plain(value, 1)} dB`;
    case '%':
      return `${Math.round(value)}%`;
    case 'st':
      return `${signed(value, Number.isInteger(spec.step) ? 0 : 1)} st`;
    case 'ct':
      return `${signed(value, 0)} ct`;
    case 'pan': {
      const p = Math.round(value);
      if (p === 0) return 'C';
      return (p < 0 ? 'L' : 'R') + Math.abs(p);
    }
    case 'x':
      return `×${plain(value, value < 10 ? 2 : 1)}`;
    default:
      return plain(value, Number.isInteger(spec.step) ? 0 : 2);
  }
}

/** Errores de un schema (vacío si es válido). */
export function validateSpec(spec: ParamSpec): string[] {
  const errors: string[] = [];
  if (!(spec.min < spec.max)) errors.push(`${spec.id}: min debe ser menor que max`);
  if (spec.default < spec.min || spec.default > spec.max)
    errors.push(`${spec.id}: default fuera de rango`);
  if (spec.curve === 'exp' && spec.min <= 0) errors.push(`${spec.id}: exp requiere min > 0`);
  if (!/^[a-z]/.test(spec.label)) errors.push(`${spec.id}: label en minúscula`);
  if (spec.options && spec.options.length !== spec.max - spec.min + 1)
    errors.push(`${spec.id}: options no coincide con el rango`);
  return errors;
}

export type ParamPage<T extends ParamSpec = ParamSpec> = {
  name: string;
  /** Siempre 8 posiciones; `null` = encoder sin parámetro. */
  params: (T | null)[];
};

/** Agrupa por `page` en el orden de aparición; una página con más de 8 se parte en dos. */
export function paginate<T extends ParamSpec>(specs: readonly T[]): ParamPage<T>[] {
  const byPage = new Map<string, T[]>();
  for (const s of specs) byPage.set(s.page, [...(byPage.get(s.page) ?? []), s]);
  const pages: ParamPage<T>[] = [];
  for (const [name, list] of byPage) {
    for (let i = 0; i < list.length; i += ENCODERS_PER_PAGE) {
      const chunk: (T | null)[] = list.slice(i, i + ENCODERS_PER_PAGE);
      while (chunk.length < ENCODERS_PER_PAGE) chunk.push(null);
      pages.push({ name: i === 0 ? name : `${name} ${i / ENCODERS_PER_PAGE + 1}`, params: chunk });
    }
  }
  return pages;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

/** Nombre de una nota MIDI con la convención de los DAWs: 60 = C3. */
export function noteName(midi: number): string {
  const n = Math.round(midi);
  return `${NOTE_NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 2}`;
}
