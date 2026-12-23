import { getDrumModel } from '../../audio/engines/drums';
import { SAMPLER_MODES } from '../../audio/engines/sampler/params';
import { noteName } from '../../audio/params';
import type { Sound } from '../../state/projectModel';

/** Etiqueta corta del engine de un sonido: `drum · kick boom`, `fm4 · algoritmo 5`. */
export function engineLabel(sound: Sound): string {
  switch (sound.engine.type) {
    case 'drum':
      return `drum · ${getDrumModel(sound.engine.model).label}`;
    case 'fm4':
      return `fm4 · algoritmo ${Math.round(sound.engine.params.algorithm ?? 1)}`;
    case 'subtract':
      return `subtract · ${(sound.engine.params.voices ?? 8) <= 1 ? 'mono' : 'poly'}`;
    case 'ladder':
      return 'ladder';
    case 'sampler':
      return `sampler · ${SAMPLER_MODES[Math.round(sound.engine.params.mode ?? 0)] ?? 'one-shot'} · root ${noteName(sound.rootNote)}`;
    default:
      return 'vacío';
  }
}
