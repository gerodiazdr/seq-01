/** Constante de tiempo para cambios de parámetro: llega al ~95 % en ~12 ms, sin zipper noise. */
export const PARAM_TIME_CONSTANT = 0.004;

/** Cambia un AudioParam suavizado desde ahora. */
export function smoothSet(param: AudioParam, value: number, ctx: BaseAudioContext): void {
  param.setTargetAtTime(value, ctx.currentTime, PARAM_TIME_CONSTANT);
}
