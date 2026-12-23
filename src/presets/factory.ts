/**
 * Preset de fábrica del que salió un sonido: el kit, preset de FM4, SUBTRACT o LADDER
 * con el mismo nombre (y modelo, en los drums). Lo usan el link para compartir (como base
 * de los parámetros) y la vista PANEL (el nombre del preset y la marca "editado").
 */
import type { EngineRef, MainSlots } from '../state/projectModel';
import {
  mainSlots,
  soundFromFm4,
  soundFromKit,
  soundFromLadder,
  soundFromSubtract,
} from './defaultProject';
import { FM4_PRESETS } from './fm4';
import { KIT_BOOM, KIT_EXTRAS, KIT_PUNCH } from './kits';
import { LADDER_PRESETS } from './ladder';
import { SUBTRACT_PRESETS } from './subtract';

export type FactoryPreset = { params: Record<string, number>; main: MainSlots | null };

const paramsOf = (e: EngineRef) => (e.type === 'empty' ? {} : { ...e.params });

export function factoryPreset(e: EngineRef, name: string): FactoryPreset | null {
  switch (e.type) {
    case 'drum':
      for (const kit of [KIT_BOOM, KIT_PUNCH, KIT_EXTRAS]) {
        const k = kit.sounds.find((x) => x.name === name && x.model === e.model);
        if (k) return { params: paramsOf(soundFromKit(k).engine), main: null };
      }
      return null;
    case 'fm4': {
      const pr = FM4_PRESETS.find((x) => x.name === name);
      return pr ? { params: paramsOf(soundFromFm4(pr).engine), main: null } : null;
    }
    case 'subtract': {
      const pr = SUBTRACT_PRESETS.find((x) => x.name === name);
      return pr ? { params: paramsOf(soundFromSubtract(pr).engine), main: null } : null;
    }
    case 'ladder': {
      const pr = LADDER_PRESETS.find((x) => x.name === name);
      return pr ? { params: paramsOf(soundFromLadder(pr).engine), main: mainSlots(pr.main) } : null;
    }
    default:
      return null;
  }
}
