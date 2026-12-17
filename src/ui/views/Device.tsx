import { useLayoutEffect, useState, type ReactNode } from 'react';
import { fitCanvas, type Fit } from '../fit';
import { DeviceScaleContext } from '../DeviceScaleContext';
import styles from './Device.module.css';

type Slots = {
  top: ReactNode;
  groups: ReactNode;
  display: ReactNode;
  encoders: ReactNode;
  browser: ReactNode;
  pads: ReactNode;
  sequencer: ReactNode;
};

function useFit(): Fit {
  const [fit, setFit] = useState(() => fitCanvas(window.innerWidth, window.innerHeight));
  useLayoutEffect(() => {
    const onResize = () => setFit(fitCanvas(window.innerWidth, window.innerHeight));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return fit;
}

/** El "objeto": lienzo fijo de 1440×900 escalado al viewport, con el layout del canvas de diseño. */
export function Device(slots: Slots) {
  const fit = useFit();
  return (
    <DeviceScaleContext value={fit.scale}>
      <div className={styles.viewport}>
        <div
          className={styles.canvas}
          style={{ transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.scale})` }}
        >
          <main className={styles.body}>
            <div className={styles.top}>{slots.top}</div>
            <div className={styles.middle}>
              <div className={styles.side}>{slots.groups}</div>
              <div className={styles.center}>
                {slots.display}
                {slots.encoders}
              </div>
              <div className={styles.side}>{slots.browser}</div>
            </div>
            <div className={styles.bottom}>
              <div className={styles.side}>{slots.pads}</div>
              <div className={styles.seq}>{slots.sequencer}</div>
            </div>
          </main>
        </div>
      </div>
    </DeviceScaleContext>
  );
}
