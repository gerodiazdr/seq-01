/**
 * Display de efectos (pestaña FX): la cadena del sonido a la izquierda y, a la
 * derecha, la gráfica del objetivo elegido. Las curvas salen de las mismas
 * fórmulas que usan los nodos (spec de Web Audio, IR de la reverb, worklet).
 */
import { DELAY_TIMES, delaySeconds, driveShape, type FxType } from '../../audio/fx/defs';
import { plain, signed } from '../../audio/params';
import { stripFilter } from '../../audio/strip';
import { duckGainAt } from '../../audio/duck';
import { color } from '../palette';

const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', monospace";
const SR = 48000;
const F_LO = 20;
const F_HI = 20000;

export type ChainRow = {
  section: string;
  text: string;
  state: 'on' | 'empty' | 'bypass';
  selected: boolean;
};

export type FxGraph =
  | { kind: 'empty' }
  | {
      kind: 'fx';
      type: FxType;
      params: Record<string, number>;
      bypass: boolean;
      bpm: number;
      /** Envío de este sonido al bus (solo en sends). */
      send?: number;
    }
  | { kind: 'groupMix'; level: number; pan: number }
  | {
      kind: 'strip';
      strip: { filter: number; reso: number; drive: number };
      sendA: number;
      sendB: number;
      pan: number;
      level: number;
    }
  | { kind: 'masterMix'; level: number; ceiling: number }
  | {
      kind: 'duck';
      on: boolean;
      amount: number;
      release: number;
      /** Golpes de la fuente en un compás (0–1). */
      hits: number[];
      /** Largo del compás en segundos. */
      bar: number;
      source: string;
      sourceColor: string;
      /** Reducción que se escucha ahora (dB), con el transporte andando. */
      live: number | null;
      /** Posición dentro del compás (0–1), con el transporte andando. */
      cursor: number | null;
    };

export type FxInfo = {
  title: string;
  chain: ChainRow[];
  graph: FxGraph;
  colorOf: (param: string) => string;
};

// ── Curvas (puras, con tests) ────────────────────────────────────────────────

export type BiquadKind =
  'lowpass' | 'highpass' | 'bandpass' | 'notch' | 'peaking' | 'lowshelf' | 'highshelf';

/**
 * Magnitud (dB) de un BiquadFilterNode en `f`, con las fórmulas de la spec de
 * Web Audio (en lowpass/highpass la Q está en dB; en el resto es lineal).
 */
export function biquadDb(
  kind: BiquadKind,
  f: number,
  f0: number,
  q: number,
  gainDb = 0,
  sr = SR,
): number {
  const w0 = (2 * Math.PI * Math.min(f0, sr * 0.4999)) / sr;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const A = 10 ** (gainDb / 40);
  const aQ = sin / (2 * q);
  const aDb = sin / (2 * 10 ** (q / 20));
  const k = 2 * Math.sqrt(A) * (sin / 2) * Math.SQRT2;
  let b: [number, number, number];
  let a: [number, number, number];
  switch (kind) {
    case 'lowpass':
      b = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
      a = [1 + aDb, -2 * cos, 1 - aDb];
      break;
    case 'highpass':
      b = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
      a = [1 + aDb, -2 * cos, 1 - aDb];
      break;
    case 'bandpass':
      b = [aQ, 0, -aQ];
      a = [1 + aQ, -2 * cos, 1 - aQ];
      break;
    case 'notch':
      b = [1, -2 * cos, 1];
      a = [1 + aQ, -2 * cos, 1 - aQ];
      break;
    case 'peaking':
      b = [1 + aQ * A, -2 * cos, 1 - aQ * A];
      a = [1 + aQ / A, -2 * cos, 1 - aQ / A];
      break;
    case 'lowshelf':
      b = [
        A * (A + 1 - (A - 1) * cos + k),
        2 * A * (A - 1 - (A + 1) * cos),
        A * (A + 1 - (A - 1) * cos - k),
      ];
      a = [A + 1 + (A - 1) * cos + k, -2 * (A - 1 + (A + 1) * cos), A + 1 + (A - 1) * cos - k];
      break;
    case 'highshelf':
      b = [
        A * (A + 1 + (A - 1) * cos + k),
        -2 * A * (A - 1 + (A + 1) * cos),
        A * (A + 1 + (A - 1) * cos - k),
      ];
      a = [A + 1 - (A - 1) * cos + k, 2 * (A - 1 - (A + 1) * cos), A + 1 - (A - 1) * cos - k];
      break;
  }
  const w = (2 * Math.PI * f) / sr;
  const c1 = Math.cos(w);
  const s1 = Math.sin(w);
  const c2 = Math.cos(2 * w);
  const s2 = Math.sin(2 * w);
  const nr = b[0] + b[1] * c1 + b[2] * c2;
  const ni = -(b[1] * s1 + b[2] * s2);
  const dr = a[0] + a[1] * c1 + a[2] * c2;
  const di = -(a[1] * s1 + a[2] * s2);
  return 10 * Math.log10(Math.max(1e-12, (nr * nr + ni * ni) / (dr * dr + di * di)));
}

const FILTER_KINDS: BiquadKind[] = ['lowpass', 'highpass', 'bandpass', 'notch'];

/** Respuesta del efecto filter (misma Q que en `filterFx`). */
export function filterDb(f: number, type: number, cutoff: number, reso: number): number {
  const kind = FILTER_KINDS[Math.round(type)] ?? 'lowpass';
  return biquadDb(kind, f, cutoff, 0.5 + (reso / 100) * 17);
}

/** Respuesta del EQ3 (bandas fijas de `eq3Fx`). */
export function eq3Db(f: number, low: number, mid: number, midFreq: number, high: number): number {
  return (
    biquadDb('lowshelf', f, 200, 1, low) +
    biquadDb('peaking', f, midFreq, 0.9, mid) +
    biquadDb('highshelf', f, 5000, 1, high)
  );
}

/** Curva estática de un compresor con rodilla suave (dB de entrada → dB de salida). */
export function compOut(
  x: number,
  threshold: number,
  ratio: number,
  knee: number,
  makeup = 0,
): number {
  const d = x - threshold;
  let y: number;
  if (2 * d < -knee) y = x;
  else if (knee > 0 && 2 * Math.abs(d) <= knee)
    y = x + ((1 / ratio - 1) * (d + knee / 2) ** 2) / (2 * knee);
  else y = threshold + d / ratio;
  return y + makeup;
}

export type Tap = { t: number; gain: number; side: 'L' | 'R' | 'C' };

/** Repeticiones del delay hasta −40 dB o `maxTime` (en ping-pong alternan L y R). */
export function delayTaps(
  time: number,
  feedback: number,
  pingpong: boolean,
  maxTime: number,
): Tap[] {
  const taps: Tap[] = [];
  let gain = 1;
  for (let n = 1; n * time <= maxTime && gain >= 0.01 && n <= 64; n++) {
    taps.push({ t: n * time, gain, side: pingpong ? (n % 2 ? 'L' : 'R') : 'C' });
    gain *= feedback;
    if (feedback <= 0) break;
  }
  return taps;
}

/** Salida del crusher para una entrada continua: retención a `rate` y cuantización a `bits`. */
export function crushAt(signal: (t: number) => number, t: number, bits: number, rate: number) {
  const held = signal(Math.floor(t * rate) / rate);
  const half = 2 ** (Math.round(bits) - 1);
  return Math.round(held * half) / half;
}

// ── Dibujo ───────────────────────────────────────────────────────────────────

const CHAIN_W = 208;
const ROW_H = 15;

function drawChain(ctx: CanvasRenderingContext2D, info: FxInfo) {
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = color.displayInk2;
  ctx.fillText(info.title, 0, 7);
  info.chain.forEach((r, i) => {
    const y = 16 + i * ROW_H;
    ctx.fillStyle = color.displayInk2;
    ctx.fillText(r.section, 0, y + ROW_H / 2);
    const x = 52;
    const bw = CHAIN_W - x;
    if (r.selected) {
      ctx.fillStyle = color.displayInk;
      ctx.fillRect(x, y + 1, bw, ROW_H - 2);
    } else {
      ctx.strokeStyle = color.displayLine;
      ctx.lineWidth = 1;
      ctx.setLineDash(r.state === 'empty' ? [3, 2] : []);
      ctx.strokeRect(x + 0.5, y + 1.5, bw - 1, ROW_H - 3);
      ctx.setLineDash([]);
    }
    ctx.fillStyle = r.selected
      ? color.display
      : r.state === 'on'
        ? color.displayInk
        : color.displayInk2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, bw - 4, ROW_H);
    ctx.clip();
    ctx.fillText(r.text, x + 5, y + ROW_H / 2);
    ctx.restore();
  });
  ctx.strokeStyle = color.displayLine;
  ctx.beginPath();
  ctx.moveTo(CHAIN_W + 7.5, 0);
  ctx.lineTo(CHAIN_W + 7.5, 136);
  ctx.stroke();
  ctx.textBaseline = 'alphabetic';
}

type Box = { x0: number; x1: number; y0: number; y1: number };

function axisLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  align: CanvasTextAlign,
) {
  ctx.fillStyle = color.displayInk2;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

function fmtHz(f: number): string {
  return f >= 1000 ? `${(f / 1000).toFixed(f >= 10000 ? 0 : 1)}k` : `${Math.round(f)}`;
}

/** Ejes de frecuencia (log) y una curva en dB. */
function drawResponse(
  ctx: CanvasRenderingContext2D,
  b: Box,
  h: number,
  range: [number, number],
  curve: (f: number) => number,
  stroke: string,
) {
  const X = (f: number) => b.x0 + (Math.log(f / F_LO) / Math.log(F_HI / F_LO)) * (b.x1 - b.x0);
  const Y = (db: number) => b.y0 + ((range[1] - db) / (range[1] - range[0])) * (b.y1 - b.y0);
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(b.x0, Y(0) + 0.5);
  ctx.lineTo(b.x1, Y(0) + 0.5);
  ctx.moveTo(b.x0, b.y1 + 0.5);
  ctx.lineTo(b.x1, b.y1 + 0.5);
  ctx.stroke();
  for (const f of [100, 1000, 10000]) axisLabel(ctx, fmtHz(f), X(f), h - 3, 'center');
  axisLabel(ctx, `${range[1] > 0 ? '+' : ''}${range[1]}`, b.x0 - 4, b.y0 + 8, 'right');
  axisLabel(ctx, '0', b.x0 - 4, Y(0) + 3, 'right');
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 160; i++) {
    const f = F_LO * (F_HI / F_LO) ** (i / 160);
    const y = Math.min(b.y1, Math.max(b.y0, Y(curve(f))));
    if (i) ctx.lineTo(X(f), y);
    else ctx.moveTo(X(f), y);
  }
  ctx.stroke();
  return { X, Y };
}

function drawFilter(
  ctx: CanvasRenderingContext2D,
  b: Box,
  h: number,
  p: Record<string, number>,
  c: FxInfo['colorOf'],
) {
  const { X, Y } = drawResponse(
    ctx,
    b,
    h,
    [-36, 24],
    (f) => filterDb(f, p.type!, p.cutoff!, p.reso!),
    c('cutoff'),
  );
  const x = X(p.cutoff!);
  ctx.strokeStyle = c('cutoff');
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(x, Y(0));
  ctx.lineTo(x, b.y1);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = c('cutoff');
  ctx.textAlign = 'left';
  ctx.fillText(
    `${['LP', 'HP', 'BP', 'NOTCH'][Math.round(p.type!)] ?? 'LP'} ${fmtHz(p.cutoff!)} Hz`,
    b.x0 + 6,
    b.y0 + 8,
  );
  ctx.fillStyle = c('reso');
  ctx.fillText(`reso ${Math.round(p.reso!)}%`, b.x0 + 6, b.y0 + 21);
  if (p.drive! > 0) {
    ctx.fillStyle = c('drive');
    ctx.fillText(`drive ${Math.round(p.drive!)}%`, b.x0 + 6, b.y0 + 34);
  }
}

function drawEq3(
  ctx: CanvasRenderingContext2D,
  b: Box,
  h: number,
  p: Record<string, number>,
  c: FxInfo['colorOf'],
) {
  const { X, Y } = drawResponse(
    ctx,
    b,
    h,
    [-18, 18],
    (f) => eq3Db(f, p.low!, p.mid!, p.midFreq!, p.high!),
    color.displayInk,
  );
  const dot = (f: number, db: number, col: string) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(X(f), Y(db), 3.5, 0, Math.PI * 2);
    ctx.fill();
  };
  dot(200, p.low! / 2, c('low'));
  dot(p.midFreq!, p.mid!, c('mid'));
  dot(5000, p.high! / 2, c('high'));
}

/** Curva de transferencia (entrada → salida) en un cuadrado. */
function drawTransfer(
  ctx: CanvasRenderingContext2D,
  b: Box,
  curve: (x: number) => number,
  stroke: string,
  range: [number, number] = [-1, 1],
  labels?: [string, string],
) {
  const side = b.y1 - b.y0;
  const x0 = b.x0;
  const X = (v: number) => x0 + ((v - range[0]) / (range[1] - range[0])) * side;
  const Y = (v: number) => b.y1 - ((v - range[0]) / (range[1] - range[0])) * side;
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + 0.5, b.y0 + 0.5, side, side);
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(X(range[0]), Y(range[0]));
  ctx.lineTo(X(range[1]), Y(range[1]));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 120; i++) {
    const v = range[0] + ((range[1] - range[0]) * i) / 120;
    const y = Math.min(b.y1, Math.max(b.y0, Y(curve(v))));
    if (i) ctx.lineTo(X(v), y);
    else ctx.moveTo(X(v), y);
  }
  ctx.stroke();
  if (labels) {
    axisLabel(ctx, labels[0], x0, b.y1 + 13, 'left');
    axisLabel(ctx, labels[1], x0 + side, b.y1 + 13, 'right');
  }
  return { X, Y, right: x0 + side };
}

function drawDrive(
  ctx: CanvasRenderingContext2D,
  b: Box,
  p: Record<string, number>,
  c: FxInfo['colorOf'],
) {
  const shape = driveShape(Math.round(p.mode!), p.amount! / 100);
  const n = shape.length - 1;
  const at = (x: number) => shape[Math.round(((x + 1) / 2) * n)]!;
  const box = { ...b, y1: b.y1 - 6 };
  const { right } = drawTransfer(ctx, box, at, c('amount'), [-1, 1], ['entrada', '']);
  ctx.textAlign = 'left';
  ctx.fillStyle = c('mode');
  ctx.fillText(['soft', 'hard', 'fold'][Math.round(p.mode!)] ?? 'soft', right + 16, b.y0 + 8);
  ctx.fillStyle = c('amount');
  ctx.fillText(`amount ${Math.round(p.amount!)}%`, right + 16, b.y0 + 22);
  ctx.fillStyle = c('tone');
  ctx.fillText(`tone ${fmtHz(p.tone!)} Hz`, right + 16, b.y0 + 36);
  ctx.fillStyle = c('mix');
  ctx.fillText(`mix ${Math.round(p.mix!)}%`, right + 16, b.y0 + 50);
  // Una onda senoidal antes y después, para ver la saturación.
  const sx0 = right + 16;
  const sx1 = b.x1;
  const mid = b.y0 + 92;
  const amp = 22;
  ctx.lineWidth = 1.5;
  for (const [col, fn] of [
    [color.displayLine, (v: number) => v],
    [c('amount'), at],
  ] as const) {
    ctx.strokeStyle = col;
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const v = Math.sin((i / 80) * Math.PI * 4) * 0.9;
      const y = mid - fn(v) * amp;
      if (i) ctx.lineTo(sx0 + ((sx1 - sx0) * i) / 80, y);
      else ctx.moveTo(sx0, y);
    }
    ctx.stroke();
  }
}

function drawCrusher(
  ctx: CanvasRenderingContext2D,
  b: Box,
  h: number,
  p: Record<string, number>,
  c: FxInfo['colorOf'],
) {
  const span = 0.003;
  const sig = (t: number) => Math.sin(2 * Math.PI * 500 * t) * 0.9;
  const mid = (b.y0 + b.y1) / 2;
  const amp = (b.y1 - b.y0) / 2 - 4;
  const X = (t: number) => b.x0 + (t / span) * (b.x1 - b.x0);
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(b.x0, mid + 0.5);
  ctx.lineTo(b.x1, mid + 0.5);
  ctx.stroke();
  ctx.strokeStyle = color.displayInk2;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  for (let i = 0; i <= 120; i++) {
    const t = (span * i) / 120;
    if (i) ctx.lineTo(X(t), mid - sig(t) * amp);
    else ctx.moveTo(X(t), mid - sig(t) * amp);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = c('bits');
  ctx.lineWidth = 2;
  ctx.beginPath();
  const px = b.x1 - b.x0;
  let prev = NaN;
  for (let i = 0; i <= px; i++) {
    const t = (span * i) / px;
    const y = mid - crushAt(sig, t, p.bits!, p.rate!) * amp;
    if (i === 0) ctx.moveTo(X(t), y);
    else if (y !== prev) {
      ctx.lineTo(X(t), prev);
      ctx.lineTo(X(t), y);
    }
    prev = y;
  }
  ctx.lineTo(b.x1, prev);
  ctx.stroke();
  axisLabel(ctx, '0', b.x0, h - 3, 'left');
  axisLabel(ctx, '3 ms', b.x1, h - 3, 'right');
  ctx.textAlign = 'left';
  ctx.fillStyle = c('bits');
  ctx.fillText(`${Math.round(p.bits!)} bits`, b.x0 + 4, b.y0 + 8);
  ctx.fillStyle = c('rate');
  ctx.fillText(`${(p.rate! / 1000).toFixed(1)} kHz`, b.x0 + 4, b.y0 + 21);
}

function drawDelay(
  ctx: CanvasRenderingContext2D,
  b: Box,
  h: number,
  p: Record<string, number>,
  bpm: number,
  c: FxInfo['colorOf'],
) {
  const time = delaySeconds(p.time!, bpm);
  const pp = p.pingpong! >= 0.5;
  const span = Math.max(1, Math.min(8, Math.ceil(time * 8)));
  const taps = delayTaps(time, p.feedback! / 100, pp, span);
  const X = (t: number) => b.x0 + (t / span) * (b.x1 - b.x0);
  const mid = (b.y0 + b.y1) / 2;
  const amp = (b.y1 - b.y0) / 2;
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(b.x0, mid + 0.5);
  ctx.lineTo(b.x1, mid + 0.5);
  ctx.stroke();
  for (let s = 0; s <= span; s++) {
    axisLabel(ctx, `${s} s`, X(s), h - 3, s === 0 ? 'left' : s === span ? 'right' : 'center');
  }
  axisLabel(ctx, 'L', b.x0 - 6, b.y0 + 8, 'right');
  axisLabel(ctx, 'R', b.x0 - 6, b.y1, 'right');
  ctx.strokeStyle = color.displayInk2;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(X(0) + 1, mid - amp);
  ctx.lineTo(X(0) + 1, mid + amp);
  ctx.stroke();
  // Altura en dB (de 0 a −40), para que se lean las colas largas.
  const H = (g: number) => Math.max(0, 1 + (20 * Math.log10(g)) / 40) * amp;
  ctx.strokeStyle = c('time');
  for (const tap of taps) {
    const x = Math.round(X(tap.t)) + 0.5;
    const hh = H(tap.gain);
    ctx.beginPath();
    ctx.moveTo(x, tap.side === 'R' ? mid : mid - hh);
    ctx.lineTo(x, tap.side === 'L' ? mid : mid + hh);
    ctx.stroke();
  }
  ctx.strokeStyle = c('feedback');
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  taps.forEach((tap, i) => {
    const y = mid - H(tap.gain) - 3;
    if (i) ctx.lineTo(X(tap.t), y);
    else ctx.moveTo(X(tap.t), y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = 'right';
  ctx.fillStyle = c('time');
  ctx.fillText(
    `${DELAY_TIMES[Math.round(p.time!)] ?? ''} · ${Math.round(time * 1000)} ms`,
    b.x1,
    b.y0 + 8,
  );
  ctx.fillStyle = c('pingpong');
  ctx.fillText(pp ? 'ping-pong' : 'mono', b.x1, b.y0 + 21);
}

/** Pseudoaleatorio estable para la textura de la cola (no cambia entre frames). */
function rnd(i: number): number {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function drawReverb(
  ctx: CanvasRenderingContext2D,
  b: Box,
  h: number,
  p: Record<string, number>,
  c: FxInfo['colorOf'],
) {
  const decay = p.decay! / 1000;
  const pre = p.predelay! / 1000;
  const span = Math.max(1, Math.ceil((pre + decay) * 1.15));
  const x0 = b.x0 + 12;
  const X = (t: number) => x0 + (t / span) * (b.x1 - x0);
  const top = b.y0 + 26;
  const Hh = b.y1 - top;
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0, b.y1 + 0.5);
  ctx.lineTo(b.x1, b.y1 + 0.5);
  ctx.stroke();
  const step = span <= 3 ? 1 : span <= 6 ? 2 : 3;
  for (let s = 0; s <= span; s += step) {
    axisLabel(ctx, `${s === 0 ? '0' : `${s} s`}`, X(s), h - 3, s === 0 ? 'center' : 'center');
  }
  // Seco.
  ctx.strokeStyle = color.displayInk2;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(b.x0 + 1, b.y1);
  ctx.lineTo(b.x0 + 1, top);
  ctx.stroke();
  axisLabel(ctx, 'dry', b.x0 + 1, top - 3, 'center');
  // Cola: envolvente de la IR en dB (−60 en `decay`), con la subida de `size`.
  const fade = 0.002 + (p.size! / 100) * 0.025;
  const H = (t: number) => Math.max(0, 1 - t / decay) * Math.min(1, t / fade);
  ctx.strokeStyle = color.displayInk;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0, x = X(pre) + 2; x <= b.x1; i++, x += 3) {
    const t = ((x - x0) / (b.x1 - x0)) * span - pre;
    const hh = Hh * 0.92 * H(t) * (0.5 + 0.5 * rnd(i));
    if (hh < 1) continue;
    ctx.moveTo(x, b.y1);
    ctx.lineTo(x, b.y1 - hh);
  }
  ctx.stroke();
  // Primeras reflexiones: más separadas con más size.
  ctx.strokeStyle = c('size');
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const x = X(pre + fade * (0.15 + i * 0.17)) + i * (1 + (p.size! / 100) * 3);
    ctx.moveTo(x, b.y1);
    ctx.lineTo(x, b.y1 - Hh * (0.45 + 0.35 * rnd(i + 100)));
  }
  ctx.stroke();
  // Decay (agudos y graves) y damp (los agudos caen antes).
  const env = (t60: number, col: string) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(X(pre), top);
    ctx.lineTo(X(pre + t60), b.y1);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  env(decay, c('decay'));
  env(decay * Math.max(0.1, 1 - (p.damp! / 100) * 0.9), c('damp'));
  ctx.fillStyle = color.displayInk;
  ctx.textAlign = 'left';
  ctx.fillText(`${decay.toFixed(1)} s`, Math.min(X(pre + decay) + 4, b.x1 - 30), b.y1 - 4);
  // Predelay.
  ctx.strokeStyle = c('predelay');
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(b.x0 + 1, b.y0 + 3);
  ctx.lineTo(Math.max(b.x0 + 4, X(pre)), b.y0 + 3);
  ctx.moveTo(b.x0 + 1, b.y0);
  ctx.lineTo(b.x0 + 1, b.y0 + 6);
  ctx.moveTo(Math.max(b.x0 + 4, X(pre)), b.y0);
  ctx.lineTo(Math.max(b.x0 + 4, X(pre)), b.y0 + 6);
  ctx.stroke();
  ctx.fillStyle = c('predelay');
  ctx.fillText(`predelay ${Math.round(p.predelay!)} ms`, Math.max(b.x0 + 4, X(pre)) + 6, b.y0 + 7);
}

function drawChorus(
  ctx: CanvasRenderingContext2D,
  b: Box,
  h: number,
  p: Record<string, number>,
  c: FxInfo['colorOf'],
) {
  const span = 2 / p.rate!;
  const depth = (p.depth! / 100) * 6;
  const X = (t: number) => b.x0 + (t / span) * (b.x1 - b.x0);
  const Y = (ms: number) => b.y0 + ((18 - ms) / 12) * (b.y1 - b.y0);
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(b.x0, Y(12) + 0.5);
  ctx.lineTo(b.x1, Y(12) + 0.5);
  ctx.stroke();
  axisLabel(ctx, '18', b.x0 - 4, Y(18) + 8, 'right');
  axisLabel(ctx, '12', b.x0 - 4, Y(12) + 3, 'right');
  axisLabel(ctx, '6 ms', b.x0 - 4, Y(6), 'right');
  axisLabel(ctx, '0', b.x0, h - 3, 'left');
  axisLabel(
    ctx,
    `${span >= 1 ? `${span.toFixed(1)} s` : `${Math.round(span * 1000)} ms`}`,
    b.x1,
    h - 3,
    'right',
  );
  ctx.lineWidth = 2;
  for (const [sign, col] of [
    [1, c('rate')],
    [-1, c('depth')],
  ] as const) {
    ctx.strokeStyle = col;
    ctx.beginPath();
    for (let i = 0; i <= 160; i++) {
      const t = (span * i) / 160;
      const y = Y(12 + sign * depth * Math.sin(2 * Math.PI * p.rate! * t));
      if (i) ctx.lineTo(X(t), y);
      else ctx.moveTo(X(t), y);
    }
    ctx.stroke();
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = c('rate');
  ctx.fillText('L', b.x1, b.y0 + 8);
  ctx.fillStyle = c('depth');
  ctx.fillText('R (contrafase)', b.x1 - 14, b.y0 + 8);
}

function drawComp(
  ctx: CanvasRenderingContext2D,
  b: Box,
  p: Record<string, number>,
  c: FxInfo['colorOf'],
) {
  const box = { ...b, y1: b.y1 - 6 };
  const { X, right } = drawTransfer(
    ctx,
    box,
    (x) => compOut(x, p.threshold!, p.ratio!, 6, p.makeup!),
    c('ratio'),
    [-60, 0],
    ['−60 dB', '0'],
  );
  ctx.strokeStyle = c('threshold');
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(X(p.threshold!), box.y0);
  ctx.lineTo(X(p.threshold!), box.y1);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = 'left';
  const lines: [string, string][] = [
    ['threshold', `threshold ${plain(p.threshold!, 0)} dB`],
    ['ratio', `ratio ${p.ratio!.toFixed(1)}:1`],
    ['attack', `attack ${p.attack! < 10 ? p.attack!.toFixed(1) : Math.round(p.attack!)} ms`],
    ['release', `release ${Math.round(p.release!)} ms`],
    ['makeup', `makeup ${signed(p.makeup!, 1)} dB`],
  ];
  lines.forEach(([id, text], i) => {
    ctx.fillStyle = c(id);
    ctx.fillText(text, right + 16, b.y0 + 8 + i * 14);
  });
}

/** Tira fija: la curva del filtro de un knob y, al costado, drive, envíos, paneo y nivel. */
function drawStrip(
  ctx: CanvasRenderingContext2D,
  b: Box,
  h: number,
  g: Extract<FxGraph, { kind: 'strip' }>,
  c: FxInfo['colorOf'],
) {
  const f = stripFilter(g.strip.filter, g.strip.reso);
  const box = { ...b, x1: b.x1 - 132 };
  const { X } = drawResponse(
    ctx,
    box,
    h,
    [-36, 24],
    (hz) => biquadDb('lowpass', hz, f.lp, f.lpQ) + biquadDb('highpass', hz, f.hp, f.hpQ),
    c('filter'),
  );
  ctx.textAlign = 'left';
  ctx.fillStyle = c('filter');
  const off = Math.abs(g.strip.filter) < 0.005;
  ctx.fillText(
    off ? 'filtro apagado' : g.strip.filter < 0 ? 'lowpass' : 'highpass',
    box.x0 + 6,
    box.y0 + 8,
  );
  if (!off) {
    const cut = g.strip.filter < 0 ? f.lp : f.hp;
    ctx.strokeStyle = c('filter');
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(X(cut), box.y0 + 12);
    ctx.lineTo(X(cut), box.y1);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = c('reso');
    ctx.fillText(`reso ${Math.round(g.strip.reso)}%`, box.x0 + 6, box.y0 + 21);
  }
  const x = box.x1 + 16;
  const lines: [string, string][] = [
    ['drive', g.strip.drive > 0 ? `drive ${Math.round(g.strip.drive)}%` : 'drive off'],
    ['sendA', `send A ${Math.round(g.sendA)}%`],
    ['sendB', `send B ${Math.round(g.sendB)}%`],
    [
      'pan',
      `pan ${g.pan === 0 ? 'C' : g.pan < 0 ? `L${-Math.round(g.pan)}` : `R${Math.round(g.pan)}`}`,
    ],
    ['level', `level ${plain(g.level)} dB`],
  ];
  lines.forEach(([id, text], i) => {
    ctx.fillStyle = c(id);
    ctx.fillText(text, x, b.y0 + 8 + i * 16);
  });
}

/** Ganancia del ducking (dB) a lo largo de un compás que se repite. */
export function duckCurve(
  hits: readonly number[],
  bar: number,
  amount: number,
  release: number,
  n: number,
): number[] {
  // Los golpes del final del compás anterior siguen bajando el principio de este.
  const secs = [...hits.map((h) => (h - 1) * bar), ...hits.map((h) => h * bar)];
  return Array.from({ length: n }, (_, i) => {
    const g = duckGainAt(secs, amount, release, (i / (n - 1)) * bar);
    return 20 * Math.log10(g);
  });
}

/** Ducking: la curva de ganancia en un compás, los golpes de la fuente y la reducción en vivo. */
function drawDuck(
  ctx: CanvasRenderingContext2D,
  b: Box,
  g: Extract<FxGraph, { kind: 'duck' }>,
  c: FxInfo['colorOf'],
) {
  const box = { x0: b.x0, x1: b.x1 - 132, y0: b.y0 + 14, y1: b.y1 - 14 };
  const X = (f: number) => box.x0 + f * (box.x1 - box.x0);
  const Y = (db: number) => box.y0 + (Math.min(24, Math.max(0, -db)) / 24) * (box.y1 - box.y0);
  ctx.lineWidth = 1;
  ctx.strokeStyle = color.displayLine;
  ctx.beginPath();
  for (const db of [0, -12, -24]) {
    ctx.moveTo(box.x0, Math.round(Y(db)) + 0.5);
    ctx.lineTo(box.x1, Math.round(Y(db)) + 0.5);
  }
  ctx.stroke();
  ctx.setLineDash([1, 3]);
  ctx.beginPath();
  for (let beat = 1; beat < 4; beat++) {
    ctx.moveTo(Math.round(X(beat / 4)) + 0.5, box.y0);
    ctx.lineTo(Math.round(X(beat / 4)) + 0.5, box.y1);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  for (const db of [0, -12, -24]) axisLabel(ctx, plain(db, 0), box.x0 - 4, Y(db) + 3, 'right');
  for (let beat = 0; beat < 4; beat++)
    axisLabel(ctx, String(beat + 1), X(beat / 4) + 3, box.y1 + 11, 'left');

  // Golpes de la fuente, abajo, con el color de su grupo.
  ctx.fillStyle = g.sourceColor;
  for (const h of g.hits) ctx.fillRect(Math.round(X(h)) - 1, box.y1 - 7, 2, 7);

  const curve = duckCurve(g.hits, g.bar, g.amount, g.release, 241);
  ctx.globalAlpha *= g.on ? 1 : 0.4;
  ctx.strokeStyle = c('amount');
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  curve.forEach((db, i) => {
    const x = X(i / (curve.length - 1));
    if (i === 0) ctx.moveTo(x, Y(db));
    else ctx.lineTo(x, Y(db));
  });
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(box.x0, Y(g.amount));
  ctx.lineTo(box.x1, Y(g.amount));
  ctx.stroke();
  ctx.setLineDash([]);
  // El release, desde el primer golpe.
  const first = g.hits[0];
  if (first !== undefined) {
    const x0 = X(first);
    const x1 = X(Math.min(1, first + g.release / 1000 / g.bar));
    const y = Math.min(box.y1 - 12, Y(g.amount) + 8);
    ctx.strokeStyle = c('release');
    ctx.beginPath();
    ctx.moveTo(x0, y + 0.5);
    ctx.lineTo(x1, y + 0.5);
    ctx.moveTo(x1 + 0.5, y - 3);
    ctx.lineTo(x1 + 0.5, y + 4);
    ctx.stroke();
  }
  ctx.globalAlpha /= g.on ? 1 : 0.4;

  if (g.cursor !== null) {
    ctx.strokeStyle = color.displayInk;
    ctx.globalAlpha *= 0.5;
    ctx.beginPath();
    ctx.moveTo(Math.round(X(g.cursor)) + 0.5, box.y0);
    ctx.lineTo(Math.round(X(g.cursor)) + 0.5, box.y1);
    ctx.stroke();
    ctx.globalAlpha *= 2;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = color.displayInk2;
  // Entre −12 y −24 dB, lejos de la curva y de la línea de amount (que no baja de −24).
  const msgY = Y(g.amount < -15 ? -6 : -19);
  if (!g.hits.length)
    ctx.fillText('la fuente no suena en este pattern', (box.x0 + box.x1) / 2, msgY);
  else if (!g.on)
    ctx.fillText('apagado · cualquier encoder lo prende', (box.x0 + box.x1) / 2, msgY);

  const x = box.x1 + 16;
  ctx.textAlign = 'left';
  const lines: [string, string][] = [
    ['on', g.on ? 'duck on' : 'duck off'],
    ['sound', `← ${g.source}`],
    ['amount', `amount ${plain(g.amount)} dB`],
    ['release', `release ${Math.round(g.release)} ms`],
  ];
  lines.forEach(([id, text], i) => {
    ctx.fillStyle = c(id);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, b.y0, b.x1 - x, b.y1 - b.y0);
    ctx.clip();
    ctx.fillText(text, x, b.y0 + 8 + i * 16);
    ctx.restore();
  });
  // Reducción en vivo: una barra que baja desde 0 dB.
  if (g.live !== null) {
    const top = b.y0 + 76;
    const hBar = b.y1 - top;
    const fill = (Math.min(24, -g.live) / 24) * hBar;
    ctx.strokeStyle = color.displayLine;
    ctx.strokeRect(x + 0.5, top + 0.5, 8, hBar);
    ctx.fillStyle = c('amount');
    ctx.fillRect(x + 1, top + 1, 7, Math.max(0, fill - 1));
    ctx.fillStyle = color.displayInk;
    ctx.fillText(`ahora ${plain(g.live)} dB`, x + 16, top + 8);
  }
}

function drawGroupMix(ctx: CanvasRenderingContext2D, b: Box, level: number, pan: number) {
  const X = (db: number) => b.x0 + ((db + 60) / 66) * (b.x1 - b.x0);
  const y = b.y0 + 30;
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.strokeRect(b.x0 + 0.5, y + 0.5, b.x1 - b.x0, 14);
  ctx.fillStyle = color.orange;
  ctx.fillRect(b.x0 + 1, y + 1, Math.max(0, X(level) - b.x0 - 1), 13);
  for (const db of [-48, -24, -12, -6, 0, 6]) axisLabel(ctx, plain(db, 0), X(db), y + 28, 'center');
  ctx.textAlign = 'left';
  ctx.fillStyle = color.orange;
  ctx.fillText(`level ${plain(level)} dB`, b.x0, y - 8);
  const py = b.y0 + 90;
  const mid = (b.x0 + b.x1) / 2;
  const half = (b.x1 - b.x0) / 2;
  ctx.strokeStyle = color.displayLine;
  ctx.beginPath();
  ctx.moveTo(b.x0, py + 0.5);
  ctx.lineTo(b.x1, py + 0.5);
  ctx.moveTo(mid + 0.5, py - 6);
  ctx.lineTo(mid + 0.5, py + 6);
  ctx.stroke();
  ctx.fillStyle = color.blue;
  ctx.fillRect(mid + (pan / 50) * half - 2, py - 7, 4, 14);
  axisLabel(ctx, 'L', b.x0, py + 20, 'left');
  axisLabel(ctx, 'R', b.x1, py + 20, 'right');
  ctx.fillStyle = color.blue;
  ctx.textAlign = 'left';
  ctx.fillText(`pan ${pan === 0 ? 'C' : pan < 0 ? `L${-pan}` : `R${pan}`}`, b.x0, py - 12);
}

function drawMasterMix(ctx: CanvasRenderingContext2D, b: Box, level: number, ceiling: number) {
  const box = { ...b, y1: b.y1 - 6 };
  const { Y, right } = drawTransfer(
    ctx,
    box,
    (x) => Math.min(x + level, ceiling),
    color.orange,
    [-24, 6],
    ['−24 dB', '+6'],
  );
  ctx.strokeStyle = color.blue;
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(b.x0, Y(ceiling));
  ctx.lineTo(right, Y(ceiling));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = 'left';
  ctx.fillStyle = color.orange;
  ctx.fillText(`level ${plain(level)} dB`, right + 16, b.y0 + 8);
  ctx.fillStyle = color.blue;
  ctx.fillText(`limiter ${plain(ceiling)} dB`, right + 16, b.y0 + 22);
  ctx.fillStyle = color.displayInk2;
  ctx.fillText('después de los inserts', right + 16, b.y0 + 44);
  ctx.fillText('del master', right + 16, b.y0 + 57);
}

export function drawFx(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  info: FxInfo,
  alpha: number,
): void {
  ctx.globalAlpha = alpha;
  ctx.font = `10px ${MONO}`;
  drawChain(ctx, info);
  const b: Box = { x0: CHAIN_W + 44, x1: w - 8, y0: 2, y1: h - 18 };
  const g = info.graph;
  if (g.kind === 'empty') {
    ctx.textAlign = 'center';
    ctx.fillStyle = color.displayInk2;
    const cx = (CHAIN_W + 16 + w) / 2;
    ctx.fillText('slot vacío', cx, h / 2 - 8);
    ctx.fillText('encoder 1 (fx) elige el efecto', cx, h / 2 + 8);
  } else if (g.kind === 'strip') drawStrip(ctx, b, h, g, info.colorOf);
  else if (g.kind === 'duck') drawDuck(ctx, b, g, info.colorOf);
  else if (g.kind === 'groupMix') drawGroupMix(ctx, b, g.level, g.pan);
  else if (g.kind === 'masterMix') drawMasterMix(ctx, b, g.level, g.ceiling);
  else {
    if (g.bypass) ctx.globalAlpha = alpha * 0.35;
    const p = g.params;
    const c = info.colorOf;
    switch (g.type) {
      case 'filter':
        drawFilter(ctx, b, h, p, c);
        break;
      case 'eq3':
        drawEq3(ctx, b, h, p, c);
        break;
      case 'drive':
        drawDrive(ctx, b, p, c);
        break;
      case 'crusher':
        drawCrusher(ctx, b, h, p, c);
        break;
      case 'delay':
        drawDelay(ctx, b, h, p, g.bpm, c);
        break;
      case 'reverb':
        drawReverb(ctx, b, h, p, c);
        break;
      case 'chorus':
        drawChorus(ctx, b, h, p, c);
        break;
      case 'comp':
        drawComp(ctx, b, p, c);
        break;
    }
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'right';
    if (g.bypass) {
      ctx.fillStyle = color.yellow;
      ctx.fillText('BYPASS', w - 8, h / 2);
    }
    if (g.send !== undefined) {
      ctx.fillStyle = color.displayInk2;
      const y = g.type === 'delay' ? b.y0 + 34 : b.y0 + 8;
      ctx.fillText(`este sonido envía ${Math.round(g.send)}%`, w - 8, y);
    }
  }
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}
