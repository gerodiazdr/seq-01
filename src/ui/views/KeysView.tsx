import type { CSSProperties } from 'react';
import { noteName } from '../../audio/params';
import { useKeyLabel } from '../useKeyLabel';
import { useSettings } from '../../state/settings';
import { useProject } from '../../state/project';
import { keyNotes, NOTE_NAMES, playScale, SCALE_LABEL } from '../../sequencer/scales';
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
  const keyOf = useKeyLabel();
  const { group } = useSelection();
  const octave = useUi((s) => s.octave);
  const velocity = useUi((s) => s.velocity);
  const held = useUi((s) => s.heldNotes);
  const rate = useSettings((s) => s.repeatRate);
  const keys = useProject((s) => s.project.keys);
  const base = (octave + 2) * 12;
  const fg = onColor(group.color);
  const scale = playScale(keys);

  const key = (i: number, black: boolean) => {
    // Con escala, la fila de arriba (las negras) se apaga y las blancas tocan grados.
    const notes = keyNotes(i, octave, keys);
    const note = notes?.[0] ?? base + i;
    const disabled = !notes;
    const on = !!notes?.some((n) => held.includes(n));
    const x = black ? (WHITE.indexOf(i - 1) + 1) * WHITE_W - 9 : WHITE.indexOf(i) * WHITE_W;
    return (
      <button
        key={i}
        type="button"
        className={black ? styles.black : styles.white}
        style={{ left: x } as CSSProperties}
        data-on={on || undefined}
        data-disabled={disabled || undefined}
        disabled={disabled}
        aria-label={disabled ? 'Apagada por la escala' : `Nota ${noteName(note)}`}
        onMouseDown={noMouseFocus}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          keyNoteOn(i);
        }}
        onPointerUp={() => keyNoteOff(i)}
        onPointerCancel={() => keyNoteOff(i)}
      >
        {!black && <span className={styles.name}>{noteName(note)}</span>}
        <span className={styles.letter}>{keyOf(`keys.note.${i}`, 'keys')}</span>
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
          {
            label: 'ESCALA',
            value: scale
              ? `${NOTE_NAMES[keys.root]} ${SCALE_LABEL[scale]}${keys.chord !== 'off' ? ` · ${keys.chord === 'triad' ? 'tríada' : 'séptima'}` : ''}`
              : 'cromático',
            keys: keys.arp.mode !== 'off' ? `arp ${keys.arp.rate} · Q` : 'Q ajustes',
          },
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
