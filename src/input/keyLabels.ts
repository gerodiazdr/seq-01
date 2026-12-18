/**
 * Etiquetas US por `event.code`. Con `navigator.keyboard.getLayoutMap()` se usan
 * las del layout real (ver layout.ts).
 */
const SPECIAL: Record<string, string> = {
  Space: 'Space',
  Enter: '↵',
  Tab: 'Tab',
  Escape: 'Esc',
  Backspace: '⌫',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
  Backslash: '\\',
};

export function usLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return SPECIAL[code] ?? code;
}

/** Teclas de un atajo, una por tecla física: `['⌘', '⇧', 'Z']`, `['?']`. */
export function bindingParts(
  b: { code: string; shift?: boolean; mod?: boolean },
  isMac: boolean,
  label: (code: string) => string = usLabel,
): string[] {
  // `?` es Shift+/ en US y se lee mejor como tal.
  if (b.shift && !b.mod && b.code === 'Slash' && label('Slash') === '/') return ['?'];
  return [...(b.mod ? [isMac ? '⌘' : 'Ctrl'] : []), ...(b.shift ? ['⇧'] : []), label(b.code)];
}

/** Etiqueta legible de un atajo: `Space`, `⇧Space`, `⌘Z`, `Ctrl+Z`, `?`. */
export function formatBinding(
  b: { code: string; shift?: boolean; mod?: boolean },
  isMac: boolean,
  label: (code: string) => string = usLabel,
): string {
  const parts = bindingParts(b, isMac, label);
  const key = parts.pop()!;
  return parts.map((p) => (p === 'Ctrl' ? 'Ctrl+' : p)).join('') + key;
}
