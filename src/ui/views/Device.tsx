import type { ReactNode } from 'react';
import { DeviceFrame } from './DeviceFrame';
import styles from './Device.module.css';

type Slots = {
  top: ReactNode;
  groups: ReactNode;
  display: ReactNode;
  encoders: ReactNode;
  browser: ReactNode;
  pads: ReactNode;
  sequencer: ReactNode;
  /** Ventanas sobre el dispositivo (mapa de teclado, ajustes). */
  overlay?: ReactNode;
  inert?: boolean;
};

/** Layout principal del canvas de diseño (D-010). */
export function Device(slots: Slots) {
  return (
    <DeviceFrame overlay={slots.overlay} inert={slots.inert}>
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
    </DeviceFrame>
  );
}
