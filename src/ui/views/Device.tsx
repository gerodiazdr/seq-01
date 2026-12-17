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
};

/** Layout principal del canvas de diseño (D-010). */
export function Device(slots: Slots) {
  return (
    <DeviceFrame>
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
