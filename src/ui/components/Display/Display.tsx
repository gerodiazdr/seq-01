import type { ReactNode } from 'react';
import { useCanvasLoop, type DrawFn } from './useCanvasLoop';
import styles from './Display.module.css';

type Props = {
  /** Izquierda del encabezado: dónde estás (`B PUNCH › 01 kick`). */
  context: ReactNode;
  /** Derecha del encabezado: engine, página, etc. */
  info?: ReactNode;
  /** Leyenda: cada color de encoder con lo que representa en la gráfica. */
  legend?: { color: string; text: string }[];
  /** Se llama en cada frame mientras el display es visible. */
  draw: DrawFn;
};

/** Pantalla negra con grilla de puntos y gráficos vectoriales dibujados en canvas. */
export function Display({ context, info, legend = [], draw }: Props) {
  const canvasRef = useCanvasLoop(draw);
  return (
    <div className={styles.display}>
      <div className={styles.header}>
        <span>{context}</span>
        {info && <span className={styles.info}>{info}</span>}
      </div>
      <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
      <div className={styles.legend}>
        {legend.map((l) => (
          <span key={l.text} className={styles.legendItem}>
            <span className={styles.swatch} style={{ background: l.color }} />
            {l.text}
          </span>
        ))}
      </div>
    </div>
  );
}
