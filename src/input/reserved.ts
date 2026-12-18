/**
 * Combinaciones que el editor de atajos no deja asignar (punto de falla 18): las
 * reserva el navegador o el sistema, o usan Alt.
 */
import type { Chord } from './match';

type Combo = { code: string; shift?: boolean };

const digits = Array.from({ length: 9 }, (_, i): Combo => ({ code: `Digit${i + 1}` }));

/** Con Mod (Cmd en Mac, Ctrl en el resto): pestañas, ventanas, salir, recargar, barra. */
const BROWSER_MOD: Combo[] = [
  { code: 'KeyW' },
  { code: 'KeyT' },
  { code: 'KeyN' },
  { code: 'KeyQ' },
  { code: 'KeyL' },
  { code: 'KeyR' },
  { code: 'Tab' },
  { code: 'KeyW', shift: true },
  { code: 'KeyT', shift: true },
  { code: 'KeyN', shift: true },
  { code: 'KeyQ', shift: true },
  { code: 'KeyR', shift: true },
  { code: 'Tab', shift: true },
  ...digits,
];

/** Solo en Mac: ocultar, minimizar, Spotlight y capturas de pantalla. */
const SYSTEM_MOD_MAC: Combo[] = [
  { code: 'KeyH' },
  { code: 'KeyM' },
  { code: 'Space' },
  { code: 'Digit3', shift: true },
  { code: 'Digit4', shift: true },
  { code: 'Digit5', shift: true },
];

/** Sin modificadores: pantalla completa, recargar y herramientas de desarrollo. */
const BROWSER_PLAIN = new Set(['F5', 'F11', 'F12']);

const hit = (list: Combo[], c: Chord) =>
  list.some((x) => x.code === c.code && !!x.shift === c.shift);

/** Teclas que solas no forman un atajo: el editor espera la siguiente. */
export const MODIFIER_CODES = new Set([
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
  'CapsLock',
  'Fn',
  'FnLock',
  'ContextMenu',
]);

/**
 * Por qué no se puede usar una combinación, o null si se puede. `label` arma el
 * texto del atajo para el mensaje (`⌘ W`).
 */
export function reservedReason(c: Chord, isMac: boolean, label: string): string | null {
  if (c.other) {
    return isMac
      ? 'Sin Alt ni Ctrl: en Mac Alt escribe símbolos. Usá ⌘ o ⇧.'
      : 'Sin Alt ni la tecla Windows: abren menús del sistema. Usá Ctrl o ⇧.';
  }
  if (c.mod && hit(BROWSER_MOD, c)) return `${label} la reserva el navegador. Probá otra.`;
  if (c.mod && isMac && hit(SYSTEM_MOD_MAC, c))
    return `${label} la reserva el sistema. Probá otra.`;
  if (!c.mod && BROWSER_PLAIN.has(c.code)) return `${label} la reserva el navegador. Probá otra.`;
  return null;
}
