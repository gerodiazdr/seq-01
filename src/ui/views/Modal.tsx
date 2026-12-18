import { useEffect, useRef, type ReactNode } from 'react';
import styles from './Modal.module.css';

/**
 * Ventana sobre el dispositivo (dentro del lienzo escalado). Toma el foco al
 * abrir, lo devuelve al cerrar y cierra con Esc o con un click afuera.
 */
export function Modal({
  label,
  onClose,
  className,
  children,
}: {
  label: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' || e.isComposing) return;
      e.preventDefault();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus();
    };
  }, []);
  return (
    <div
      className={styles.backdrop}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeRef.current();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={className ? `${styles.dialog} ${className}` : styles.dialog}
      >
        {children}
      </div>
    </div>
  );
}

/** Teclas de un atajo como teclas físicas (`⌘` `⇧` `Z`). */
export function KeyCaps({ parts, pending = false }: { parts: string[]; pending?: boolean }) {
  return (
    <span className={styles.caps}>
      {parts.map((p, i) => (
        <kbd key={i} className={styles.cap} data-pending={pending || undefined}>
          {p}
        </kbd>
      ))}
    </span>
  );
}
