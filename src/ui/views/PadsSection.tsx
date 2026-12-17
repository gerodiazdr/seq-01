import { usLabel } from '../../input/keyLabels';
import { PAD_GRID_CODES, padIndexAt } from '../../input/padLayout';
import { useUi } from '../../state/ui';
import { Pad } from '../components/Pad';
import { flashPad } from '../padFlash';
import { groupColor } from '../palette';
import { PLACEHOLDER_GROUPS } from './placeholder';
import styles from './PadsSection.module.css';

const VELOCITY = 100;

export function PadsSection() {
  const mode = useUi((s) => s.mode);
  const groupIndex = useUi((s) => s.groupIndex);
  const soundIndex = useUi((s) => s.soundIndex);
  const selectSound = useUi((s) => s.selectSound);
  const group = PLACEHOLDER_GROUPS[groupIndex]!;
  const color = groupColor[group.id];

  return (
    <section className={styles.panel}>
      <header className={styles.header}>
        <span className={styles.title}>Pads</span>
        <span className={styles.mode}>{mode}</span>
        <span className={styles.group}>
          {group.id} · {group.name}
        </span>
      </header>
      <div className={styles.grid}>
        {PAD_GRID_CODES.map((row, r) =>
          row.map((code, c) => {
            const index = padIndexAt(r, c);
            return (
              <Pad
                key={index}
                index={index}
                label={group.sounds[index] ?? null}
                keyLabel={usLabel(code)}
                color={color}
                selected={index === soundIndex}
                onPress={(i, { select, trigger }) => {
                  if (trigger) flashPad(i, VELOCITY);
                  if (select) selectSound(i);
                }}
              />
            );
          }),
        )}
      </div>
      <footer className={styles.hints}>
        <span>click: disparar · ⇧ click: seleccionar</span>
        <span>el teclado se conecta en la Fase 2</span>
      </footer>
    </section>
  );
}
