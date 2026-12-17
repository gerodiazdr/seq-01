import { useUi } from '../state/ui';
import { pressPad } from '../ui/performance';
import type { ActionDef } from './actions';

/**
 * Modo PAD: la tecla dispara (sin seleccionar, D-021), Shift + tecla selecciona y
 * M / B mantenidas cambian mute y solo.
 */
export function padActions(): ActionDef[] {
  const hold = (id: string, label: string, value: 'mute' | 'solo'): ActionDef => ({
    id,
    label,
    run: () => useUi.getState().setHold(value),
    release: () => {
      if (useUi.getState().hold === value) useUi.getState().setHold(null);
    },
  });
  return [
    ...Array.from({ length: 16 }, (_, i) => ({
      id: `pad.trigger.${i + 1}`,
      label: `Disparar el pad ${i + 1}`,
      run: () => pressPad(i, { trigger: true, select: false }),
    })),
    ...Array.from({ length: 16 }, (_, i) => ({
      id: `pad.select.${i + 1}`,
      label: `Seleccionar el pad ${i + 1}`,
      run: () => pressPad(i, { trigger: false, select: true }),
    })),
    hold('hold.mute', 'Mantener: mute', 'mute'),
    hold('hold.solo', 'Mantener: solo', 'solo'),
  ];
}
