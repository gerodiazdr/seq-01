import type { MouseEvent } from 'react';

/**
 * Evita que un click deje el foco en un botón: si no, Space o Enter "re-clickearían"
 * el último botón tocado además de disparar su atajo. El teclado del instrumento
 * pasa por el registro de acciones, no por el foco.
 */
export function noMouseFocus(e: MouseEvent): void {
  e.preventDefault();
}
