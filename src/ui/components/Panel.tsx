import type { ReactNode } from 'react';
import styles from './Panel.module.css';

type Props = {
  title?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children?: ReactNode;
};

/** Sección plana del dispositivo: fondo de panel, línea de 1 px, título en mayúscula. */
export function Panel({ title, aside, className, children }: Props) {
  return (
    <section className={className ? `${styles.panel} ${className}` : styles.panel}>
      {(title || aside) && (
        <header className={styles.header}>
          <span className={styles.title}>{title}</span>
          {aside && <span className={styles.aside}>{aside}</span>}
        </header>
      )}
      {children}
    </section>
  );
}
