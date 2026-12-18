/** Display en modo song: la lista como bloques (ancho = vueltas), las vueltas y lo que suena. */
import { color } from '../palette';

const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', monospace";
const UI = "'Inter Variable', Inter, system-ui, sans-serif";

export type SongBlock = {
  n: number;
  name: string;
  repeats: number;
  state: 'done' | 'cur' | 'next' | '';
};

export type SongInfo = {
  blocks: SongBlock[];
  /** Vuelta que suena dentro del bloque actual (0 = primera). */
  repeat: number;
  active: { color: string; text: string }[];
};

/** Ancho de una vuelta: los bloques entran en el ancho, con un máximo de 41 px. */
export function loopWidth(blocks: readonly SongBlock[], w: number): number {
  const loops = blocks.reduce((n, b) => n + b.repeats, 0);
  if (!loops) return 41;
  return Math.max(6, Math.min(41, (w + 4) / loops));
}

export function drawSong(
  ctx: CanvasRenderingContext2D,
  w: number,
  _h: number,
  s: SongInfo,
  alpha: number,
): void {
  ctx.globalAlpha = alpha;
  ctx.textBaseline = 'alphabetic';
  ctx.font = `10px ${MONO}`;
  ctx.fillStyle = color.displayInk2;
  ctx.textAlign = 'left';
  ctx.fillText('LISTA DE ESCENAS', 0, 9);
  if (!s.blocks.length) {
    ctx.fillText('la lista está vacía: agregá escenas desde la vista SONG', 0, 44);
    ctx.globalAlpha = 1;
    return;
  }
  const U = loopWidth(s.blocks, w);
  const cur = s.blocks.findIndex((b) => b.state === 'cur');
  // Si no entra todo, se corre para que el bloque actual quede a la vista.
  let x0 = 0;
  const total = s.blocks.reduce((n, b) => n + b.repeats, 0) * U - 4;
  if (total > w && cur >= 0) {
    const before = s.blocks.slice(0, cur).reduce((n, b) => n + b.repeats, 0) * U;
    x0 = -Math.min(total - w, Math.max(0, before - w / 3));
  }
  const top = 16;
  let x = x0;
  let loopIndex = 0;
  let curLoop = -1;
  for (const b of s.blocks) {
    const bw = b.repeats * U - 4;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, top, bw, 56);
    ctx.clip();
    ctx.fillStyle =
      b.state === 'cur' ? color.displayInk : b.state === 'done' ? '#1e1e1d' : color.display;
    ctx.fillRect(x, top, bw, 56);
    ctx.strokeStyle =
      b.state === 'next' ? color.orange : b.state === 'cur' ? color.displayInk : '#3a3a38';
    ctx.setLineDash(b.state === 'next' ? [4, 3] : []);
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, top + 0.5, bw - 1, 55);
    ctx.setLineDash([]);
    const fg =
      b.state === 'cur' ? color.display : b.state === 'done' ? color.displayInk2 : color.displayInk;
    ctx.fillStyle = fg;
    ctx.font = `10px ${MONO}`;
    ctx.fillText(String(b.n), x + 8, top + 16);
    ctx.font = `600 13px ${UI}`;
    ctx.fillText(b.name, x + 8, top + 33);
    ctx.font = `10px ${MONO}`;
    const extra =
      b.state === 'cur' ? `  · vuelta ${s.repeat + 1}` : b.state === 'next' ? '  · sigue' : '';
    ctx.fillText(`×${b.repeats}${extra}`, x + 8, top + 50);
    ctx.restore();
    if (b.state === 'cur') {
      curLoop = loopIndex + s.repeat;
      ctx.fillStyle = color.orange;
      ctx.fillRect(x, top + 52, Math.max(4, (s.repeat + 1) * U - 4), 4);
    }
    loopIndex += b.repeats;
    x += bw + 4;
  }
  // Una marca por vuelta: hechas, la actual y las que faltan.
  for (let i = 0; i < loopIndex; i++) {
    const lx = x0 + i * U;
    if (lx + U < 0 || lx > w) continue;
    ctx.fillStyle =
      curLoop < 0
        ? '#2a2a28'
        : i < curLoop
          ? color.displayInk2
          : i === curLoop
            ? color.orange
            : '#2a2a28';
    ctx.fillRect(lx, top + 62, Math.max(2, U - 4), 8);
  }
  // Lo que suena ahora.
  let ax = 0;
  const ay = top + 92;
  ctx.font = `10px ${MONO}`;
  ctx.fillStyle = color.displayInk2;
  ctx.fillText(s.active.length ? 'suenan ahora' : 'no suena ningún grupo', ax, ay);
  ax += ctx.measureText('suenan ahora').width + 14;
  for (const a of s.active) {
    if (ax > w - 40) break;
    ctx.fillStyle = a.color;
    ctx.fillRect(ax, ay - 8, 8, 8);
    ctx.fillStyle = color.displayInk;
    ctx.fillText(a.text, ax + 14, ay);
    ax += 14 + ctx.measureText(a.text).width + 14;
  }
  ctx.globalAlpha = 1;
}
