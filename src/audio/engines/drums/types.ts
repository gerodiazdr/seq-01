import type { ParamSpec } from '../../params';
import type { DrumGraph } from './graph';
import type { VoiceBuilder } from './voice';

export type DrumParams = Readonly<Record<string, number>>;

/**
 * Un modelo de drum: schema de parámetros, cómo arma una voz y qué dibuja el
 * display. La UI se genera desde `params`; agregar un modelo no toca la UI.
 */
export type DrumModel = {
  id: string;
  /** Nombre visible, en minúscula (`kick boom`). */
  label: string;
  params: readonly ParamSpec[];
  /**
   * Arma la voz en `v.time`. `velocity` 1–127; `semis` transpone (modo KEYS).
   * Con los defaults y velocity 127, el pico queda cerca de −6 dBFS.
   */
  play: (v: VoiceBuilder, p: DrumParams, velocity: number, semis: number) => void;
  graph: (p: DrumParams) => DrumGraph;
};

/** Frecuencia → factor por semitonos. */
export const semi = (semitones: number): number => 2 ** (semitones / 12);
