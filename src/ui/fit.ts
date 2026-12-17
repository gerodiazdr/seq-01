export const CANVAS_W = 1440;
export const CANVAS_H = 900;

export type Fit = { scale: number; x: number; y: number };

/** Escala y offset para centrar el lienzo fijo dentro del viewport (D-009). */
export function fitCanvas(viewportW: number, viewportH: number): Fit {
  const scale = Math.max(0.1, Math.min(viewportW / CANVAS_W, viewportH / CANVAS_H));
  return {
    scale,
    x: Math.round((viewportW - CANVAS_W * scale) / 2),
    y: Math.round((viewportH - CANVAS_H * scale) / 2),
  };
}
