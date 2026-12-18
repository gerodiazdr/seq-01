import { useEffect } from 'react';
import { registerActions } from '../input/actions';
import { attachKeyboard } from '../input/listener';
import { isMacPlatform } from '../input/match';
import { encoderActions } from '../input/encoderActions';
import { keysActions } from '../input/keysActions';
import { padActions } from '../input/padActions';
import { sequencerActions } from '../input/sequencerActions';
import { transportActions } from '../input/transportActions';
import { uiActions } from '../input/uiActions';
import { useKeymap } from '../state/keymap';
import { useUi } from '../state/ui';

/** Registra las acciones y escucha el teclado mientras la app está montada. */
export function useKeyboard(): void {
  useEffect(() => {
    const offActions = registerActions([
      ...transportActions(),
      ...uiActions(),
      ...encoderActions(),
      ...padActions(),
      ...sequencerActions(),
      ...keysActions(),
    ]);
    const detach = attachKeyboard(window, {
      keymap: () => useKeymap.getState().keymap,
      mode: () => useUi.getState().mode,
      isMac: isMacPlatform(),
      blocked: () => useUi.getState().modal !== null,
    });
    return () => {
      detach();
      offActions();
    };
  }, []);
}
