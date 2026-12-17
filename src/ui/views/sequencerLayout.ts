/** Geometría de la grilla del secuenciador (medidas del canvas de diseño). */

/** Ancho de la cabecera de fila: índice 24 + nombre 88 + M 18 + S 3+18 + separación 8. */
export const ROW_HEADER_W = 159;
export const CELL_W = 47;
export const CELL_GAP = 4;
/** Separación extra entre tiempos (cada 4 pasos): 10 px en lugar de 4. */
export const BEAT_GAP_EXTRA = 6;

/** X del borde izquierdo de la celda de un paso, desde el inicio de la fila. */
export function cellX(step: number): number {
  return ROW_HEADER_W + step * (CELL_W + CELL_GAP) + Math.floor(step / 4) * BEAT_GAP_EXTRA;
}

/** X de la línea del playhead: centrada en el hueco anterior a la celda. */
export function playheadX(step: number): number {
  return cellX(step) - 3;
}
