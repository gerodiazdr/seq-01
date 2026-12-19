/**
 * Parámetros editables de un sonido. La capa SONIDO tiene las páginas del engine (schema
 * del modelo) y la página SONIDO (choke, nota raíz); la tira, los envíos, el paneo y el
 * nivel van en la página TIRA de la capa FX. Encoders, display y atajos salen de acá.
 */
import { getDrumModel, resolveDrumParams } from '../audio/engines/drums';
import { FM4_PARAMS } from '../audio/engines/fm4/params';
import { SUBTRACT_PARAMS } from '../audio/engines/subtract/params';
import { SAMPLER_PARAMS } from '../audio/engines/sampler/params';
import { clampParam, noteName, paginate, type ParamPage, type ParamSpec } from '../audio/params';
import { stripFilter } from '../audio/strip';
import type { Sound } from './projectModel';
import { CHOP_PARAMS, type ChopSettings } from './chopParams';
import { useUi } from './ui';

export type SoundParam = ParamSpec & { target: 'engine' | 'sound' | 'chop' };

const CHOKE_OPTIONS = ['off', '1', '2', '3', '4', '5', '6', '7', '8'] as const;

const soundParam = (
  p: Omit<SoundParam, 'target' | 'curve'> & { curve?: 'lin' | 'exp' },
): SoundParam => ({
  curve: 'lin',
  target: 'sound',
  ...p,
});

/** Página SONIDO de la capa SONIDO: lo del canal que no es mezcla (choke y nota raíz). */
export const CHANNEL_PARAMS: readonly SoundParam[] = [
  soundParam({
    id: 'choke',
    label: 'choke',
    min: 0,
    max: 8,
    default: 0,
    unit: '',
    page: 'SONIDO',
    step: 1,
    options: CHOKE_OPTIONS,
  }),
  soundParam({
    id: 'root',
    label: 'root',
    min: 0,
    max: 127,
    default: 60,
    unit: '',
    page: 'SONIDO',
    step: 1,
    format: (v: number) => noteName(Math.round(v)),
  }),
];

const hz = (f: number) =>
  f >= 1000 ? `${(f / 1000).toFixed(f >= 10000 ? 0 : 1)}k` : `${Math.round(f)}`;

/** El filtro de un knob se lee como lo que hace: `off`, `LP 1.2k` o `HP 300`. */
export function formatStripFilter(v: number): string {
  if (Math.abs(v) < 0.005) return 'off';
  const f = stripFilter(v, 0);
  return v < 0 ? `LP ${hz(f.lp)}` : `HP ${hz(f.hp)}`;
}

/** Página TIRA de la capa FX (spec §6.1): la tira fija, los envíos, el paneo y el nivel. */
export const TIRA_PARAMS: readonly SoundParam[] = [
  soundParam({
    id: 'filter',
    label: 'filter',
    min: -1,
    max: 1,
    default: 0,
    unit: '',
    page: 'TIRA',
    bipolar: true,
    format: formatStripFilter,
  }),
  soundParam({ id: 'reso', label: 'reso', min: 0, max: 100, default: 10, unit: '%', page: 'TIRA' }),
  soundParam({
    id: 'drive',
    label: 'drive',
    min: 0,
    max: 100,
    default: 0,
    unit: '%',
    page: 'TIRA',
  }),
  soundParam({
    id: 'sendA',
    label: 'send A',
    min: 0,
    max: 100,
    default: 0,
    unit: '%',
    page: 'TIRA',
    step: 1,
  }),
  soundParam({
    id: 'sendB',
    label: 'send B',
    min: 0,
    max: 100,
    default: 0,
    unit: '%',
    page: 'TIRA',
    step: 1,
  }),
  soundParam({
    id: 'pan',
    label: 'pan',
    min: -50,
    max: 50,
    default: 0,
    unit: 'pan',
    page: 'TIRA',
    step: 1,
    bipolar: true,
  }),
  soundParam({
    id: 'level',
    label: 'level',
    min: -60,
    max: 6,
    default: 0,
    unit: 'dB',
    page: 'TIRA',
  }),
];

export function soundParams(sound: Sound | undefined): SoundParam[] {
  if (!sound || sound.engine.type === 'empty') return [];
  const specs =
    sound.engine.type === 'drum'
      ? getDrumModel(sound.engine.model).params
      : sound.engine.type === 'fm4'
        ? FM4_PARAMS
        : sound.engine.type === 'subtract'
          ? SUBTRACT_PARAMS
          : sound.engine.type === 'sampler'
            ? SAMPLER_PARAMS
            : [];
  const engine: SoundParam[] = specs.map((p) => ({ ...p, target: 'engine' as const }));
  // El sampler suma la página CHOP (sus ajustes viven en la UI, no en el sonido).
  return sound.engine.type === 'sampler'
    ? [...engine, ...CHANNEL_PARAMS, ...CHOP_PARAMS]
    : [...engine, ...CHANNEL_PARAMS];
}

export function soundParamPages(sound: Sound | undefined): ParamPage<SoundParam>[] {
  return paginate(soundParams(sound));
}

export function readParam(sound: Sound, p: SoundParam): number {
  if (p.target === 'chop') return useUi.getState().chop[p.id as keyof ChopSettings] ?? p.default;
  if (p.target === 'sound') {
    if (p.id === 'level') return sound.level;
    if (p.id === 'pan') return sound.pan;
    if (p.id === 'choke') return sound.chokeGroup ?? 0;
    if (p.id === 'root') return sound.rootNote;
    if (p.id === 'sendA') return sound.sendA;
    if (p.id === 'sendB') return sound.sendB;
    if (p.id === 'filter' || p.id === 'reso' || p.id === 'drive') return sound.strip[p.id];
    return p.default;
  }
  if (sound.engine.type === 'drum') {
    return (
      resolveDrumParams(getDrumModel(sound.engine.model), sound.engine.params)[p.id] ?? p.default
    );
  }
  return sound.engine.type === 'empty' ? p.default : (sound.engine.params[p.id] ?? p.default);
}

/** Escribe un parámetro sobre un sonido (pensado para un draft de Immer). */
export function writeParam(sound: Sound, p: SoundParam, value: number): void {
  const v = clampParam(p, value);
  if (p.target === 'chop') return useUi.getState().setChopParam(p.id, v);
  if (p.target === 'sound') {
    if (p.id === 'level') sound.level = v;
    else if (p.id === 'pan') sound.pan = v;
    else if (p.id === 'choke') sound.chokeGroup = v === 0 ? null : v;
    else if (p.id === 'root') sound.rootNote = v;
    else if (p.id === 'sendA') sound.sendA = v;
    else if (p.id === 'sendB') sound.sendB = v;
    else if (p.id === 'filter' || p.id === 'reso' || p.id === 'drive') sound.strip[p.id] = v;
    return;
  }
  if (sound.engine.type !== 'empty') sound.engine.params[p.id] = v;
}
