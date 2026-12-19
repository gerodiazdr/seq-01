import { plain } from '../../audio/params';
import { useProject } from '../../state/project';
import { formatStripFilter } from '../../state/soundParams';
import { slotSummary, targetKey, targetSlot, type FxTarget } from '../../state/fxTarget';
import { useSelection } from '../../state/selection';
import { useUi } from '../../state/ui';
import { noMouseFocus } from '../components/noMouseFocus';
import styles from './BrowserSection.module.css';

type Row = { section?: string; target: FxTarget; label: string; value: string };

/** Pestaña FX del browser: la cadena del sonido seleccionado; un click elige qué editan los encoders. */
export function FxChainList() {
  const { gi, si, group, sound } = useSelection();
  const project = useProject((s) => s.project);
  const fxTarget = useUi((s) => s.fxTarget);
  const setFxTarget = useUi((s) => s.setFxTarget);
  const slot = (t: FxTarget) => slotSummary(targetSlot(project, gi, si, t));
  const tira = [
    sound.strip.filter !== 0 ? formatStripFilter(sound.strip.filter) : '',
    sound.strip.drive > 0 ? `drive ${Math.round(sound.strip.drive)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const rows: Row[] = [
    { section: 'TIRA', target: { scope: 'strip' }, label: '·', value: tira || 'plana' },
    ...[0, 1, 2].map((i): Row => ({
      section: i === 0 ? 'SONIDO' : undefined,
      target: { scope: 'sound', slot: i },
      label: String(i + 1),
      value: slot({ scope: 'sound', slot: i }),
    })),
    {
      section: 'SENDS',
      target: { scope: 'sendA' },
      label: 'A',
      value: `reverb · ${Math.round(sound.sendA)}`,
    },
    { target: { scope: 'sendB' }, label: 'B', value: `delay · ${Math.round(sound.sendB)}` },
    ...[0, 1, 2].map((i): Row => ({
      section: i === 0 ? 'GRUPO' : undefined,
      target: { scope: 'group', slot: i },
      label: String(i + 1),
      value: slot({ scope: 'group', slot: i }),
    })),
    { target: { scope: 'groupMix' }, label: '·', value: `nivel ${plain(group.level)} dB` },
    ...[0, 1, 2].map((i): Row => ({
      section: i === 0 ? 'MASTER' : undefined,
      target: { scope: 'master', slot: i },
      label: String(i + 1),
      value: slot({ scope: 'master', slot: i }),
    })),
    {
      target: { scope: 'masterMix' },
      label: '·',
      value: `limiter ${plain(project.master.ceiling ?? -1)} dB`,
    },
  ];
  const selected = fxTarget ? targetKey(fxTarget) : null;
  return (
    <ul className={styles.list}>
      {rows.map((r) => (
        <li key={targetKey(r.target)}>
          {r.section && <span className={styles.section}>{r.section}</span>}
          <button
            type="button"
            className={styles.item}
            data-selected={targetKey(r.target) === selected || undefined}
            data-empty={r.value === 'vacío' || r.value === 'plana' || undefined}
            onMouseDown={noMouseFocus}
            onClick={() => setFxTarget(targetKey(r.target) === selected ? null : r.target)}
          >
            <span className={styles.slotLabel}>{r.label}</span>
            <span className={styles.itemName}>{r.value}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
