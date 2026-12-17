/**
 * Tocar pads: el golpe en vivo suena en `ctx.currentTime` (sin scheduler) y el flash
 * sale enseguida. Lo usan el mouse y el teclado. Con REC, el golpe se graba.
 */
import { outputLatencyOf } from '../audio/clock';
import { getRuntime } from '../audio/runtime';
import { toggleSoundMute, toggleSoundSolo, useProject } from '../state/project';
import { eraseSound } from '../state/sequencerActions';
import { QUANTIZE_TICKS, useSettings } from '../state/settings';
import { useTransport } from '../state/transport';
import { useUi } from '../state/ui';
import { flashPad } from './padFlash';

export function hitPad(index: number, velocity = useUi.getState().velocity): boolean {
  const ui = useUi.getState();
  const rt = getRuntime();
  ui.noteInteraction();
  if (!rt) return false;
  const now = rt.ctx.currentTime;
  const played = rt.player.trigger(ui.groupIndex, index, now, velocity);
  if (!played) return false;
  flashPad(index, velocity);
  const t = useTransport.getState();
  if (t.rec !== 'off' && t.playing) {
    // Lo que se escucha ahora sonó hace `latencia`: el golpe va ahí (punto de falla 26).
    const tick = rt.sequencer.tickAt(
      now - outputLatencyOf(rt.ctx),
      useProject.getState().project.swing,
    );
    rt.sequencer.record(
      ui.groupIndex,
      index,
      tick,
      velocity,
      QUANTIZE_TICKS[useSettings.getState().inputQuantize],
    );
  }
  return true;
}

/**
 * Pad apretado (mouse o tecla). Con M, B o ⌫ mantenidas cambia mute, solo o borra
 * sus eventos; con N lo repite mientras se mantenga.
 */
export function pressPad(index: number, opts: { trigger: boolean; select: boolean }): void {
  const ui = useUi.getState();
  if (ui.hold === 'mute') return toggleSoundMute(ui.groupIndex, index);
  if (ui.hold === 'solo') return toggleSoundSolo(ui.groupIndex, index);
  if (ui.hold === 'erase') return eraseSound(ui.groupIndex, index);
  if (ui.hold === 'repeat' && opts.trigger) {
    ui.noteInteraction();
    return getRuntime()?.noteRepeat.press(ui.groupIndex, index, ui.velocity);
  }
  if (opts.trigger) hitPad(index);
  if (opts.select) ui.selectSound(index);
}

/** Pad soltado: corta su note repeat. */
export function releasePad(index: number): void {
  getRuntime()?.noteRepeat.release(useUi.getState().groupIndex, index);
}

/** Soltar N: se cortan todas las repeticiones. */
export function stopRepeats(): void {
  getRuntime()?.noteRepeat.releaseAll();
}
