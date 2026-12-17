import type { KeyBinding, ModeContext } from './keymap';

export type Chord = {
  code: string;
  shift: boolean;
  mod: boolean;
  /** Alt, o Ctrl en Mac / Meta fuera de Mac: ningún atajo por defecto los usa. */
  other: boolean;
};

type KeyLike = Pick<KeyboardEvent, 'code' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>;

export function chordOf(e: KeyLike, isMac: boolean): Chord {
  return {
    code: e.code,
    shift: e.shiftKey,
    mod: isMac ? e.metaKey : e.ctrlKey,
    other: e.altKey || (isMac ? e.ctrlKey : e.metaKey),
  };
}

/** Busca primero en el contexto del modo actual y después en global. */
export function findBinding(
  keymap: readonly KeyBinding[],
  chord: Chord,
  mode: ModeContext,
): KeyBinding | undefined {
  if (chord.other) return undefined;
  const hit = (b: KeyBinding) =>
    b.code === chord.code && !!b.shift === chord.shift && !!b.mod === chord.mod;
  return (
    keymap.find((b) => b.context === mode && hit(b)) ??
    keymap.find((b) => b.context === 'global' && hit(b))
  );
}

const NON_TEXT_INPUTS = new Set([
  'button',
  'checkbox',
  'radio',
  'range',
  'color',
  'file',
  'submit',
  'reset',
]);

/** Con el foco en un campo de texto no se procesan atajos (punto de falla 19). */
export function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as (Partial<HTMLElement> & { type?: string }) | null;
  if (!el || typeof el !== 'object') return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return tag === 'INPUT' && !NON_TEXT_INPUTS.has(el.type ?? 'text');
}

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  return /mac|iphone|ipad/i.test(nav.userAgentData?.platform ?? nav.platform ?? '');
}
