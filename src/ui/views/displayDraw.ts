import type { TouchedParam } from '../../state/ui';
import { color, encoderColor } from '../palette';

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

/** Reposo: osciloscopio del master (plano hasta que haya audio en la Fase 1). */
export function drawIdleScope(ctx: CanvasRenderingContext2D, w: number, h: number, alpha: number) {
  const mid = Math.round(h / 2) + 0.5;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color.displayLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, mid);
  ctx.lineTo(w, mid);
  ctx.stroke();
  ctx.strokeStyle = color.displayInk;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(40, mid);
  ctx.lineTo(w - 40, mid);
  ctx.stroke();
  ctx.fillStyle = color.displayInk2;
  ctx.font = `10px ${MONO}`;
  ctx.textBaseline = 'top';
  ctx.fillText('master', 0, 0);
  ctx.textAlign = 'right';
  ctx.fillText('sin audio', w, 0);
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
