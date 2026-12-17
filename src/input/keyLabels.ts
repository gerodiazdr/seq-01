/**
 * Etiquetas US por `event.code`. Desde la Fase 7 se reemplazan por las del layout
 * real (`navigator.keyboard.getLayoutMap()`) cuando el navegador lo soporta.
 */
const SPECIAL: Record<string, string> = {
  Space: 'Space',
  Enter: 'Enter',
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

/** Etiqueta legible de un atajo: `Space`, `⇧Space`, `⌘Z`, `?`. */
export function formatBinding(
  b: { code: string; shift?: boolean; mod?: boolean },
  isMac: boolean,
  label: (code: string) => string = usLabel,
): string {
  // `?` es Shift+/ y se lee mejor como tal.
  if (b.shift && !b.mod && b.code === 'Slash') return '?';
  return (b.mod ? (isMac ? '⌘' : 'Ctrl+') : '') + (b.shift ? '⇧' : '') + label(b.code);
}
