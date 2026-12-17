/** Display de SUBTRACT: curva del filtro LP24 y envolventes de filtro y amplitud. */
import { color } from '../palette';

const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', monospace";
const F_LO = 20;
const F_HI = 20000;

export type SubtractInfo = {
  cutoff: number;
  reso: number;
  /** Nivel actual de la envolvente del filtro (0–1, de la voz más fuerte). */
  envNow: number;
  envAmt: number;
  amp: { attack: number; decay: number; sustain: number; release: number };
  filt: { attack: number; decay: number; sustain: number; release: number };
  colors: { cutoff: string; reso: string; amp: string; filt: string };
};

/** Magnitud (dB) de un LP de 2º orden resonante al cuadrado (24 dB/oct). */
export function lp24Db(f: number, fc: number, reso: number): number {
  const q = 1 / Math.max(0.04, 2 - 1.96 * reso);
  const x = f / fc;
  const mag2 = 1 / ((1 - x * x) ** 2 + (x / q) ** 2);
  return 10 * Math.log10(mag2) * 2;
}

function envPath(
  ctx: CanvasRenderingContext2D,
  e: SubtractInfo['amp'],
  x0: number,
  x1: number,
  y0: number,
  y1: number,
) {
  const hold = Math.max(0.15, (e.attack + e.decay) * 0.4);
  const total = e.attack + e.decay + hold + e.release;
  const X = (t: number) => x0 + (t / total) * (x1 - x0);
  const Y = (v: number) => y1 - v * (y1 - y0);
  ctx.beginPath();
  ctx.moveTo(X(0), Y(0));
  ctx.lineTo(X(e.attack), Y(1));
  for (let i = 1; i <= 20; i++) {
    const x = i / 20;
    ctx.lineTo(X(e.attack + x * e.decay), Y(e.sustain + (1 - e.sustain) * Math.exp(-x * 5)));
  }
  ctx.lineTo(X(e.attack + e.decay + hold), Y(e.sustain));
  for (let i = 1; i <= 20; i++) {
    const x = i / 20;
    ctx.lineTo(X(e.attack + e.decay + hold + x * e.release), Y(e.sustain * Math.exp(-x * 5)));
  }
  ctx.stroke();
}

export function drawSubtract(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: SubtractInfo,
  alpha: number,
): void {
  ctx.globalAlpha = alpha;
  ctx.font = `10px ${MONO}`;
  const x0 = 40;
  const x1 = 380;
  const y0 = 14;
  const y1 = h - 18;
  const X = (f: number) => x0 + (Math.log(f / F_LO) / Math.log(F_HI / F_LO)) * (x1 - x0);
  const Y = (db: number) => y0 + ((18 - db) / 66) * (y1 - y0);
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0 + 0.5, y0);
  ctx.lineTo(x0 + 0.5, y1);
  ctx.lineTo(x1, y1);
  ctx.moveTo(x0, Y(0));
  ctx.lineTo(x1, Y(0));
  ctx.stroke();
  ctx.fillStyle = color.displayInk2;
  ctx.textAlign = 'center';
  for (const [f, label] of [
    [100, '100'],
    [1000, '1k'],
    [10000, '10k'],
  ] as const) {
    ctx.fillText(label, X(f), h - 4);
  }

  // Curva actual (con la envolvente moviendo el cutoff) y la de reposo, punteada.
  const draw = (fc: number, dashed: boolean, c: string) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = dashed ? 1.5 : 2;
    ctx.setLineDash(dashed ? [3, 3] : []);
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const f = F_LO * (F_HI / F_LO) ** (i / 120);
      const y = Math.min(y1, Math.max(y0, Y(lp24Db(f, fc, s.reso))));
      if (i) ctx.lineTo(X(f), y);
      else ctx.moveTo(X(f), y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const moved = Math.min(F_HI, s.cutoff * 2 ** (s.envAmt * 6 * s.envNow));
  if (s.envNow > 0.01 && Math.abs(moved - s.cutoff) > 1) draw(s.cutoff, true, color.displayInk2);
  draw(moved, false, s.colors.cutoff);
  ctx.fillStyle = s.colors.cutoff;
  ctx.textAlign = 'left';
  ctx.fillText(
    `cutoff ${s.cutoff >= 1000 ? `${(s.cutoff / 1000).toFixed(1)} kHz` : `${Math.round(s.cutoff)} Hz`}`,
    x0 + 6,
    y0 + 4,
  );
  ctx.fillStyle = s.colors.reso;
  ctx.fillText(`reso ${Math.round(s.reso * 100)}%`, x0 + 6, y0 + 17);

  // Envolventes.
  const ex0 = 410;
  const ex1 = w - 12;
  ctx.lineWidth = 2;
  ctx.strokeStyle = s.colors.filt;
  envPath(ctx, s.filt, ex0, ex1, y0 + 10, y1);
  ctx.strokeStyle = s.colors.amp;
  envPath(ctx, s.amp, ex0, ex1, y0 + 10, y1);
  ctx.textAlign = 'right';
  ctx.fillStyle = s.colors.amp;
  ctx.fillText('amp', ex1, y0 + 4);
  ctx.fillStyle = s.colors.filt;
  ctx.fillText('filtro', ex1 - 34, y0 + 4);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}
