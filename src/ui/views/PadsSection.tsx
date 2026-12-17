import { usLabel } from '../../input/keyLabels';
import { PAD_GRID_CODES, padIndexAt } from '../../input/padLayout';
import { useSelection } from '../../state/selection';
import { useUi } from '../../state/ui';
import { Pad } from '../components/Pad';
import { pressPad } from '../performance';
import { GROUP_IDS } from '../palette';
import styles from './PadsSection.module.css';

const HOLD_TEXT = { mute: 'M · mute', solo: 'B · solo' } as const;

export function PadsSection() {
  const mode = useUi((s) => s.mode);
  const hold = useUi((s) => s.hold);
  const { gi, si, group } = useSelection();

  return (
    <section className={styles.panel}>
      <header className={styles.header}>
        <span className={styles.title}>Pads</span>
        <span className={styles.mode}>{mode}</span>
        {hold && <span className={styles.hold}>{HOLD_TEXT[hold]}</span>}
        <span className={styles.group}>
          {GROUP_IDS[gi]} · {group.name || 'vacío'}
        </span>
      </header>
      <div className={styles.grid}>
        {PAD_GRID_CODES.map((row, r) =>
          row.map((code, c) => {
            const index = padIndexAt(r, c);
            const sound = group.sounds[index]!;
            const empty = sound.engine.type === 'empty';
            return (
              <Pad
                key={index}
                index={index}
                label={empty ? null : sound.name}
                keyLabel={usLabel(code)}
                color={group.color}
                selected={index === si}
                badge={sound.mute ? 'M' : sound.solo ? 'S' : null}
                onPress={(i, opts) => pressPad(i, opts)}
              />
            );
          }),
        )}
      </div>
      <footer className={styles.hints}>
        <span>⇧ + tecla: seleccionar sin disparar</span>
        <span>mantener M mute · B solo</span>
      </footer>
    </section>
  );
}
