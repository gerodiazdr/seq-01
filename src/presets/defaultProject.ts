import { defaultDrumParams, getDrumModel, resolveDrumParams } from '../audio/engines/drums';
import {
  createGroup,
  createProject,
  createSound,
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

/** Sonido nuevo con un modelo de drum y sus defaults. */
export function soundFromModel(model: Parameters<typeof defaultDrumParams>[0]): Sound {
  return createSound({
    name: getDrumModel(model).label,
    engine: { type: 'drum', model, params: defaultDrumParams(model) },
  });
}

/**
 * Proyecto de fábrica: A BOOM, B PUNCH, C FM4, D SUBTRACT, E EXTRAS, F–H vacíos.
 * FM4 y SUBTRACT se llenan en las Fases 4 y 5; el demo, en la Fase 3.
 */
export function createDefaultProject(): Project {
  return createProject('demo', [
    createGroup(0, 'BOOM', KIT_BOOM.sounds.map(soundFromKit)),
    createGroup(1, 'PUNCH', KIT_PUNCH.sounds.map(soundFromKit)),
    createGroup(2, 'FM4'),
    createGroup(3, 'SUBTRACT'),
    createGroup(4, 'EXTRAS', KIT_EXTRAS.sounds.map(soundFromKit)),
  ]);
}
