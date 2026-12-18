/** Resumen del pattern en el display: los 16 sonidos por los pasos del pattern entero. */
import { color } from '../palette';

const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', monospace";

export type PatternSummary = {
  title: string;
  detail: string;
  /** Nombre corto por fila (16). */
  names: string[];
  /** Velocity máxima por celda de 1/16 (0 = vacía), una fila por sonido. */
  cells: number[][];
  color: string;
};

/** Velocity máxima de cada celda de `step` ticks, por sonido. */
export function patternCells(
  events: readonly { sound: number; tick: number; velocity: number }[],
  lengthTicks: number,
  step = 24,
  sounds = 16,
): number[][] {
  const cols = Math.max(1, Math.round(lengthTicks / step));
  const rows = Array.from({ length: sounds }, () => new Array<number>(cols).fill(0));
  for (const e of events) {
    const row = rows[e.sound];
    if (!row) continue;
    const c = Math.min(cols - 1, Math.max(0, Math.round(e.tick / step)));
    row[c] = Math.max(row[c]!, e.velocity);
  }
  return rows;
}

export function drawPatternSummary(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: PatternSummary,
  alpha: number,
): void {
  ctx.globalAlpha = alpha;
  ctx.font = `10px ${MONO}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = color.displayInk;
  ctx.fillText(s.title, 0, 9);
  ctx.textAlign = 'right';
  ctx.fillStyle = color.displayInk2;
  ctx.fillText(s.detail, w, 9);
  const top = 16;
  const labelW = 76;
  const cols = s.cells[0]?.length ?? 16;
  const rowH = (h - top) / 16;
  const colW = (w - labelW) / cols;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  s.cells.forEach((row, r) => {
    const y = top + r * rowH;
    const used = row.some((v) => v > 0);
    if (used) {
      ctx.fillStyle = color.displayInk2;
      ctx.font = `7px ${MONO}`;
      ctx.fillText(s.names[r] ?? '', 0, y + rowH / 2);
    }
    for (let c = 0; c < cols; c++) {
      const x = labelW + c * colW;
      const v = row[c]!;
      if (v > 0) {
        ctx.globalAlpha = alpha * (0.35 + 0.65 * (v / 127));
        ctx.fillStyle = s.color;
        ctx.fillRect(x + 0.5, y + 1, Math.max(1, colW - 1.5), Math.max(1, rowH - 2));
        ctx.globalAlpha = alpha;
      } else if (c % 4 === 0) {
        ctx.fillStyle = color.displayLine;
        ctx.fillRect(x + colW / 2 - 0.5, y + rowH / 2 - 0.5, 1, 1);
      }
    }
  });
  // Separadores de compás.
  ctx.fillStyle = color.displayLine;
  for (let c = 16; c < cols; c += 16) ctx.fillRect(labelW + c * colW - 0.5, top, 1, h - top);
  ctx.textBaseline = 'alphabetic';
  ctx.globalAlpha = 1;
}
