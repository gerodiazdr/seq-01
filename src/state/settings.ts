/**
 * Preferencias del usuario (no son parte del proyecto). Pesan poco: van a
 * localStorage, siempre con try/catch (puede no estar disponible).
 */
import { create } from 'zustand';
import { PRODUCT_SLUG } from '../brand';
import { GRID_RESOLUTIONS, type GridRes } from '../sequencer/ops';

export type InputQuantize = 'off' | '1/16' | '1/8';
export type LaunchQuantize = 'bar' | 'pattern';
export type RepeatRate = '1/4' | '1/8' | '1/8T' | '1/16' | '1/16T' | '1/32' | '1/32T';

export const REPEAT_RATES: readonly RepeatRate[] = [
  '1/4',
  '1/8',
  '1/8T',
  '1/16',
  '1/16T',
  '1/32',
  '1/32T',
];
export const REPEAT_TICKS: Record<RepeatRate, number> = {
  '1/4': 96,
  '1/8': 48,
  '1/8T': 32,
  '1/16': 24,
  '1/16T': 16,
  '1/32': 12,
  '1/32T': 8,
};
export const QUANTIZE_TICKS: Record<InputQuantize, number | null> = {
  off: null,
  '1/16': 24,
  '1/8': 48,
};

export type Settings = {
  countIn: boolean;
  inputQuantize: InputQuantize;
  launchQuantize: LaunchQuantize;
  repeatRate: RepeatRate;
  grid: GridRes;
};

const DEFAULTS: Settings = {
  countIn: true,
  inputQuantize: '1/16',
  launchQuantize: 'bar',
  repeatRate: '1/16',
  grid: '1/16',
};

const KEY = `${PRODUCT_SLUG}:settings`;

function load(): Settings {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<Settings>) : {};
    const s = { ...DEFAULTS, ...parsed };
    if (!GRID_RESOLUTIONS.includes(s.grid)) s.grid = DEFAULTS.grid;
    if (!REPEAT_RATES.includes(s.repeatRate)) s.repeatRate = DEFAULTS.repeatRate;
    return s;
  } catch {
    return DEFAULTS;
  }
}

type SettingsState = Settings & { set: (patch: Partial<Settings>) => void };

export const useSettings = create<SettingsState>()((set) => ({
  ...load(),
  set: (patch) =>
    set((s) => {
      const next = { ...s, ...patch };
      try {
        const { set: _set, ...data } = next;
        localStorage.setItem(KEY, JSON.stringify(data));
      } catch {
        // Sin almacenamiento: la preferencia vale solo para esta sesión.
      }
      return next;
    }),
}));

/** Siguiente valor de una lista (cicla). */
export function cycle<T>(list: readonly T[], current: T, dir = 1): T {
  const i = list.indexOf(current);
  return list[(i + dir + list.length) % list.length]!;
}
