import { useEffect } from 'react';
import { registerActions } from '../input/actions';
import { DEFAULT_KEYMAP } from '../input/keymap';
import { attachKeyboard } from '../input/listener';
import { isMacPlatform } from '../input/match';
import { transportActions } from '../input/transportActions';
import { useUi } from '../state/ui';

/** Registra las acciones y escucha el teclado mientras la app está montada. */
export function useKeyboard(): void {
  useEffect(() => {
    const offActions = registerActions(transportActions());
    const detach = attachKeyboard(window, {
      keymap: () => DEFAULT_KEYMAP,
      mode: () => useUi.getState().mode,
      isMac: isMacPlatform(),
    });
    return () => {
      detach();
      offActions();
    };
  }, []);
}
