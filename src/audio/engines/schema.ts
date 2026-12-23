/**
 * Schema de parámetros de cada engine (spec §3): de acá salen los encoders, la vista
 * PANEL y la validación de la MAIN propia (solo acepta ids que existan; D-159).
 */
import type { EngineRef } from '../../state/projectModel';
import type { ParamSpec } from '../params';
import { getDrumModel } from './drums';
import { FM4_PARAMS } from './fm4/params';
import { LADDER_PARAMS } from './ladder/params';
import { SAMPLER_PARAMS } from './sampler/params';
import { SUBTRACT_PARAMS } from './subtract/params';

/** Parámetros del engine (los de un sonido vacío: ninguno). */
export function engineSchema(e: EngineRef): readonly ParamSpec[] | null {
  switch (e.type) {
    case 'drum':
      return getDrumModel(e.model).params;
    case 'fm4':
      return FM4_PARAMS;
    case 'subtract':
      return SUBTRACT_PARAMS;
    case 'sampler':
      return SAMPLER_PARAMS;
    case 'ladder':
      return LADDER_PARAMS;
    default:
      return [];
  }
}
