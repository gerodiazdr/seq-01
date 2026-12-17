/**
 * Parámetros editables de un sonido: los del engine (schema del modelo) más los
 * del canal (level, pan, choke). Encoders, display y atajos salen de acá.
 */
import { getDrumModel, resolveDrumParams } from '../audio/engines/drums';
import { FM4_PARAMS } from '../audio/engines/fm4/params';
import { SUBTRACT_PARAMS } from '../audio/engines/subtract/params';
import { SAMPLER_PARAMS } from '../audio/engines/sampler/params';
import { clampParam, paginate, type ParamPage, type ParamSpec } from '../audio/params';
import type { Sound } from './projectModel';

export type SoundParam = ParamSpec & { target: 'engine' | 'sound' };

const CHOKE_OPTIONS = ['off', '1', '2', '3', '4', '5', '6', '7', '8'] as const;

export const CHANNEL_PARAMS: readonly SoundParam[] = [
  {
    id: 'level',
    label: 'level',
    min: -60,
    max: 6,
    default: 0,
    curve: 'lin',
    unit: 'dB',
    page: 'MAIN',
    target: 'sound',
  },
  {
    id: 'pan',
    label: 'pan',
    min: -50,
    max: 50,
    default: 0,
    curve: 'lin',
    unit: 'pan',
    page: 'MAIN',
    step: 1,
    bipolar: true,
    target: 'sound',
  },
  {
    id: 'choke',
    label: 'choke',
    min: 0,
    max: 8,
    default: 0,
    curve: 'lin',
    unit: '',
    page: 'MIX',
    step: 1,
    options: CHOKE_OPTIONS,
    target: 'sound',
  },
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
  return [...engine, ...CHANNEL_PARAMS];
}

export function soundParamPages(sound: Sound | undefined): ParamPage<SoundParam>[] {
  return paginate(soundParams(sound));
}

export function readParam(sound: Sound, p: SoundParam): number {
  if (p.target === 'sound') {
    if (p.id === 'level') return sound.level;
    if (p.id === 'pan') return sound.pan;
    if (p.id === 'choke') return sound.chokeGroup ?? 0;
    if (p.id === 'sendA') return sound.sendA;
    if (p.id === 'sendB') return sound.sendB;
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
  if (p.target === 'sound') {
    if (p.id === 'level') sound.level = v;
    else if (p.id === 'pan') sound.pan = v;
    else if (p.id === 'choke') sound.chokeGroup = v === 0 ? null : v;
    else if (p.id === 'sendA') sound.sendA = v;
    else if (p.id === 'sendB') sound.sendB = v;
    return;
  }
  if (sound.engine.type !== 'empty') sound.engine.params[p.id] = v;
}
