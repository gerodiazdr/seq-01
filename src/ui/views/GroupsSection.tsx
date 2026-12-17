import { useState, type CSSProperties } from 'react';
import { formatParam } from '../../audio/params';
import { useUi } from '../../state/ui';
import { Button } from '../components/Button';
import { noMouseFocus } from '../components/noMouseFocus';
import { Panel } from '../components/Panel';
import { onColor } from '../color';
import { groupColor } from '../palette';
import { PLACEHOLDER_GROUPS, PLACEHOLDER_PARAMS } from './placeholder';
import styles from './GroupsSection.module.css';

const param = (id: string) => PLACEHOLDER_PARAMS.find((p) => p.id === id)!;
const STATS = [param('level'), param('pan'), param('sendA'), param('sendB')];

/** Grupos A–H y resumen del sonido seleccionado. */
export function GroupsSection() {
  const groupIndex = useUi((s) => s.groupIndex);
  const soundIndex = useUi((s) => s.soundIndex);
  const selectGroup = useUi((s) => s.selectGroup);
  const [mute, setMute] = useState(false);
  const [solo, setSolo] = useState(false);
  const group = PLACEHOLDER_GROUPS[groupIndex]!;
  const sound = group.sounds[soundIndex];

  return (
    <Panel title="Grupos" aside={`[ ] · ${group.id} · ${group.name}`}>
      <div className={styles.groups}>
        {PLACEHOLDER_GROUPS.map((g, i) => {
          const c = groupColor[g.id];
          return (
            <button
              key={g.id}
              type="button"
              className={styles.group}
              style={{ '--group-color': c, '--group-fg': onColor(c) } as CSSProperties}
              aria-label={`Grupo ${g.id} ${g.name}`}
              aria-pressed={i === groupIndex}
              data-selected={i === groupIndex || undefined}
              data-empty={g.sounds.length === 0 || undefined}
              onMouseDown={noMouseFocus}
              onClick={() => selectGroup(i)}
            >
              <span className={styles.groupTop}>
                <span className={styles.letter}>{g.id}</span>
                <span className={styles.chip} />
              </span>
              <span className={styles.groupName}>{g.name}</span>
            </button>
          );
        })}
      </div>

      <div className={styles.soundHead}>
        <span className={styles.title}>Sonido</span>
        <span className={styles.hint}>↑ ↓ · {String(soundIndex + 1).padStart(2, '0')}/16</span>
      </div>
      <div className={styles.soundName}>{sound ?? 'vacío'}</div>
      <div className={styles.engine}>
        {sound ? `${group.engine} · ${sound}` : 'arrastrá un sample'}
      </div>

      <div className={styles.stats}>
        {STATS.map((p) => (
          <div key={p.id} className={styles.stat}>
            <div className={styles.statLabel}>{p.label}</div>
            <div className={styles.statValue}>{formatParam(p, p.default)}</div>
          </div>
        ))}
      </div>

      <div className={styles.actions}>
        <Button
          size="md"
          className={styles.ms}
          active={mute}
          aria-pressed={mute}
          aria-label="Mute del sonido"
          onClick={() => setMute((m) => !m)}
        >
          M
        </Button>
        <Button
          size="md"
          className={styles.ms}
          tone="yellow"
          active={solo}
          aria-pressed={solo}
          aria-label="Solo del sonido"
          onClick={() => setSolo((s) => !s)}
        >
          S
        </Button>
        <span className={styles.choke}>choke —</span>
      </div>
    </Panel>
  );
}
