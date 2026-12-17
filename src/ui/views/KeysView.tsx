import type { CSSProperties } from 'react';
import { noteName } from '../../audio/params';
import { usLabel } from '../../input/keyLabels';
import { KEYS_NOTE_CODES } from '../../input/keymap';
import { useSettings } from '../../state/settings';
import { useSelection } from '../../state/selection';
import { useUi } from '../../state/ui';
import { onColor } from '../color';
import { noMouseFocus } from '../components/noMouseFocus';
import { keyNoteOff, keyNoteOn } from '../performance';
import styles from './KeysView.module.css';

/** Índices (desde el C de la octava) de las teclas blancas y negras, como en un piano. */
const WHITE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17];
const BLACK = [1, 3, 6, 8, 10, 13, 15];
const WHITE_W = 26;

/** Modo KEYS: teclado de una octava y media con la octava, la velocity y el rate de note repeat. */
export function KeysView() {
  const { group } = useSelection();
  const octave = useUi((s) => s.octave);
  const velocity = useUi((s) => s.velocity);
  const held = useUi((s) => s.heldNotes);
  const rate = useSettings((s) => s.repeatRate);
  const base = (octave + 2) * 12;
  const fg = onColor(group.color);

  const key = (i: number, black: boolean) => {
    const note = base + i;
    const on = held.includes(note);
    const x = black ? (WHITE.indexOf(i - 1) + 1) * WHITE_W - 9 : WHITE.indexOf(i) * WHITE_W;
    return (
      <button
        key={i}
        type="button"
        className={black ? styles.black : styles.white}
        style={{ left: x } as CSSProperties}
        data-on={on || undefined}
        aria-label={`Nota ${noteName(note)}`}
        onMouseDown={noMouseFocus}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          keyNoteOn(i);
        }}
        onPointerUp={() => keyNoteOff(i)}
        onPointerCancel={() => keyNoteOff(i)}
      >
        {!black && <span className={styles.name}>{noteName(note)}</span>}
        <span className={styles.letter}>{usLabel(KEYS_NOTE_CODES[i]!)}</span>
      </button>
    );
  };

  return (
    <div
      className={styles.keys}
      style={{ '--key-color': group.color, '--key-fg': fg } as CSSProperties}
    >
      <div className={styles.keyboard}>
        {WHITE.map((i) => key(i, false))}
        {BLACK.map((i) => key(i, true))}
      </div>
      <div className={styles.info}>
        {[
          { label: 'OCTAVA', value: String(octave), keys: 'Z −   X +' },
          { label: 'VEL', value: String(velocity), keys: 'C −   V +' },
          { label: 'NOTE REPEAT', value: rate, keys: 'mantener N' },
        ].map((r) => (
          <div key={r.label} className={styles.row}>
            <span className={styles.label}>{r.label}</span>
            <span className={styles.value}>{r.value}</span>
            <span className={styles.hint}>{r.keys}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
