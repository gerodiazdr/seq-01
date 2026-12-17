import type { ButtonHTMLAttributes } from 'react';
import { noMouseFocus } from './noMouseFocus';
import styles from './Button.module.css';

export type ButtonTone = 'ink' | 'green' | 'yellow' | 'rec';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** xs 15 px (M/S de filas) · sm 22 px (pestañas) · md 28 px (íconos) · lg 36 px (transporte). */
  size?: 'xs' | 'sm' | 'md' | 'lg';
  active?: boolean;
  /** Color del estado activo. El rojo (`rec`) es solo para grabar. */
  tone?: ButtonTone;
  square?: boolean;
  /** Texto en tinta secundaria mientras no está activo. */
  quiet?: boolean;
};

export function Button({
  size = 'sm',
  active = false,
  tone = 'ink',
  square = false,
  quiet = false,
  className,
  type = 'button',
  onMouseDown,
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={className ? `${styles.button} ${className}` : styles.button}
      data-size={size}
      data-tone={tone}
      data-active={active || undefined}
      data-square={square || undefined}
      data-quiet={quiet || undefined}
      onMouseDown={(e) => {
        noMouseFocus(e);
        onMouseDown?.(e);
      }}
      {...rest}
    />
  );
}
