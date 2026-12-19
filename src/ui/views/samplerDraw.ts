/** Display del sampler (forma de onda con la región) y avisos. */
import { color } from '../palette';

const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', monospace";
const UI = "'Inter Variable', Inter, system-ui, sans-serif";

export type SamplerInfo = {
  peaks: Float32Array | null;
  file: string;
  duration: number;
  sampleRate: number;
  channels: number;
  start: number;
  end: number;
  reverse: boolean;
  label: string;
  colors: { start: string; end: string };
  /** Página CHOP: bordes de las slices en segundos (la preview antes de aplicar). */
  cuts?: number[] | null;
  cutColor?: string;
};

const secs = (s: number) => `${s.toFixed(2)} s`;

export function drawSampler(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: SamplerInfo,
  alpha: number,
): void {
  ctx.globalAlpha = alpha;
  ctx.font = `10px ${MONO}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color.displayInk2;
  if (!s.peaks) {
    ctx.fillText('cargando el sample…', 12, h / 2);
    ctx.globalAlpha = 1;
    return;
  }
  const x0 = 12;
  const x1 = w - 12;
  const mid = h / 2 + 2;
  const amp = h / 2 - 22;
  const n = s.peaks.length;
  const ax = x0 + ((s.reverse ? 100 - s.end : s.start) / 100) * (x1 - x0);
  const bx = x0 + ((s.reverse ? 100 - s.start : s.end) / 100) * (x1 - x0);
  ctx.fillStyle = '#161616';
  ctx.fillRect(ax, 16, bx - ax, h - 32);
  for (let i = 0; i < n; i++) {
    const idx = s.reverse ? n - 1 - i : i;
    const x = x0 + (i / n) * (x1 - x0);
    const a = s.peaks[idx]! * amp;
    if (a < 0.4) continue;
    ctx.fillStyle = x >= ax && x <= bx ? color.displayInk : color.displayLine;
    ctx.fillRect(x, mid - a, Math.max(1, (x1 - x0) / n - 0.5), a * 2);
  }
  for (const [x, c, label, align] of [
    [ax, s.colors.start, secs(((s.reverse ? 100 - s.end : s.start) / 100) * s.duration), 'left'],
    [bx, s.colors.end, secs(((s.reverse ? 100 - s.start : s.end) / 100) * s.duration), 'right'],
  ] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 14);
    ctx.lineTo(x, h - 14);
    ctx.stroke();
    ctx.fillStyle = c;
    ctx.textAlign = align;
    ctx.fillText(label, align === 'left' ? x + 4 : x - 4, h - 4);
  }
  if (s.cuts && s.cuts.length > 1 && s.duration > 0) {
    const X = (t: number) => {
      const pct = (t / s.duration) * 100;
      return x0 + ((s.reverse ? 100 - pct : pct) / 100) * (x1 - x0);
    };
    ctx.strokeStyle = s.cutColor ?? color.orange;
    ctx.fillStyle = s.cutColor ?? color.orange;
    ctx.lineWidth = 1;
    ctx.textAlign = 'left';
    s.cuts.slice(0, -1).forEach((t, i) => {
      const x = Math.round(X(t)) + 0.5;
      ctx.setLineDash(i === 0 ? [] : [3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, 18);
      ctx.lineTo(x, h - 18);
      ctx.stroke();
      ctx.fillText(String(i + 1), x + 3, 26);
    });
    ctx.setLineDash([]);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = color.displayInk2;
  const ch = s.channels === 1 ? 'mono' : 'estéreo';
  ctx.fillText(
    `${s.file} · ${secs(s.duration)} · ${(s.sampleRate / 1000).toFixed(1)} kHz · ${ch}`,
    x0,
    10,
  );
  ctx.textAlign = 'right';
  ctx.fillText(s.label, x1, 10);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}

/** Aviso grande (por ejemplo, un formato que el navegador no lee). */
export function drawNotice(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  body: string,
  alpha: number,
): void {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color.display;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = color.orange;
  ctx.fillRect(12, h / 2 - 22, 4, 40);
  ctx.fillStyle = color.displayInk;
  ctx.font = `600 18px ${UI}`;
  ctx.fillText(title, 28, h / 2 - 4);
  ctx.fillStyle = color.displayInk2;
  ctx.font = `11px ${MONO}`;
  ctx.fillText(body, 28, h / 2 + 16);
  ctx.globalAlpha = 1;
}
