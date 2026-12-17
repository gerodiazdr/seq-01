import { driveCurve } from './shapers';
import type { VoiceBuilder } from './voice';

/**
 * Etapa de salida común: [saturación opcional] → ganancia de normalización → out.
 * Las fuentes entran con pico ≤ 1 a velocity 127; la saturación conserva ese pico.
 */
export function outputStage(v: VoiceBuilder, norm: number, drive = 0): AudioNode {
  const level = v.gain(norm);
  level.connect(v.out);
  if (drive <= 0) return level;
  const shaper = v.shaper(driveCurve(drive), '2x');
  shaper.connect(level);
  return shaper;
}
