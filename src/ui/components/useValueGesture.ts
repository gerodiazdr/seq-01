import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { fromNormalized, toNormalized, type ParamSpec } from '../../audio/params';
import { applyDrag, applyKey, applyWheel, wheelPixels } from './Encoder/encoderMath';

export type ValueGestureOptions = {
  spec: ParamSpec | null;
  value: number;
  onChange?: (value: number) => void;
  /** Al apretar (antes del drag): armar el encoder, por ejemplo. */
  onPress?: () => void;
  /** Inicio y fin de un gesto (drag, doble click o ráfaga de rueda): una sola entrada de undo. */
  onGestureStart?: () => void;
  onGestureEnd?: () => void;
  /** Píxeles de drag para recorrer el rango completo. */
  dragRangePx?: number;
  /** Paso de rueda en unidades del parámetro (ver `applyWheel`). */
  wheelStep?: number;
};

const DOUBLE_CLICK_MS = 300;
const WHEEL_GESTURE_IDLE_MS = 400;

/**
 * Gestos de un control de valor: drag vertical, rueda, Shift = fino, doble click =
 * valor por defecto y PageUp/PageDown/Home/End con foco (D-013, D-014). Lo usan los
 * encoders y las lecturas arrastrables (BPM, swing).
 */
export function useValueGesture<T extends HTMLElement>(opts: ValueGestureOptions) {
  const ref = useRef<T>(null);
  const [dragging, setDragging] = useState(false);
  // Valor normalizado sin cuantizar: acumula movimientos chicos en parámetros discretos.
  const nRef = useRef(0);
  const lastYRef = useRef(0);
  const lastDownRef = useRef(0);
  const movedRef = useRef(false);
  const wheelTimerRef = useRef<number | undefined>(undefined);
  const latest = useRef(opts);
  useLayoutEffect(() => {
    latest.current = opts;
  });

  const syncFromValue = () => {
    const { spec, value } = latest.current;
    if (spec && fromNormalized(spec, nRef.current) !== value)
      nRef.current = toNormalized(spec, value);
  };

  const emit = (n: number) => {
    const { spec, value, onChange } = latest.current;
    if (!spec) return;
    nRef.current = n;
    const next = fromNormalized(spec, n);
    if (next !== value) onChange?.(next);
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const { spec, wheelStep, onGestureStart, onGestureEnd } = latest.current;
      if (!spec) return;
      e.preventDefault();
      if (wheelTimerRef.current === undefined) {
        syncFromValue();
        onGestureStart?.();
      }
      window.clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = window.setTimeout(() => {
        wheelTimerRef.current = undefined;
        onGestureEnd?.();
      }, WHEEL_GESTURE_IDLE_MS);
      emit(applyWheel(spec, nRef.current, wheelPixels(e), e.shiftKey, wheelStep));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.clearTimeout(wheelTimerRef.current);
    };
  }, []);

  const onPointerDown = (e: React.PointerEvent<T>) => {
    const { spec, onPress, onGestureStart, onGestureEnd } = latest.current;
    if (!spec || e.button !== 0) return;
    onPress?.();
    const now = performance.now();
    if (now - lastDownRef.current < DOUBLE_CLICK_MS && !movedRef.current) {
      lastDownRef.current = 0;
      onGestureStart?.();
      emit(toNormalized(spec, spec.default));
      onGestureEnd?.();
      return;
    }
    lastDownRef.current = now;
    movedRef.current = false;
    syncFromValue();
    lastYRef.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    onGestureStart?.();
  };

  const onPointerMove = (e: React.PointerEvent<T>) => {
    if (!dragging) return;
    const dy = e.clientY - lastYRef.current;
    if (dy === 0) return;
    lastYRef.current = e.clientY;
    movedRef.current = true;
    emit(applyDrag(nRef.current, dy, e.shiftKey, latest.current.dragRangePx));
  };

  const endDrag = (e: React.PointerEvent<T>) => {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
    latest.current.onGestureEnd?.();
  };

  const onKeyDown = (e: React.KeyboardEvent<T>) => {
    const { spec, onGestureStart, onGestureEnd } = latest.current;
    if (!spec) return;
    syncFromValue();
    const n = applyKey(spec, nRef.current, e.key, e.shiftKey);
    if (n === null) return;
    e.preventDefault();
    e.stopPropagation();
    onGestureStart?.();
    emit(n);
    onGestureEnd?.();
  };

  return {
    ref,
    dragging,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onKeyDown,
    },
  };
}
