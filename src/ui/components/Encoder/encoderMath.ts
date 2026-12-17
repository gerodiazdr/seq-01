import type { ParamSpec } from '../../../audio/params';

/** Drag vertical: el rango completo en 200 px; con Shift, 10 veces más fino (D-014). */
export const DRAG_RANGE_PX = 200;
export const FINE_FACTOR = 10;
/** Un "click" de rueda de mouse equivale a ~100 px de deltaY en Chrome. */
export const WHEEL_NOTCH_PX = 100;
export const WHEEL_STEP = 0.01;
export const KEY_STEP = 0.1;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Valor normalizado después de mover el mouse `dyPx` (positivo = hacia abajo). */
export function applyDrag(n: number, dyPx: number, fine: boolean, rangePx = DRAG_RANGE_PX): number {
  return clamp01(n - dyPx / (rangePx * (fine ? FINE_FACTOR : 1)));
}

/** Delta de rueda en px, sin importar el modo (líneas/páginas) ni el eje. */
export function wheelPixels(e: { deltaX: number; deltaY: number; deltaMode: number }): number {
  // Con Shift, macOS convierte la rueda vertical en horizontal.
  const d = e.deltaY !== 0 ? e.deltaY : e.deltaX;
  if (e.deltaMode === 1) return d * 33;
  if (e.deltaMode === 2) return d * 800;
  return d;
}

/**
 * Un paso de rueda mueve un `step` en los parámetros discretos y 1 % (0,1 % fino) en
 * los continuos. `wheelStep` (en unidades del parámetro, curva lineal) lo reemplaza;
 * con Shift se divide por 10.
 */
export function applyWheel(
  spec: ParamSpec,
  n: number,
  deltaPx: number,
  fine: boolean,
  wheelStep?: number,
): number {
  const notches = -deltaPx / WHEEL_NOTCH_PX;
  const range = spec.max - spec.min;
  let unit: number;
  if (wheelStep !== undefined) unit = wheelStep / range / (fine ? FINE_FACTOR : 1);
  else if (spec.step !== undefined && spec.curve === 'lin') unit = spec.step / range;
  else unit = WHEEL_STEP / (fine ? FINE_FACTOR : 1);
  return clamp01(n + notches * unit);
}

/** Teclas del slider enfocado (D-013). Devuelve null si la tecla no le corresponde. */
export function applyKey(spec: ParamSpec, n: number, key: string, fine: boolean): number | null {
  const unit =
    spec.step !== undefined && spec.curve === 'lin'
      ? spec.step / (spec.max - spec.min)
      : KEY_STEP / (fine ? FINE_FACTOR : 1);
  switch (key) {
    case 'PageUp':
      return clamp01(n + unit);
    case 'PageDown':
      return clamp01(n - unit);
    case 'Home':
      return 0;
    case 'End':
      return 1;
    default:
      return null;
  }
}

/** Ángulo del indicador: −135° (mínimo) a +135° (máximo), 0° arriba. */
export function angleOf(n: number): number {
  return -135 + 270 * clamp01(n);
}

const C = 24;

export function polar(angleDeg: number, r: number): [number, number] {
  const t = (angleDeg * Math.PI) / 180;
  return [C + r * Math.sin(t), C - r * Math.cos(t)];
}

/** Arco en sentido horario entre dos ángulos (en cualquier orden); vacío si mide menos de 1°. */
export function arcPath(a0: number, a1: number, r: number): string {
  const lo = Math.min(a0, a1);
  const hi = Math.max(a0, a1);
  if (hi - lo < 1) return '';
  const [sx, sy] = polar(lo, r);
  const [ex, ey] = polar(hi, r);
  const f = (v: number) => v.toFixed(2);
  return `M ${f(sx)} ${f(sy)} A ${r} ${r} 0 ${hi - lo > 180 ? 1 : 0} 1 ${f(ex)} ${f(ey)}`;
}
