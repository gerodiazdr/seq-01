/** Dibujo de las gráficas de drums en el display (canvas 2D, coordenadas CSS). */
import type { DrumGraph, SpectrumGraph, TimeGraph } from '../../audio/engines/drums/graph';
import { color } from '../palette';

const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', monospace";
const PAD = { left: 40, right: 20, top: 18, bottom: 18 };
const TICKS = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1];

/** Paso de las marcas del eje de tiempo: el más chico que deja ≤ 5 marcas. */
export function timeTickStep(duration: number): number {
  return TICKS.find((s) => duration / s <= 5) ?? 1;
}

export function formatTick(t: number): string {
  if (t === 0) return '0';
  return t >= 1 ? `${t.toFixed(t % 1 ? 2 : 0)} s` : `${Math.round(t * 1000)} ms`;
}

export type ColorOf = (param: string) => string;

export function drawDrumGraph(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  graph: DrumGraph,
  colorOf: ColorOf,
  alpha: number,
): void {
  ctx.globalAlpha = alpha;
  ctx.font = `10px ${MONO}`;
  ctx.textBaseline = 'alphabetic';
  if (graph.kind === 'time') drawTime(ctx, w, h, graph, colorOf);
  else drawSpectrum(ctx, w, h, graph, colorOf);
  ctx.setLineDash([]);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}

function axes(ctx: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number) {
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0 + 0.5, y0);
  ctx.lineTo(x0 + 0.5, y1 + 0.5);
  ctx.lineTo(x1, y1 + 0.5);
  ctx.stroke();
}

function drawTime(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  g: TimeGraph,
  colorOf: ColorOf,
) {
  const x0 = PAD.left;
  const x1 = w - PAD.right;
  const y0 = PAD.top;
  const y1 = h - PAD.bottom;
  const X = (t: number) => x0 + (Math.min(t, g.duration) / g.duration) * (x1 - x0);
  const Y = (v: number) => y1 - v * (y1 - y0);
  axes(ctx, x0, x1, y0 - 6, y1);

  const step = timeTickStep(g.duration);
  ctx.fillStyle = color.displayInk2;
  ctx.textAlign = 'center';
  for (let t = 0; t <= g.duration + 1e-9; t += step) {
    const x = X(t);
    ctx.strokeStyle = color.displayLine;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, y1 - 3);
    ctx.lineTo(x + 0.5, y1 + 3);
    ctx.stroke();
    ctx.fillText(formatTick(t), x, h - 3);
  }

  ctx.textAlign = 'left';
  for (const tr of g.traces) {
    if (tr.points.length < 2) continue;
    const c = colorOf(tr.param);
    ctx.strokeStyle = c;
    ctx.lineWidth = tr.dashed ? 1.5 : 2;
    ctx.setLineDash(tr.dashed ? [4, 4] : []);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    tr.points.forEach(([t, v], i) => (i === 0 ? ctx.moveTo(X(t), Y(v)) : ctx.lineTo(X(t), Y(v))));
    ctx.stroke();
    if (tr.label) {
      const [t, v] = tr.dashed ? tr.points[tr.points.length - 1]! : (tr.points[1] ?? tr.points[0]!);
      ctx.fillStyle = c;
      ctx.textAlign = tr.dashed ? 'right' : 'left';
      ctx.fillText(tr.label, tr.dashed ? X(t) : X(t) + 6, Math.max(y0 + 2, Y(v) - 6));
      ctx.textAlign = 'left';
    }
  }
  ctx.setLineDash([]);

  // Marcadores: en t > 0, línea vertical con etiqueta; en t = 0, etiquetas apiladas arriba a la derecha.
  let chip = 0;
  for (const m of g.markers) {
    const c = colorOf(m.param);
    ctx.fillStyle = c;
    if (m.t <= 0) {
      ctx.textAlign = 'right';
      ctx.fillText(m.label, x1, y0 + 4 + chip * 13);
      ctx.textAlign = 'left';
      chip++;
      continue;
    }
    const x = X(m.t);
    ctx.strokeStyle = c;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y1 - 12);
    ctx.lineTo(x, y1 + 4);
    ctx.stroke();
    const right = x > x1 - 60;
    ctx.textAlign = right ? 'right' : 'left';
    ctx.fillText(m.label, right ? x - 6 : x + 6, y1 - 14);
    ctx.textAlign = 'left';
  }
}

const F_LO = 100;
const F_HI = 20000;

function drawSpectrum(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  g: SpectrumGraph,
  colorOf: ColorOf,
) {
  const x0 = PAD.left;
  const x1 = w - PAD.right;
  const y0 = PAD.top;
  const y1 = h - PAD.bottom;
  const X = (f: number) => x0 + (Math.log(f / F_LO) / Math.log(F_HI / F_LO)) * (x1 - x0);
  axes(ctx, x0, x1, y0 - 6, y1);

  ctx.fillStyle = color.displayInk2;
  ctx.textAlign = 'center';
  for (const [f, label] of [
    [100, '100'],
    [1000, '1k'],
    [10000, '10k'],
    [20000, '20k'],
  ] as const) {
    ctx.fillText(label, X(f), h - 3);
  }

  // Banda que deja pasar el filtrado.
  const bandColor = colorOf(g.band.param);
  const bx0 = X(Math.max(F_LO, g.band.lo));
  const bx1 = X(Math.min(F_HI, g.band.hi));
  ctx.globalAlpha *= 0.18;
  ctx.fillStyle = bandColor;
  ctx.fillRect(bx0, y0, bx1 - bx0, y1 - y0);
  ctx.globalAlpha /= 0.18;
  ctx.strokeStyle = bandColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(bx0, y0);
  ctx.lineTo(bx0, y1);
  ctx.stroke();

  if (g.noise && g.noise.a > 0) {
    ctx.strokeStyle = colorOf(g.noise.param);
    ctx.setLineDash([2, 3]);
    const y = y1 - g.noise.a * 0.5 * (y1 - y0);
    ctx.beginPath();
    ctx.moveTo(bx0, y);
    ctx.lineTo(bx1, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.strokeStyle = colorOf(g.partialParam);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const p of g.partials) {
    if (p.f < F_LO || p.f > F_HI) continue;
    const x = Math.round(X(p.f)) + 0.5;
    ctx.moveTo(x, y1);
    ctx.lineTo(x, y1 - Math.sqrt(p.a) * (y1 - y0) * 0.9);
  }
  ctx.stroke();

  ctx.textAlign = 'right';
  ctx.fillStyle = colorOf(g.decay.param);
  const d = g.decay.ms;
  ctx.fillText(
    `decay ${d >= 1000 ? `${(d / 1000).toFixed(2)} s` : `${Math.round(d)} ms`}`,
    x1,
    y0 + 4,
  );
  ctx.fillStyle = bandColor;
  ctx.fillText(`hp ${(g.band.lo / 1000).toFixed(1)} kHz`, x1, y0 + 17);
}
