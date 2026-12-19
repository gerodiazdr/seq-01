/**
 * Display de los FX en vivo (spec §6.4, §9): el efecto activo en grande y su gráfica (el
 * fragmento que se repite, la cinta que frena, el filtro que barre…), y del resampleo
 * mientras graba: la forma de onda en rojo.
 */
import {
  HP_CLOSED,
  HP_OPEN,
  LP_CLOSED,
  LP_OPEN,
  TAPE_STOP_S,
  type LiveFxId,
} from '../../audio/live/liveCore';
import { LIVE_FX_LABEL, type LiveFxState } from '../../audio/live/liveFx';
import type { ResampleStatus } from '../../audio/resample';
import { color } from '../palette';
import { biquadDb } from './fxDraw';

const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', monospace";
const UI = "'Inter Variable', Inter, system-ui, sans-serif";

/** Color de cada efecto (el mismo en el display, los pads y la leyenda). */
export function liveColor(id: LiveFxId): string {
  if (id.startsWith('stutter')) return color.orange;
  if (id === 'reverse') return color.magenta;
  if (id === 'tape') return color.yellow;
  if (id === 'crusher') return color.violet;
  if (id === 'delayThrow') return color.green;
  if (id === 'reverbThrow') return color.blue;
  return color.cyan;
}

export type LiveInfo = {
  states: readonly LiveFxState[];
  /** Tiempo audible del contexto. */
  now: number;
  /** Picos del fragmento del stutter (0–1). */
  peaks: Float32Array;
};

type Box = { x0: number; y0: number; x1: number; y1: number };

function drawStutter(c: CanvasRenderingContext2D, b: Box, s: LiveFxState, info: LiveInfo) {
  const t = Math.max(0, info.now - s.at);
  const first = t < s.len;
  const pos = s.len > 0 ? (t / s.len) % 1 : 0;
  const n = info.peaks.length;
  const bw = (b.x1 - b.x0) / n;
  const mid = (b.y0 + b.y1) / 2;
  const half = (b.y1 - b.y0) / 2;
  for (let i = 0; i < n; i++) {
    // En la primera pasada el fragmento se está grabando: se ve lo que ya entró.
    const on = !first || i / n < pos;
    const v = first ? 0.15 : Math.min(1, info.peaks[i]! * 1.4);
    c.fillStyle = on ? liveColor(s.id) : color.displayLine;
    const hgt = Math.max(1, (first ? 0.3 : v) * half);
    c.fillRect(b.x0 + i * bw + 0.5, mid - hgt, Math.max(1, bw - 1.5), hgt * 2);
  }
  c.fillStyle = color.displayInk;
  c.fillRect(Math.round(b.x0 + pos * (b.x1 - b.x0)), b.y0 - 4, 1.5, b.y1 - b.y0 + 8);
  c.fillStyle = color.displayInk2;
  c.font = `10px ${MONO}`;
  c.fillText(
    first ? 'capturando el fragmento' : `repite ${Math.floor(t / s.len)}×`,
    b.x0,
    b.y1 + 14,
  );
}

function drawReverse(c: CanvasRenderingContext2D, b: Box, s: LiveFxState, info: LiveInfo) {
  const t = Math.max(0, info.now - s.at);
  const pos = s.len > 0 ? 1 - ((t / s.len) % 1) : 0;
  const mid = (b.y0 + b.y1) / 2;
  c.strokeStyle = color.displayLine;
  c.lineWidth = 1;
  c.beginPath();
  for (let x = b.x0; x <= b.x1; x += 3) {
    const k = (x - b.x0) / (b.x1 - b.x0);
    const a = Math.abs(Math.sin(k * 23.1) * Math.cos(k * 7.3)) * (b.y1 - b.y0) * 0.42;
    c.moveTo(x + 0.5, mid - a);
    c.lineTo(x + 0.5, mid + a);
  }
  c.stroke();
  const px = b.x0 + pos * (b.x1 - b.x0);
  c.strokeStyle = liveColor(s.id);
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(b.x1, mid);
  c.lineTo(px, mid);
  c.moveTo(px + 8, mid - 6);
  c.lineTo(px, mid);
  c.lineTo(px + 8, mid + 6);
  c.stroke();
  c.lineWidth = 1;
  c.fillStyle = color.displayInk2;
  c.font = `10px ${MONO}`;
  c.fillText('el último tiempo, al revés', b.x0, b.y1 + 14);
}

function drawTape(c: CanvasRenderingContext2D, b: Box, s: LiveFxState, info: LiveInfo) {
  const span = TAPE_STOP_S * 1.25;
  const t = Math.min(span, Math.max(0, info.now - s.at));
  const X = (sec: number) => b.x0 + (sec / span) * (b.x1 - b.x0);
  const Y = (rate: number) => b.y1 - rate * (b.y1 - b.y0);
  c.strokeStyle = color.displayLine;
  c.beginPath();
  c.moveTo(b.x0, Y(1) + 0.5);
  c.lineTo(b.x1, Y(1) + 0.5);
  c.moveTo(b.x0, Y(0) + 0.5);
  c.lineTo(b.x1, Y(0) + 0.5);
  c.stroke();
  c.strokeStyle = liveColor(s.id);
  c.lineWidth = 1.5;
  c.beginPath();
  for (let i = 0; i <= 60; i++) {
    const sec = (i / 60) * span;
    const r = Math.max(0, 1 - sec / TAPE_STOP_S);
    if (i === 0) c.moveTo(X(sec), Y(r));
    else c.lineTo(X(sec), Y(r));
  }
  c.stroke();
  c.lineWidth = 1;
  const r = Math.max(0, 1 - t / TAPE_STOP_S);
  c.fillStyle = color.displayInk;
  c.beginPath();
  c.arc(X(t), Y(r), 3.5, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = color.displayInk2;
  c.font = `10px ${MONO}`;
  c.fillText(`velocidad ${Math.round(r * 100)}%`, b.x0, b.y1 + 14);
}

function drawCrusher(c: CanvasRenderingContext2D, b: Box, s: LiveFxState) {
  const mid = (b.y0 + b.y1) / 2;
  const half = (b.y1 - b.y0) / 2;
  c.strokeStyle = color.displayLine;
  c.beginPath();
  for (let x = b.x0; x <= b.x1; x++) {
    const y = mid - Math.sin(((x - b.x0) / (b.x1 - b.x0)) * Math.PI * 4) * half;
    if (x === b.x0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.stroke();
  c.strokeStyle = liveColor(s.id);
  c.lineWidth = 1.5;
  c.beginPath();
  const steps = 40;
  for (let i = 0; i < steps; i++) {
    const xa = b.x0 + (i / steps) * (b.x1 - b.x0);
    const xb = b.x0 + ((i + 1) / steps) * (b.x1 - b.x0);
    const v = Math.round(Math.sin((i / steps) * Math.PI * 4) * 4) / 4;
    const y = mid - v * half;
    if (i === 0) c.moveTo(xa, y);
    else c.lineTo(xa, y);
    c.lineTo(xb, y);
  }
  c.stroke();
  c.lineWidth = 1;
  c.fillStyle = color.displayInk2;
  c.font = `10px ${MONO}`;
  c.fillText('6 bits · 8 kHz', b.x0, b.y1 + 14);
}

/** Corte del filtro que barre, con la misma curva que el worklet. */
export function sweepCutoff(id: 'lp' | 'hp', elapsed: number, len: number): number {
  const p = len > 0 ? Math.min(1, Math.max(0, elapsed / len)) : 1;
  return id === 'lp' ? LP_OPEN * (LP_CLOSED / LP_OPEN) ** p : HP_OPEN * (HP_CLOSED / HP_OPEN) ** p;
}

function drawSweep(c: CanvasRenderingContext2D, b: Box, s: LiveFxState, info: LiveInfo) {
  const id = s.id === 'hp' ? 'hp' : 'lp';
  const elapsed = Math.max(0, info.now - s.at);
  const fc = sweepCutoff(id, elapsed, s.len);
  const p = s.len > 0 ? Math.min(1, elapsed / s.len) : 1;
  const q = 0.75 + 1.4 * p;
  const X = (hz: number) => b.x0 + (Math.log(hz / 20) / Math.log(1000)) * (b.x1 - b.x0);
  const Y = (db: number) => b.y0 + ((12 - Math.max(-36, Math.min(12, db))) / 48) * (b.y1 - b.y0);
  c.strokeStyle = color.displayLine;
  c.beginPath();
  c.moveTo(b.x0, Y(0) + 0.5);
  c.lineTo(b.x1, Y(0) + 0.5);
  c.stroke();
  c.strokeStyle = liveColor(s.id);
  c.lineWidth = 1.5;
  c.beginPath();
  for (let i = 0; i <= 120; i++) {
    const hz = 20 * 1000 ** (i / 120);
    const db = biquadDb(id === 'lp' ? 'lowpass' : 'highpass', hz, fc, q);
    if (i === 0) c.moveTo(X(hz), Y(db));
    else c.lineTo(X(hz), Y(db));
  }
  c.stroke();
  c.lineWidth = 1;
  c.fillStyle = color.displayInk2;
  c.font = `10px ${MONO}`;
  const hz = fc >= 1000 ? `${(fc / 1000).toFixed(1)}k` : `${Math.round(fc)}`;
  c.fillText(`corte ${hz} Hz · barre en un compás`, b.x0, b.y1 + 14);
}

function drawThrow(c: CanvasRenderingContext2D, b: Box, s: LiveFxState, info: LiveInfo) {
  const delay = s.id === 'delayThrow';
  const col = liveColor(s.id);
  const mid = (b.y0 + b.y1) / 2;
  c.font = `10px ${MONO}`;
  c.strokeStyle = color.displayInk2;
  c.strokeRect(b.x0 + 0.5, mid - 12.5, 64, 24);
  c.fillStyle = color.displayInk;
  c.fillText('GRUPOS', b.x0 + 12, mid + 3.5);
  c.strokeStyle = col;
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(b.x0 + 66, mid);
  c.lineTo(b.x0 + 120, mid);
  c.moveTo(b.x0 + 113, mid - 5);
  c.lineTo(b.x0 + 120, mid);
  c.lineTo(b.x0 + 113, mid + 5);
  c.stroke();
  c.lineWidth = 1;
  c.strokeStyle = col;
  c.strokeRect(b.x0 + 124.5, mid - 12.5, 84, 24);
  c.fillStyle = col;
  c.fillText(delay ? 'B · DELAY' : 'A · REVERB', b.x0 + 134, mid + 3.5);
  // Ecos que se van apagando (delay) o una cola continua (reverb).
  const t = Math.max(0, info.now - s.at);
  const x0 = b.x0 + 224;
  for (let i = 0; i < 12; i++) {
    const a = 0.8 ** i;
    c.globalAlpha *= a;
    c.fillStyle = col;
    const hgt = delay ? 22 : 18 * (1 - i / 12);
    const x = x0 + i * (delay ? 14 : 9);
    if (x > b.x1) break;
    const wob = delay ? 0 : Math.sin(t * 6 + i) * 2;
    c.fillRect(x, mid - hgt / 2 + wob, delay ? 4 : 7, hgt);
    c.globalAlpha /= a;
  }
  c.fillStyle = color.displayInk2;
  c.fillText('al soltar queda la cola', b.x0, b.y1 + 14);
}

/** FX en vivo: el último que entró en grande, su gráfica y la lista del resto. */
export function drawLive(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  info: LiveInfo,
  alpha: number,
): void {
  const s = info.states[info.states.length - 1];
  if (!s) return;
  c.globalAlpha = alpha;
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';
  const col = liveColor(s.id);
  c.fillStyle = color.displayInk2;
  c.font = `10px ${MONO}`;
  const pending = info.now < s.at;
  c.fillText(
    pending ? 'ENTRA EN LA PRÓXIMA SEMICORCHEA' : s.latched ? 'LATCH' : 'MANTENIDO',
    12,
    18,
  );
  c.fillStyle = col;
  c.font = `700 30px ${UI}`;
  const label = LIVE_FX_LABEL[s.id].toUpperCase();
  c.fillText(label.length > 13 ? label.replace('STUTTER', 'STUT.') : label, 12, 56);
  if (s.latched) {
    c.strokeStyle = col;
    c.strokeRect(12.5, 68.5, 46, 15);
    c.font = `600 9px ${MONO}`;
    c.fillText('LATCH', 19, 79);
  }
  // El resto de lo prendido, abajo.
  c.font = `10px ${MONO}`;
  let x = 12;
  for (const o of info.states.slice(0, -1)) {
    c.fillStyle = liveColor(o.id);
    c.fillRect(x, 112, 8, 8);
    c.fillStyle = color.displayInk;
    const t = `${LIVE_FX_LABEL[o.id]}${o.latched ? ' · latch' : ''}`;
    c.fillText(t, x + 12, 120);
    x += c.measureText(t).width + 28;
  }
  const b: Box = { x0: 268, y0: 14, x1: w - 12, y1: h - 26 };
  c.fillStyle = '#2A2A28';
  c.fillRect(248, 10, 1, h - 20);
  if (s.id.startsWith('stutter')) drawStutter(c, b, s, info);
  else if (s.id === 'reverse') drawReverse(c, b, s, info);
  else if (s.id === 'tape') drawTape(c, b, s, info);
  else if (s.id === 'crusher') drawCrusher(c, b, s);
  else if (s.id === 'lp' || s.id === 'hp') drawSweep(c, b, s, info);
  else drawThrow(c, b, s, info);
  c.globalAlpha = 1;
}

export type ResampleInfo = {
  status: ResampleStatus;
  now: number;
  sampleRate: number;
  source: string;
  live: readonly LiveFxState[];
};

/** Resampleo: espera, forma de onda en rojo mientras graba y el progreso. */
export function drawResample(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  info: ResampleInfo,
  alpha: number,
): void {
  const s = info.status;
  c.globalAlpha = alpha;
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';
  const waiting = s.phase === 'waiting' || (s.phase === 'recording' && info.now < s.from);
  c.font = `10px ${MONO}`;
  c.fillStyle = waiting ? color.displayInk2 : color.rec;
  const what = `${info.source} · ${s.bars ? `${s.bars} ${s.bars === 1 ? 'compás' : 'compases'}` : 'libre'}`;
  const head =
    s.phase === 'saving'
      ? 'GUARDANDO EN UN PAD VACÍO'
      : s.phase === 'waiting'
        ? 'ESPERANDO PLAY'
        : waiting
          ? 'ARRANCA EN EL PRÓXIMO COMPÁS'
          : '● GRABANDO';
  c.fillText(`RESAMPLEO · ${head}`, 12, 18);
  c.fillStyle = color.displayInk2;
  c.textAlign = 'right';
  c.fillText(what, w - 12, 18);
  c.textAlign = 'left';

  const b: Box = { x0: 12, y0: 30, x1: w - 12, y1: h - 26 };
  const mid = (b.y0 + b.y1) / 2;
  const total = Math.max(0.001, s.to - s.from);
  const elapsed = Math.min(total, Math.max(0, info.now - s.from));
  const fixed = s.bars > 0;
  // Libre: la escala crece con lo grabado (mínimo 4 s).
  const span = fixed ? total : Math.max(4, elapsed * 1.25);
  const X = (sec: number) => b.x0 + (sec / span) * (b.x1 - b.x0);
  c.fillStyle = '#1C1C1B';
  c.fillRect(b.x0, mid, b.x1 - b.x0, 1);
  const perPeak = 1 / 40;
  c.fillStyle = color.rec;
  s.peaks.forEach((p, i) => {
    const x = X(i * perPeak);
    const hgt = Math.max(1, Math.min(1, p) * (b.y1 - b.y0) * 0.48);
    c.fillRect(x, mid - hgt, Math.max(1, X(perPeak) - b.x0 - 0.5), hgt * 2);
  });
  if (!waiting) {
    c.fillStyle = color.displayInk;
    c.fillRect(Math.round(X(elapsed)), b.y0, 1.5, b.y1 - b.y0);
  }
  c.font = `10px ${MONO}`;
  c.fillStyle = color.displayInk2;
  const fmt = (sec: number) => `${sec.toFixed(1).replace('.', ',')} s`;
  c.fillText(
    fixed ? `${fmt(elapsed)} de ${fmt(total)}` : `${fmt(elapsed)} · Mod ↵ corta en el compás`,
    12,
    h - 8,
  );
  if (info.live.length) {
    c.textAlign = 'right';
    c.fillStyle = liveColor(info.live[info.live.length - 1]!.id);
    c.fillText(`FX ${info.live.map((l) => LIVE_FX_LABEL[l.id]).join(' · ')}`, w - 12, h - 8);
    c.textAlign = 'left';
  }
  c.globalAlpha = 1;
}
