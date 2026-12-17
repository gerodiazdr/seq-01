import type { CSSProperties } from 'react';
import { formatParam, toNormalized, type ParamSpec } from '../../../audio/params';
import { encoderColor } from '../../palette';
import { useValueGesture } from '../useValueGesture';
import { angleOf, arcPath, polar } from './encoderMath';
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

export function Encoder({ index, spec, value, armed = false, onArm, ...rest }: Props) {
  const { ref, dragging, handlers } = useValueGesture<HTMLDivElement>({
    spec,
    value,
    onPress: onArm,
    ...rest,
  });

  const n = spec ? toNormalized(spec, value) : 0;
  const angle = spec ? angleOf(n) : -135;
  const [tipX, tipY] = polar(angle, 12.5);
  const text = spec ? formatParam(spec, value) : '—';

  return (
    <div
      ref={ref}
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
      {...handlers}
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
