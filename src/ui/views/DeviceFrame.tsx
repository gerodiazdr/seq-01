import { useLayoutEffect, useState, type ReactNode } from 'react';
import { fitCanvas, type Fit } from '../fit';
import { DeviceScaleContext } from '../DeviceScaleContext';
import styles from './DeviceFrame.module.css';

function useFit(): Fit {
  const [fit, setFit] = useState(() => fitCanvas(window.innerWidth, window.innerHeight));
  useLayoutEffect(() => {
    const onResize = () => setFit(fitCanvas(window.innerWidth, window.innerHeight));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return fit;
}

/** El "objeto": lienzo fijo de 1440×900 escalado al viewport, con el cuerpo del dispositivo. */
export function DeviceFrame({
  children,
  overlay,
  inert = false,
}: {
  children: ReactNode;
  overlay?: ReactNode;
  /** Con una ventana abierta, el dispositivo no recibe foco ni clicks. */
  inert?: boolean;
}) {
  const fit = useFit();
  return (
    <DeviceScaleContext value={fit.scale}>
      <div className={styles.viewport}>
        <div
          className={styles.canvas}
          style={{ transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.scale})` }}
        >
          <main className={styles.body} inert={inert}>
            {children}
          </main>
          {overlay}
        </div>
      </div>
    </DeviceScaleContext>
  );
}
