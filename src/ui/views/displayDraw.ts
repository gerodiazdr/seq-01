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
