/** Página CHOP del sampler: sus parámetros (los ajustes viven en la UI, no en el sonido). */
import type { ParamSpec } from '../audio/params';

export type ChopSettings = { slices: number; mode: number; sens: number; dest: number };
export const CHOP_SLICES = [4, 8, 16] as const;

const page = 'CHOP';
export const CHOP_PARAMS: readonly (ParamSpec & { target: 'chop' })[] = [
  {
    id: 'slices',
    label: 'slices',
    min: 0,
    max: 2,
    default: 1,
    step: 1,
    curve: 'lin',
    unit: '',
    options: ['4', '8', '16'],
    page,
    target: 'chop',
  },
  {
    id: 'mode',
    label: 'mode',
    min: 0,
    max: 1,
    default: 0,
    step: 1,
    curve: 'lin',
    unit: '',
    options: ['iguales', 'transientes'],
    page,
    target: 'chop',
  },
  {
    id: 'sens',
    label: 'sens',
    min: 0,
    max: 100,
    default: 50,
    step: 1,
    curve: 'lin',
    unit: '%',
    page,
    target: 'chop',
  },
  {
    id: 'dest',
    label: 'destino',
    min: 0,
    max: 1,
    default: 0,
    step: 1,
    curve: 'lin',
    unit: '',
    options: ['este grupo', 'grupo vacío'],
    page,
    target: 'chop',
  },
];
