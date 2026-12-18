import { useCallback } from 'react';
import { bindingParts } from '../input/keyLabels';
import type { ActionContext } from '../input/keymap';
import { layoutLabel, useKeyLayout } from '../input/layout';
import { isMacPlatform } from '../input/match';
import { currentBinding, useKeymap } from '../state/keymap';

const isMac = isMacPlatform();

/**
 * Etiqueta del atajo actual de una acción, con el layout real (`Z`, `⇧Space`).
 * Vacía si la acción quedó sin tecla. Se actualiza al remapear.
 */
export function useKeyLabel(): (actionId: string, context: ActionContext) => string {
  const keymap = useKeymap((s) => s.keymap);
  const map = useKeyLayout((s) => s.map);
  return useCallback(
    (actionId, context) => {
      const b = currentBinding(keymap, actionId, context);
      return b ? bindingParts(b, isMac, (c) => layoutLabel(c, map)).join('') : '';
    },
    [keymap, map],
  );
}
