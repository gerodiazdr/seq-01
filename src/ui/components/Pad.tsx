import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { onColor } from '../color';
import { color as palette } from '../palette';
import { FLASH_ATTACK_MS, FLASH_DECAY_MS, flashPeak, registerPadFlash } from '../padFlash';
import { noMouseFocus } from './noMouseFocus';
import styles from './Pad.module.css';

type Props = {
  /** 0–15; el pad 1 (índice 0) es el de abajo a la izquierda. */
  index: number;
  /** `null` = pad vacío. */
  label: string | null;
  keyLabel: string;
  /** Color del grupo: el pad se llena con él al dispararse. */
  color: string;
  selected?: boolean;
  /** Estado de mute/solo del sonido. */
  badge?: 'M' | 'S' | null;
  /** Click = disparar y seleccionar; Shift + click = solo seleccionar. */
  onPress?: (index: number, opts: { select: boolean; trigger: boolean }) => void;
  /** Al soltar (note repeat). */
  onRelease?: (index: number) => void;
  /** Un archivo soltado sobre el pad (sampler). */
  onDropFile?: (index: number, file: File) => void;
};

const DURATION = FLASH_ATTACK_MS + FLASH_DECAY_MS;
const ATTACK_OFFSET = FLASH_ATTACK_MS / DURATION;

export function Pad({
  index,
  label,
  keyLabel,
  color,
  selected = false,
  badge = null,
  onPress,
  onRelease,
  onDropFile,
}: Props) {
  const [dropping, setDropping] = useState(false);
  const flashRef = useRef<HTMLSpanElement>(null);
  const contentRef = useRef<HTMLSpanElement>(null);
  const running = useRef<Animation[]>([]);

  useEffect(() => {
    const textOn = onColor(color);
    return registerPadFlash(index, (velocity) => {
      const flash = flashRef.current;
      const content = contentRef.current;
      if (!flash || !content) return;
      for (const a of running.current) a.cancel();
      const base = getComputedStyle(content).color;
      const peak = flashPeak(velocity);
      const timing = { duration: DURATION, easing: 'linear' };
      const curve = (from: Keyframe, to: Keyframe): Keyframe[] => [
        { ...from, easing: 'cubic-bezier(0.3, 0, 0.6, 1)' },
        { ...to, offset: ATTACK_OFFSET, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
        from,
      ];
      running.current = [flash.animate(curve({ opacity: 0 }, { opacity: peak }), timing)];
      if (textOn !== palette.ink && peak > 0.6) {
        running.current.push(content.animate(curve({ color: base }, { color: textOn }), timing));
      }
    });
  }, [index, color]);

  return (
    <button
      type="button"
      className={styles.pad}
      style={{ '--pad-color': color } as CSSProperties}
      aria-label={`Pad ${index + 1} ${label ?? 'vacío'}`}
      data-selected={selected || undefined}
      data-empty={label === null || undefined}
      data-muted={badge === 'M' || undefined}
      data-drop={dropping || undefined}
      onDragOver={(e) => {
        if (!onDropFile || ![...e.dataTransfer.types].includes('Files')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        setDropping(true);
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(e) => {
        const file = e.dataTransfer.files[0];
        setDropping(false);
        if (!onDropFile || !file) return;
        e.preventDefault();
        onDropFile(index, file);
      }}
      onMouseDown={noMouseFocus}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        onPress?.(index, { select: true, trigger: !e.shiftKey });
      }}
      onPointerUp={() => onRelease?.(index)}
      onPointerCancel={() => onRelease?.(index)}
      onKeyDown={(e) => {
        // El teclado de la página dispara pads por el registro de acciones, no por foco.
        if (e.key === ' ' || e.key === 'Enter') e.preventDefault();
      }}
    >
      <span ref={flashRef} className={styles.flash} />
      <span ref={contentRef} className={styles.content}>
        <span className={styles.num}>{String(index + 1).padStart(2, '0')}</span>
        <span className={styles.key}>{keyLabel}</span>
        {badge && (
          <span className={styles.badge} data-kind={badge}>
            {badge}
          </span>
        )}
        <span className={styles.label}>{dropping ? 'soltá acá' : (label ?? 'vacío')}</span>
      </span>
    </button>
  );
}
