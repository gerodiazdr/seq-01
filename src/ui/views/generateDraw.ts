/** Display de GENERAR: el círculo euclídeo (un punto por paso, los golpes llenos). */
import { color } from '../palette';

const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', monospace";

export type EuclidInfo = {
  hits: boolean[];
  pulses: number;
  steps: number;
  rotate: number;
  lines: { color: string; text: string }[];
  color: string;
};

export function drawEuclid(
  ctx: CanvasRenderingContext2D,
  _w: number,
  h: number,
  e: EuclidInfo,
  alpha: number,
): void {
  ctx.globalAlpha = alpha;
  const cx = 110;
  const cy = h / 2;
  const r = Math.min(cy - 10, 56);
  const at = (i: number) => {
    const a = -Math.PI / 2 + (i / e.steps) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const;
  };
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  // El polígono de los golpes muestra la forma del ritmo.
  const on = e.hits.flatMap((h, i) => (h ? [i] : []));
  if (on.length > 1) {
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    on.forEach((i, k) => {
      const [x, y] = at(i);
      if (k) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  }
  e.hits.forEach((hit, i) => {
    const [x, y] = at(i);
    ctx.beginPath();
    ctx.arc(x, y, hit ? 5 : 2.5, 0, Math.PI * 2);
    if (hit) {
      ctx.fillStyle = e.color;
      ctx.fill();
    } else {
      ctx.fillStyle = color.displayInk2;
      ctx.fill();
    }
  });
  // Marca del paso 1.
  const [x0, y0] = at(0);
  ctx.strokeStyle = color.displayInk;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x0, y0, 8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = `600 22px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color.displayInk;
  ctx.fillText(`${e.pulses} en ${e.steps}`, 220, 34);
  ctx.font = `10px ${MONO}`;
  e.lines.forEach((l, i) => {
    ctx.fillStyle = l.color;
    ctx.fillText(l.text, 220, 54 + i * 13);
  });
  ctx.fillStyle = color.displayInk2;
  ctx.fillText('Mod ↵ aplica · Esc cancela', 220, h - 4);
  ctx.globalAlpha = 1;
}
