import type { ParamSpec } from '../../audio/params';
import { useValueGesture } from './useValueGesture';
import styles from './DragReadout.module.css';

type Props = {
  label: string;
  spec: ParamSpec;
  value: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
  dragRangePx?: number;
  wheelStep?: number;
  className?: string;
};

/** Lectura numérica que se ajusta como un encoder: drag, rueda, Shift = fino, doble click = default. */
export function DragReadout({
  label,
  spec,
  value,
  format,
  onChange,
  dragRangePx,
  wheelStep,
  className,
}: Props) {
  const { ref, dragging, handlers } = useValueGesture<HTMLDivElement>({
    spec,
    value,
    onChange,
    dragRangePx,
    wheelStep,
  });
  const text = format(value);
  return (
    <div
      ref={ref}
      className={className ? `${styles.readout} ${className}` : styles.readout}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={spec.min}
      aria-valuemax={spec.max}
      aria-valuenow={value}
      aria-valuetext={text}
      data-dragging={dragging || undefined}
      {...handlers}
    >
      <span className={styles.label}>{label}</span>
      <span className={styles.value}>{text}</span>
    </div>
  );
}
