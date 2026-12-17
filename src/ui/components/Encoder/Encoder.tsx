import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { formatParam, fromNormalized, toNormalized, type ParamSpec } from '../../../audio/params';
import { encoderColor } from '../../palette';
import {
  angleOf,
  applyDrag,
  applyKey,
  applyWheel,
  arcPath,
  polar,
  wheelPixels,
} from './encoderMath';
import styles from './Encoder.module.css';

type Props = {
  /** Posición 0–7 en la fila: define el color. */
  index: number;
  /** `null` = encoder sin parámetro en esta página. */
  spec: ParamSpec | null;
  value: number;
  armed?: boolean;
  onChange?: (value: number) => void;
  onArm?: () => void;
  /** Inicio y fin de un gesto (drag o ráfaga de rueda): una sola entrada de undo. */
  onGestureStart?: () => void;
  onGestureEnd?: () => void;
};

const TRACK = arcPath(-135, 135, 21);
const DOUBLE_CLICK_MS = 300;
const WHEEL_GESTURE_IDLE_MS = 400;

export function Encoder(props: Props) {
  const { index, spec, value, armed = false } = props;
  const rootRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  // Valor normalizado sin cuantizar: acumula movimientos chicos en parámetros discretos.
  const nRef = useRef(0);
  const lastYRef = useRef(0);
  const lastDownRef = useRef(0);
  const movedRef = useRef(false);
  const wheelTimerRef = useRef<number | undefined>(undefined);
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });

  const syncFromValue = () => {
    const { spec: s, value: v } = latest.current;
    if (s && fromNormalized(s, nRef.current) !== v) nRef.current = toNormalized(s, v);
  };

  const emit = (n: number) => {
    const { spec: s, value: v, onChange } = latest.current;
    if (!s) return;
    nRef.current = n;
    const next = fromNormalized(s, n);
    if (next !== v) onChange?.(next);
  };

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const { spec: s, onGestureStart, onGestureEnd } = latest.current;
      if (!s) return;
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
      emit(applyWheel(s, nRef.current, wheelPixels(e), e.shiftKey));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.clearTimeout(wheelTimerRef.current);
    };
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!spec || e.button !== 0) return;
    props.onArm?.();
    const now = performance.now();
    if (now - lastDownRef.current < DOUBLE_CLICK_MS && !movedRef.current) {
      lastDownRef.current = 0;
      props.onGestureStart?.();
      emit(toNormalized(spec, spec.default));
      props.onGestureEnd?.();
      return;
    }
    lastDownRef.current = now;
    movedRef.current = false;
    syncFromValue();
    lastYRef.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    props.onGestureStart?.();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !spec) return;
    const dy = e.clientY - lastYRef.current;
    if (dy === 0) return;
    lastYRef.current = e.clientY;
    movedRef.current = true;
    emit(applyDrag(nRef.current, dy, e.shiftKey));
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
    props.onGestureEnd?.();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!spec) return;
    syncFromValue();
    const n = applyKey(spec, nRef.current, e.key, e.shiftKey);
    if (n === null) return;
    e.preventDefault();
    e.stopPropagation();
    props.onGestureStart?.();
    emit(n);
    props.onGestureEnd?.();
  };

  const n = spec ? toNormalized(spec, value) : 0;
  const angle = spec ? angleOf(n) : -135;
  const [tipX, tipY] = polar(angle, 12.5);
  const text = spec ? formatParam(spec, value) : '—';

  return (
    <div
      ref={rootRef}
      className={styles.encoder}
      style={{ '--enc-color': encoderColor(index) } as CSSProperties}
      role="slider"
      tabIndex={spec ? 0 : -1}
      aria-label={spec ? spec.label : `encoder ${index + 1} sin parámetro`}
      aria-valuemin={spec?.min}
      aria-valuemax={spec?.max}
      aria-valuenow={spec ? value : undefined}
      aria-valuetext={spec ? text : undefined}
      aria-disabled={!spec || undefined}
      data-empty={!spec || undefined}
      data-armed={armed || undefined}
      data-dragging={dragging || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={onKeyDown}
    >
      <span className={styles.label}>{spec ? spec.label : '—'}</span>
      <svg width="50" height="50" viewBox="-1 -1 50 50" aria-hidden="true">
        <circle className={styles.ring} cx="24" cy="24" r="23.2" />
        <path className={styles.track} d={TRACK} />
        {spec && <path className={styles.arc} d={arcPath(spec.bipolar ? 0 : -135, angle, 21)} />}
        <circle className={styles.disc} cx="24" cy="24" r="15.5" />
        <line className={styles.needle} x1="24" y1="24" x2={tipX.toFixed(2)} y2={tipY.toFixed(2)} />
      </svg>
      <span className={styles.value}>{text}</span>
    </div>
  );
}
