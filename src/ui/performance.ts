/**
 * Tocar pads: el golpe en vivo suena en `ctx.currentTime` (sin scheduler) y el
 * flash sale enseguida. Lo usan el mouse y el teclado.
 */
import { getRuntime } from '../audio/runtime';
import { toggleSoundMute, toggleSoundSolo } from '../state/project';
import { useUi } from '../state/ui';
import { flashPad } from './padFlash';

export function hitPad(index: number, velocity = useUi.getState().velocity): boolean {
  const ui = useUi.getState();
  const rt = getRuntime();
  ui.noteInteraction();
  if (!rt) return false;
  const played = rt.player.trigger(ui.groupIndex, index, rt.ctx.currentTime, velocity);
  if (played) flashPad(index, velocity);
  return played;
}

/**
 * Pad apretado (mouse o tecla). Con M o B mantenidas, cambia mute o solo del
 * sonido en vez de dispararlo.
 */
export function pressPad(index: number, opts: { trigger: boolean; select: boolean }): void {
  const ui = useUi.getState();
  if (ui.hold === 'mute') return toggleSoundMute(ui.groupIndex, index);
  if (ui.hold === 'solo') return toggleSoundSolo(ui.groupIndex, index);
  if (opts.trigger) hitPad(index);
  if (opts.select) ui.selectSound(index);
}
