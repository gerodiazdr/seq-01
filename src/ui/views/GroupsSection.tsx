import type { CSSProperties } from 'react';
import { getDrumModel } from '../../audio/engines/drums';
import { formatParam } from '../../audio/params';
import { useProject, toggleSoundMute, toggleSoundSolo } from '../../state/project';
import { groupIsEmpty } from '../../state/projectModel';
import { useSelection } from '../../state/selection';
import { CHANNEL_PARAMS } from '../../state/soundParams';
import { useUi } from '../../state/ui';
import { Button } from '../components/Button';
import { noMouseFocus } from '../components/noMouseFocus';
import { Panel } from '../components/Panel';
import { onColor } from '../color';
import { GROUP_IDS } from '../palette';
import styles from './GroupsSection.module.css';

const LEVEL = CHANNEL_PARAMS.find((p) => p.id === 'level')!;
const PAN = CHANNEL_PARAMS.find((p) => p.id === 'pan')!;

/** Grupos A–H y resumen del sonido seleccionado. */
export function GroupsSection() {
  const groups = useProject((s) => s.project.groups);
  const selectGroup = useUi((s) => s.selectGroup);
  const { gi, si, group, sound } = useSelection();
  const empty = sound.engine.type === 'empty';
  const engine =
    sound.engine.type === 'drum' ? `drum · ${getDrumModel(sound.engine.model).label}` : '';
  const stats = [
    { label: 'level', value: empty ? '—' : formatParam(LEVEL, sound.level) },
    { label: 'pan', value: empty ? '—' : formatParam(PAN, sound.pan) },
    { label: 'send A', value: empty ? '—' : `${Math.round(sound.sendA)}` },
    { label: 'send B', value: empty ? '—' : `${Math.round(sound.sendB)}` },
  ];

  return (
    <Panel title="Grupos" aside={`[ ] · ${GROUP_IDS[gi]} · ${group.name || 'vacío'}`}>
      <div className={styles.groups}>
        {groups.map((g, i) => {
          const letter = GROUP_IDS[i]!;
          const name = g.name || 'vacío';
          return (
            <button
              key={g.id}
              type="button"
              className={styles.group}
              style={{ '--group-color': g.color, '--group-fg': onColor(g.color) } as CSSProperties}
              aria-label={`Grupo ${letter} ${name}`}
              aria-pressed={i === gi}
              data-selected={i === gi || undefined}
              data-empty={groupIsEmpty(g) || undefined}
              onMouseDown={noMouseFocus}
              onClick={() => selectGroup(i)}
            >
              <span className={styles.groupTop}>
                <span className={styles.letter}>{letter}</span>
                <span className={styles.chip} />
              </span>
              <span className={styles.groupName}>{name}</span>
            </button>
          );
        })}
      </div>

      <div className={styles.soundHead}>
        <span className={styles.title}>Sonido</span>
        <span className={styles.hint}>↑ ↓ · {String(si + 1).padStart(2, '0')}/16</span>
      </div>
      <div className={styles.soundName}>{empty ? 'vacío' : sound.name}</div>
      <div className={styles.engine}>{empty ? 'elegí un sonido en el browser' : engine}</div>

      <div className={styles.stats}>
        {stats.map((st) => (
          <div key={st.label} className={styles.stat}>
            <div className={styles.statLabel}>{st.label}</div>
            <div className={styles.statValue}>{st.value}</div>
          </div>
        ))}
      </div>

      <div className={styles.actions}>
        <Button
          size="md"
          className={styles.ms}
          active={sound.mute}
          aria-pressed={sound.mute}
          aria-label="Mute del sonido"
          disabled={empty}
          onClick={() => toggleSoundMute(gi, si)}
        >
          M
        </Button>
        <Button
          size="md"
          className={styles.ms}
          tone="yellow"
          active={sound.solo}
          aria-pressed={sound.solo}
          aria-label="Solo del sonido"
          disabled={empty}
          onClick={() => toggleSoundSolo(gi, si)}
        >
          S
        </Button>
        <span className={styles.choke}>choke {sound.chokeGroup ?? '—'}</span>
      </div>
    </Panel>
  );
}
