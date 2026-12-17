import { getAction } from './actions';
import type { KeyBinding, ModeContext } from './keymap';
import { chordOf, findBinding, isEditableTarget } from './match';

export type KeyboardOptions = {
  keymap: () => readonly KeyBinding[];
  mode: () => ModeContext;
  isMac: boolean;
};

/** Teclas cuyo comportamiento del navegador (scroll, foco) se anula siempre (punto de falla 21). */
const ALWAYS_PREVENT = new Set([
  'Space',
  'Tab',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Backspace',
]);

type KeyEventLike = Pick<
  KeyboardEvent,
  'code' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey' | 'repeat' | 'isComposing' | 'target'
> & { preventDefault: () => void };

/** Resuelve un keydown contra el keymap y ejecuta la acción. Devuelve si la manejó. */
export function handleKeyDown(e: KeyEventLike, opts: KeyboardOptions): boolean {
  if (e.isComposing) return false;
  if (isEditableTarget(e.target)) return false;
  const chord = chordOf(e, opts.isMac);
  const binding = findBinding(opts.keymap(), chord, opts.mode());
  const action = binding && getAction(binding.actionId);
  if (action) {
    e.preventDefault();
    if (!e.repeat || action.repeat) action.run();
    return true;
  }
  if (!chord.mod && !chord.other && ALWAYS_PREVENT.has(e.code)) e.preventDefault();
  return false;
}

export function attachKeyboard(target: Window, opts: KeyboardOptions): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    handleKeyDown(e, opts);
  };
  target.addEventListener('keydown', onKeyDown);
  return () => target.removeEventListener('keydown', onKeyDown);
}
