import { clampParam } from '../../params';
import {
  blip,
  bitPerc,
  downlifter,
  impact,
  noiseBurst,
  reverseCrash,
  riser,
  subDrop,
  zap,
} from './models/fx';
import { kickBoom, kickPunch } from './models/kicks';
import { cymbal, hatClosed, hatOpen, tambourine } from './models/metal';
import { clave, cowbell, rim, shaker } from './models/perc';
import { clap, snareBoom, snarePunch } from './models/snares';
import { conga, tom } from './models/toms';
import type { DrumModel, DrumParams } from './types';

export const DRUM_MODELS = {
  kickBoom,
  kickPunch,
  snareBoom,
  snarePunch,
  clap,
  hatClosed,
  hatOpen,
  cymbal,
  tambourine,
  tom,
  conga,
  rim,
  cowbell,
  clave,
  shaker,
  zap,
  riser,
  downlifter,
  impact,
  subDrop,
  blip,
  bitPerc,
  noiseBurst,
  reverseCrash,
} as const satisfies Record<string, DrumModel>;

export type DrumModelId = keyof typeof DRUM_MODELS;

export const DRUM_MODEL_IDS = Object.keys(DRUM_MODELS) as DrumModelId[];

export function isDrumModelId(id: string): id is DrumModelId {
  return id in DRUM_MODELS;
}

export function getDrumModel(id: DrumModelId): DrumModel {
  return DRUM_MODELS[id];
}

/** Defaults del modelo + valores guardados, recortados a rango. Ignora parámetros desconocidos. */
export function resolveDrumParams(
  model: DrumModel,
  params: Partial<Record<string, number>> = {},
): DrumParams {
  const out: Record<string, number> = {};
  for (const spec of model.params) {
    const v = params[spec.id];
    out[spec.id] = v === undefined || !Number.isFinite(v) ? spec.default : clampParam(spec, v);
  }
  return out;
}

/** Defaults de un modelo (para guardar en un sonido nuevo). */
export function defaultDrumParams(id: DrumModelId): Record<string, number> {
  return { ...resolveDrumParams(DRUM_MODELS[id]) };
}

export type { DrumModel, DrumParams } from './types';
