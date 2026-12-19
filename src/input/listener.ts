import { getAction, type ActionDef } from './actions';
import type { KeyBinding, ModeContext } from './keymap';
import { chordOf, findBinding, isEditableTarget } from './match';

export type KeyboardOptions = {
  keymap: () => readonly KeyBinding[];
  mode: () => ModeContext;
  isMac: boolean;
  /** Con una ventana abierta (mapa, ajustes) los atajos no corren: ella maneja sus teclas. */
  blocked?: () => boolean;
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
  'Backquote',
  'Backslash',
]);

type KeyEventLike = Pick<
  KeyboardEvent,
  'code' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey' | 'repeat' | 'isComposing' | 'target'
> & { preventDefault: () => void };

/**
 * Resuelve teclas contra el keymap. Guarda `code → acción` en el keydown para
 * soltar la misma acción en el keyup aunque hayan cambiado los modificadores
 * (punto de falla 16).
 */
export class KeyboardController {
  private readonly opts: KeyboardOptions;
  private readonly held = new Map<string, ActionDef>();

  constructor(opts: KeyboardOptions) {
    this.opts = opts;
  }

  /** Devuelve si la tecla correspondía a una acción. */
  keydown(e: KeyEventLike): boolean {
    if (e.isComposing) return false;
    if (isEditableTarget(e.target)) return false;
    if (this.opts.blocked?.()) return false;
    const chord = chordOf(e, this.opts.isMac);
    const binding = findBinding(this.opts.keymap(), chord, this.opts.mode());
    const action = binding && getAction(binding.actionId);
    if (action) {
      e.preventDefault();
      if (e.repeat && !action.repeat) return true;
      action.run();
      // Con Cmd apretado macOS no manda los keyup: los combos con Mod son de un disparo (punto 17).
      if (action.release && !chord.mod) this.held.set(e.code, action);
      return true;
    }
    if (!chord.mod && !chord.other && ALWAYS_PREVENT.has(e.code)) e.preventDefault();
    return false;
  }

  keyup(e: Pick<KeyboardEvent, 'code' | 'key'>): void {
    if (e.code === 'MetaLeft' || e.code === 'MetaRight' || e.key === 'Meta') {
      this.releaseAll();
      return;
    }
    const action = this.held.get(e.code);
    if (!action) return;
    this.held.delete(e.code);
    action.release?.();
  }

  /** Suelta todo lo mantenido (blur, pestaña oculta, Meta). */
  releaseAll(): void {
    const actions = [...this.held.values()];
    this.held.clear();
    for (const a of actions) a.release?.();
  }

  get heldCount(): number {
    return this.held.size;
  }
}

export function attachKeyboard(target: Window, opts: KeyboardOptions): () => void {
  const kb = new KeyboardController(opts);
  const onKeyDown = (e: KeyboardEvent) => void kb.keydown(e);
  const onKeyUp = (e: KeyboardEvent) => kb.keyup(e);
  const onBlur = () => kb.releaseAll();
  const onVisibility = () => {
    if (document.hidden) kb.releaseAll();
  };
  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    kb.releaseAll();
    target.removeEventListener('keydown', onKeyDown);
    target.removeEventListener('keyup', onKeyUp);
    target.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
