import { defaultDrumParams, getDrumModel, resolveDrumParams } from '../audio/engines/drums';
import { FM4_PARAMS, fm4Values } from '../audio/engines/fm4/params';
import { FM4_PRESETS, type Fm4Preset } from './fm4';
import { SUBTRACT_PARAMS, subtractValues } from '../audio/engines/subtract/params';
import { SUBTRACT_PRESETS, type SubtractPreset } from './subtract';
import { LADDER_PARAMS, ladderValues } from '../audio/engines/ladder/params';
import { LADDER_PRESETS, type LadderPreset } from './ladder';
import {
  createGroup,
  createProject,
  createSound,
  MAIN_SLOTS,
  type MainSlots,
  type Project,
  type Sound,
} from '../state/projectModel';
import { KIT_BOOM, KIT_EXTRAS, KIT_PUNCH, type KitSound } from './kits';

/** Sonido de un kit con todos sus parámetros resueltos (defaults del modelo + los del kit). */
export function soundFromKit(k: KitSound): Sound {
  const model = getDrumModel(k.model);
  return createSound({
    name: k.name,
    engine: { type: 'drum', model: k.model, params: { ...resolveDrumParams(model, k.params) } },
    level: k.level ?? 0,
    pan: k.pan ?? 0,
    chokeGroup: k.choke ?? null,
  });
}

/** Sonido de FM4 con todos sus parámetros resueltos. */
export function soundFromFm4(preset: Fm4Preset): Sound {
  const values = fm4Values(preset.params);
  return createSound({
    name: preset.name,
    engine: {
      type: 'fm4',
      params: Object.fromEntries(FM4_PARAMS.map((s, i) => [s.id, values[i]!])),
    },
    rootNote: preset.rootNote ?? 60,
  });
}

/** Sonido de SUBTRACT con todos sus parámetros resueltos. */
export function soundFromSubtract(preset: SubtractPreset): Sound {
  const values = subtractValues(preset.params);
  return createSound({
    name: preset.name,
    engine: {
      type: 'subtract',
      params: Object.fromEntries(SUBTRACT_PARAMS.map((s, i) => [s.id, values[i]!])),
    },
    rootNote: preset.rootNote ?? 60,
  });
}

/** Una MAIN de preset (lista de ids) como 8 ranuras. */
export function mainSlots(ids: readonly (string | null)[]): MainSlots {
  return Array.from({ length: MAIN_SLOTS }, (_, i) => ids[i] ?? null);
}

/** Sonido de LADDER con todos sus parámetros resueltos y la MAIN del preset. */
export function soundFromLadder(preset: LadderPreset): Sound {
  const values = ladderValues(preset.params);
  return createSound({
    name: preset.name,
    engine: {
      type: 'ladder',
      params: Object.fromEntries(LADDER_PARAMS.map((s, i) => [s.id, values[i]!])),
    },
    rootNote: preset.rootNote ?? 60,
    main: mainSlots(preset.main),
  });
}

/** Sonido nuevo con un modelo de drum y sus defaults. */
export function soundFromModel(model: Parameters<typeof defaultDrumParams>[0]): Sound {
  return createSound({
    name: getDrumModel(model).label,
    engine: { type: 'drum', model, params: defaultDrumParams(model) },
  });
}

/**
 * Proyecto de fábrica: A BOOM, B PUNCH, C FM4, D SUBTRACT, E EXTRAS, F vacío, G LADDER
 * (12 presets; los pads 13–16 libres) y H vacío (spec §5.6).
 */
export function createDefaultProject(): Project {
  return createProject('demo', [
    createGroup(0, 'BOOM', KIT_BOOM.sounds.map(soundFromKit)),
    createGroup(1, 'PUNCH', KIT_PUNCH.sounds.map(soundFromKit)),
    createGroup(2, 'FM4', FM4_PRESETS.map(soundFromFm4)),
    createGroup(3, 'SUBTRACT', SUBTRACT_PRESETS.map(soundFromSubtract)),
    createGroup(4, 'EXTRAS', KIT_EXTRAS.sounds.map(soundFromKit)),
    createGroup(5),
    createGroup(6, 'LADDER', LADDER_PRESETS.map(soundFromLadder)),
  ]);
}
