/**
 * Etiquetas según el layout real del teclado (`navigator.keyboard.getLayoutMap()`,
 * solo en navegadores Chromium). Sin la API quedan las etiquetas US.
 */
import { create } from 'zustand';
import { usLabel } from './keyLabels';

type LayoutMap = ReadonlyMap<string, string>;
type KeyboardApi = {
  getLayoutMap?: () => Promise<LayoutMap>;
  addEventListener?: (type: 'layoutchange', cb: () => void) => void;
};

type LayoutState = { map: LayoutMap | null; name: string };

export const useKeyLayout = create<LayoutState>()(() => ({ map: null, name: 'etiquetas US' }));

/** Teclas cuya etiqueta cambia con el layout (letras, números y signos). */
const PRINTABLE =
  /^(Key[A-Z]|Digit\d|Minus|Equal|Bracket(Left|Right)|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash|IntlBackslash)$/;

export function layoutLabel(code: string, map: LayoutMap | null): string {
  const ch = map && PRINTABLE.test(code) ? map.get(code) : undefined;
  return ch ? ch.toUpperCase() : usLabel(code);
}

/** Nombre aproximado del layout, para mostrar qué etiquetas se están usando. */
export function layoutName(map: LayoutMap | null): string {
  if (!map) return 'etiquetas US';
  const g = (c: string) => map.get(c);
  if (g('Semicolon') === 'ñ')
    return g('Quote') === '{' ? 'Español (Latinoamérica)' : 'Español (España)';
  if (g('KeyQ') === 'a') return 'Francés (AZERTY)';
  if (g('KeyY') === 'z') return 'Alemán (QWERTZ)';
  if (g('Semicolon') === ';' && g('Quote') === "'") return 'Inglés (US)';
  return 'layout del sistema';
}

/** Lee el layout y lo vuelve a leer si cambia. Sin la API no hace nada. */
export async function loadKeyboardLayout(): Promise<void> {
  const kb =
    typeof navigator === 'undefined'
      ? undefined
      : (navigator as { keyboard?: KeyboardApi }).keyboard;
  if (!kb?.getLayoutMap) return;
  const read = async () => {
    try {
      const map = await kb.getLayoutMap!();
      useKeyLayout.setState({ map, name: layoutName(map) });
    } catch {
      // Sin permiso (por ejemplo, dentro de un iframe): quedan las etiquetas US.
    }
  };
  kb.addEventListener?.('layoutchange', () => void read());
  await read();
}

/** Etiqueta de una tecla con el layout actual (fuera de React). */
export function keyLabel(code: string): string {
  return layoutLabel(code, useKeyLayout.getState().map);
}
