/**
 * Dispara sonidos del proyecto: arma la voz del engine que corresponda, la conecta
 * al canal del sonido y aplica choke y retrigger. Sirve para golpes en vivo
 * (`ctx.currentTime`) y para el secuenciador (tiempos programados).
 */
import { getDrumModel, resolveDrumParams } from './engines/drums';
import { VoiceBuilder } from './engines/drums/voice';
import type { Engine } from './engine';
import type { Mixer } from './mixer';
import { VoiceManager } from './voices';
import type { Project } from '../state/projectModel';

export type Player = {
  /** Devuelve `false` si el pad está vacío. */
  trigger: (
    group: number,
    sound: number,
    time: number,
    velocity: number,
    semis?: number,
  ) => boolean;
  cancelAfter: (time: number) => void;
  stopAll: (time: number) => void;
  readonly activeVoices: number;
};

export function createPlayer(engine: Engine, mixer: Mixer, getProject: () => Project): Player {
  const voices = new VoiceManager();
  return {
    trigger(group, sound, time, velocity, semis = 0) {
      const s = getProject().groups[group]?.sounds[sound];
      if (!s || s.engine.type !== 'drum') return false;
      const model = getDrumModel(s.engine.model);
      voices.prepare(group, sound, s.chokeGroup, time);
      const v = new VoiceBuilder(engine.ctx, mixer.input(group, sound), time);
      model.play(v, resolveDrumParams(model, s.engine.params), velocity, semis);
      voices.add(group, sound, s.chokeGroup, v);
      return true;
    },
    cancelAfter: (time) => voices.cancelAfter(time),
    stopAll: (time) => voices.stopAll(time),
    get activeVoices() {
      return voices.size;
    },
  };
}
