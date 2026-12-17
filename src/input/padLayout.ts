/**
 * Grilla 4×4 de la mano izquierda, por posición física (`event.code`).
 * Fila 0 = arriba. El pad 1 es el de abajo a la izquierda.
 */
export const PAD_GRID_CODES = [
  ['Digit1', 'Digit2', 'Digit3', 'Digit4'],
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR'],
  ['KeyA', 'KeyS', 'KeyD', 'KeyF'],
  ['KeyZ', 'KeyX', 'KeyC', 'KeyV'],
] as const;

/** Índice de pad (0–15) para una celda de la grilla visual. */
export function padIndexAt(row: number, col: number): number {
  return (3 - row) * 4 + col;
}

/** Código de tecla del pad (0–15) en modo PAD. */
export function padCode(index: number): string {
  const row = 3 - Math.floor(index / 4);
  return PAD_GRID_CODES[row]![index % 4]!;
}
