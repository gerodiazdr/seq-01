import { LIVE_FX_IDS } from '../audio/live/liveCore';
import { LIVE_FX_LABEL } from '../audio/live/liveFx';
import { getRuntime } from '../audio/runtime';
import { cycle, REPEAT_RATES, useSettings } from '../state/settings';
import { useUi, type PadHold } from '../state/ui';
import { pressPad, releasePad, stopRepeats } from '../ui/performance';
import type { ActionDef } from './actions';

/**
 * Modo PAD: la tecla dispara (sin seleccionar, D-021), Shift + tecla selecciona y
 * M / B / ⌫ / N mantenidas cambian mute, solo, borran o repiten. La mano derecha
 * dispara los FX en vivo mientras se mantiene la tecla; con ⇧ quedan en latch.
 */
export function padActions(): ActionDef[] {
  const hold = (
    id: string,
    label: string,
    value: Exclude<PadHold, null>,
    onRelease?: () => void,
  ): ActionDef => ({
    id,
    label,
    run: () => useUi.getState().setHold(value),
    release: () => {
      if (useUi.getState().hold === value) useUi.getState().setHold(null);
      onRelease?.();
    },
  });
  return [
    ...Array.from({ length: 16 }, (_, i) => ({
      id: `pad.trigger.${i + 1}`,
      label: `Disparar el pad ${i + 1}`,
      run: () => pressPad(i, { trigger: true, select: false }),
      release: () => releasePad(i),
    })),
    ...Array.from({ length: 16 }, (_, i) => ({
      id: `pad.select.${i + 1}`,
      label: `Seleccionar el pad ${i + 1}`,
      run: () => pressPad(i, { trigger: false, select: true }),
    })),
    {
      id: 'pad.velocity16',
      label: 'Modo 16 velocidades',
      run: () => useUi.getState().setVelocityPads(!useUi.getState().velocityPads),
    },
    hold('hold.mute', 'Mute (mantener)', 'mute'),
    hold('hold.solo', 'Solo (mantener)', 'solo'),
    hold('hold.erase', 'Borrar en vivo (mantener)', 'erase'),
    hold('hold.repeat', 'Note repeat (mantener)', 'repeat', stopRepeats),
    hold('hold.fill', 'Fill (mantener)', 'fill'),
    ...LIVE_FX_IDS.map((id): ActionDef => ({
      id: `live.${id}`,
      label: `FX en vivo: ${LIVE_FX_LABEL[id]}`,
      run: () => getRuntime()?.live.press(id, false),
      release: () => getRuntime()?.live.release(id),
    })),
    ...LIVE_FX_IDS.map((id): ActionDef => ({
      id: `live.${id}.latch`,
      label: `FX en vivo: ${LIVE_FX_LABEL[id]} (latch)`,
      run: () => getRuntime()?.live.press(id, true),
    })),
  ];
}

export function nextRepeatRate(): void {
  const s = useSettings.getState();
  s.set({ repeatRate: cycle(REPEAT_RATES, s.repeatRate) });
}
