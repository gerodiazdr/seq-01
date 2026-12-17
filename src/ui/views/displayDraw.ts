import type { TouchedParam } from '../../state/ui';
import { color, encoderColor } from '../palette';

/** Sin interacción durante este tiempo, el display pasa al osciloscopio del master (D-039). */
export const IDLE_MS = 8000;
export const IDLE_FADE_MS = 400;

/** Cuánto dura el valor grande después de mover un encoder, y su fundido final. */
export const TOUCH_HOLD_MS = 1000;
export const TOUCH_FADE_MS = 200;

/** Opacidad del valor grande en `now` (0 = ya no se muestra). */
export function touchAlpha(touched: TouchedParam | null, now: number): number {
  if (!touched) return 0;
  const age = now - touched.at;
  if (age < 0 || age >= TOUCH_HOLD_MS) return 0;
  const fadeStart = TOUCH_HOLD_MS - TOUCH_FADE_MS;
  return age <= fadeStart ? 1 : 1 - (age - fadeStart) / TOUCH_FADE_MS;
}

const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', monospace";

/** Muestras del osciloscopio (~21 ms a 48 kHz). */
export const SCOPE_SAMPLES = 1024;

/** Primer cruce por cero ascendente antes de `maxStart`, para que la onda quede quieta. */
export function findTrigger(data: Float32Array, maxStart: number): number {
  for (let i = 1; i < maxStart; i++) {
    if (data[i - 1]! < 0 && data[i]! >= 0) return i;
  }
  return 0;
}

/** Reposo: osciloscopio del master. Sin datos (audio apagado) dibuja una línea plana. */
export function drawScope(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  data: Float32Array | null,
  alpha: number,
  info: string,
) {
  const mid = Math.round(h / 2) + 0.5;
  const x0 = 40;
  const span = w - 80;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, mid);
  ctx.lineTo(w, mid);
  ctx.stroke();

  ctx.strokeStyle = color.displayInk;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (!data) {
    ctx.moveTo(x0, mid);
    ctx.lineTo(x0 + span, mid);
  } else {
    const n = Math.min(SCOPE_SAMPLES, data.length);
    const start = findTrigger(data, data.length - n);
    const amp = h / 2 - 18;
    for (let i = 0; i < n; i++) {
      const v = Math.max(-1, Math.min(1, data[start + i]!));
      const x = x0 + (i / (n - 1)) * span;
      const y = mid - v * amp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.stroke();

  ctx.fillStyle = color.displayInk2;
  ctx.font = `10px ${MONO}`;
  ctx.textBaseline = 'top';
  ctx.fillText('master', 0, 0);
  ctx.textAlign = 'right';
  ctx.fillText(info, w, 0);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}

/** Valor grande con el nombre del parámetro y una barra con el color del encoder. */
export function drawTouched(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: TouchedParam,
  alpha: number,
) {
  const accent = encoderColor(t.encoder);
  ctx.globalAlpha = alpha;
  ctx.textBaseline = 'top';
  ctx.fillStyle = accent;
  ctx.font = `500 11px ${MONO}`;
  ctx.fillText(t.label, 0, 8);
  ctx.fillStyle = color.displayInk;
  ctx.font = `500 56px ${MONO}`;
  ctx.fillText(t.text, -3, 28);
  const y = h - 14;
  ctx.fillStyle = color.displayLine;
  ctx.fillRect(0, y, w, 4);
  ctx.fillStyle = accent;
  ctx.fillRect(0, y, Math.max(2, w * t.n), 4);
  ctx.globalAlpha = 1;
}

const UI = "'Inter Variable', Inter, system-ui, sans-serif";

export type RecInfo = {
  countIn: boolean;
  /** Tiempo del count-in (1–4) o 0. */
  beat: number;
  rows: { label: string; value: string }[];
};

/** Grabación: count-in grande (o "grabando") y a la derecha dónde y cómo graba. */
export function drawRec(
  ctx: CanvasRenderingContext2D,
  w: number,
  _h: number,
  info: RecInfo,
  alpha: number,
) {
  ctx.globalAlpha = alpha;
  ctx.textBaseline = 'alphabetic';
  const left = 12;
  ctx.fillStyle = color.displayInk2;
  ctx.font = `10px ${MONO}`;
  ctx.fillText(info.countIn ? 'COUNT-IN · 1 COMPÁS' : 'GRABANDO · OVERDUB', left, 22);
  if (info.countIn) {
    ctx.fillStyle = color.displayInk;
    ctx.font = `700 96px ${UI}`;
    const n = String(Math.max(1, info.beat || 1));
    ctx.fillText(n, left, 104);
    const nw = ctx.measureText(n).width;
    ctx.fillStyle = color.displayInk2;
    ctx.font = `12px ${MONO}`;
    ctx.fillText('de 4', left + nw + 14, 96);
  } else {
    ctx.fillStyle = color.rec;
    ctx.beginPath();
    ctx.arc(left + 30, 70, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = info.countIn && i < info.beat ? color.displayInk : color.displayLine;
    ctx.fillRect(left + i * 36, 118, 28, 8);
  }
  ctx.fillStyle = '#2A2A28';
  ctx.fillRect(left + 236, 12, 1, 112);
  const x0 = left + 264;
  ctx.font = `11px ${MONO}`;
  info.rows.forEach((r, i) => {
    const y = 24 + i * 26;
    ctx.fillStyle = color.displayInk2;
    ctx.textAlign = 'left';
    ctx.fillText(r.label, x0, y);
    ctx.fillStyle = color.displayInk;
    ctx.textAlign = 'right';
    ctx.fillText(r.value, w - 12, y);
    ctx.fillStyle = '#222220';
    ctx.fillRect(x0, y + 8, w - 12 - x0, 1);
  });
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}

export type StepCellInfo = {
  label: string;
  on: boolean;
  velocity: number;
  ratchet: number;
  nudge: number;
  selected: boolean;
};
export type StepInfo = {
  cells: StepCellInfo[];
  probability: number;
  velocity: number;
  ratchet: number;
  nudge: number;
  empty: boolean;
};

/** Paso seleccionado: los 4 pasos de su tiempo, ratchet, nudge, probabilidad y velocity. */
export function drawStepDetail(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: StepInfo,
  alpha: number,
) {
  ctx.globalAlpha = alpha;
  const top = 18;
  const bottom = h - 18;
  const colW = 105;
  const x0 = 20;
  const cVel = encoderColor(0);
  const cProb = encoderColor(1);
  const cRat = encoderColor(2);
  const cNudge = encoderColor(3);
  ctx.font = `10px ${MONO}`;
  ctx.textAlign = 'center';
  s.cells.forEach((c, i) => {
    const x = x0 + i * colW;
    if (c.selected) {
      ctx.fillStyle = '#161616';
      ctx.fillRect(x, top, colW, bottom - top);
      ctx.strokeStyle = color.displayInk;
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(x + 0.5, top + 0.5, colW - 1, bottom - top - 1);
      ctx.setLineDash([]);
    }
    ctx.fillStyle = c.selected ? color.displayInk : color.displayInk2;
    ctx.fillText(c.label, x + colW / 2, top - 6);
    if (!c.on) return;
    const barH = Math.max(4, ((bottom - top - 10) * c.velocity) / 127);
    const span = colW * 0.75;
    const start = x + 4 + (c.nudge / 100) * colW;
    for (let r = 0; r < c.ratchet; r++) {
      ctx.fillStyle = cVel;
      ctx.fillRect(start + (r * span) / c.ratchet, bottom - barH, 6, barH);
    }
    if (c.selected && c.ratchet > 1) {
      ctx.strokeStyle = cRat;
      ctx.lineWidth = 1.5;
      const ry = bottom - barH - 8;
      ctx.beginPath();
      ctx.moveTo(start, ry + 6);
      ctx.lineTo(start, ry);
      ctx.lineTo(start + span, ry);
      ctx.lineTo(start + span, ry + 6);
      ctx.stroke();
      ctx.fillStyle = cRat;
      ctx.textAlign = 'left';
      ctx.fillText(`×${c.ratchet}`, start + span + 6, ry + 4);
      ctx.textAlign = 'center';
    }
    if (c.selected && c.nudge !== 0) {
      ctx.strokeStyle = cNudge;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, bottom + 8);
      ctx.lineTo(start, bottom + 8);
      ctx.moveTo(start, bottom + 4);
      ctx.lineTo(start, bottom + 12);
      ctx.stroke();
      ctx.fillStyle = cNudge;
      ctx.textAlign = 'left';
      ctx.fillText(`${c.nudge > 0 ? '+' : '−'}${Math.abs(c.nudge)}%`, start + 6, bottom + 12);
      ctx.textAlign = 'center';
    }
  });
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= 4; i++) {
    ctx.moveTo(x0 + i * colW + 0.5, top);
    ctx.lineTo(x0 + i * colW + 0.5, bottom);
  }
  ctx.moveTo(x0, bottom + 0.5);
  ctx.lineTo(x0 + 4 * colW, bottom + 0.5);
  ctx.stroke();

  if (s.empty) {
    ctx.fillStyle = color.displayInk2;
    ctx.font = `11px ${MONO}`;
    ctx.fillText('paso vacío · tocá la tecla para prenderlo', (x0 + 4 * colW + w) / 2 + 20, h / 2);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
    return;
  }

  // Probabilidad: anillo con el porcentaje.
  const cx = w - 152;
  const cy = h / 2 - 8;
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#2A2A28';
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = cProb;
  ctx.beginPath();
  ctx.arc(cx, cy, 30, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * s.probability) / 100);
  ctx.stroke();
  ctx.fillStyle = color.displayInk;
  ctx.font = `600 14px ${MONO}`;
  ctx.fillText(`${s.probability}%`, cx, cy + 5);
  ctx.fillStyle = color.displayInk2;
  ctx.font = `10px ${MONO}`;
  ctx.fillText(`suena ${Math.round(s.probability / 10)} de cada 10`, cx, cy + 50);

  // Velocity: barra vertical.
  const vx = w - 68;
  const vh = bottom - top - 16;
  ctx.fillStyle = '#2A2A28';
  ctx.fillRect(vx, top + 8, 10, vh);
  ctx.fillStyle = cVel;
  const filled = (vh * s.velocity) / 127;
  ctx.fillRect(vx, top + 8 + vh - filled, 10, filled);
  ctx.fillStyle = color.displayInk;
  ctx.font = `600 14px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText(String(s.velocity), vx + 18, top + 8 + vh - filled + 5);
  ctx.fillStyle = color.displayInk2;
  ctx.font = `10px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText('vel', vx + 5, bottom + 12);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}
