import { useEffect, useRef } from 'react';
import {
  formatDb,
  gainToDb,
  litSegments,
  METER_SEGMENTS,
  peakOf,
  PeakFollower,
  segmentZone,
} from '../../audio/meter';
import { onVisualFrame } from '../visualLoop';
import styles from './MasterMeter.module.css';

const TEXT_INTERVAL_S = 0.1;
const SEGMENTS = Array.from({ length: METER_SEGMENTS }, (_, i) => i);

/** Medidor de pico L/R del master. Se actualiza por refs desde el loop visual. */
export function MasterMeter() {
  const rowsRef = useRef<HTMLDivElement>(null);
  const peakRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const rowsEl = rowsRef.current;
    const peakEl = peakRef.current;
    if (!rowsEl || !peakEl) return;
    const rows = Array.from(rowsEl.children, (r) => Array.from(r.children) as HTMLElement[]);
    const followers = [new PeakFollower(), new PeakFollower()];
    const lit = [0, 0];
    let buf: Float32Array<ArrayBuffer> | null = null;
    let sinceText = TEXT_INTERVAL_S;

    return onVisualFrame((rt, dt) => {
      const meters = rt.engine.meters;
      if (!meters) return;
      buf ??= new Float32Array(meters.left.fftSize);
      let loudest = 0;
      for (let ch = 0; ch < 2; ch++) {
        (ch === 0 ? meters.left : meters.right).getFloatTimeDomainData(buf);
        const level = followers[ch]!.update(peakOf(buf), dt);
        loudest = Math.max(loudest, level);
        const n = litSegments(gainToDb(level));
        if (n === lit[ch]) continue;
        const segs = rows[ch]!;
        for (let i = Math.min(n, lit[ch]!); i < Math.max(n, lit[ch]!); i++) {
          segs[i]!.toggleAttribute('data-lit', i < n);
        }
        lit[ch] = n;
      }
      sinceText += dt;
      if (sinceText >= TEXT_INTERVAL_S) {
        sinceText = 0;
        peakEl.textContent = `${formatDb(gainToDb(loudest))} dB`;
      }
    });
  }, []);

  return (
    <div className={styles.master}>
      <div className={styles.head}>
        <span className={styles.label}>Master</span>
        <span ref={peakRef} className={styles.peak}>
          {formatDb(-Infinity)} dB
        </span>
      </div>
      <div ref={rowsRef} className={styles.rows} aria-hidden="true">
        {[0, 1].map((ch) => (
          <div key={ch} className={styles.row}>
            {SEGMENTS.map((i) => (
              <span key={i} className={styles.segment} data-zone={segmentZone(i)} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
