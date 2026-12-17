import { useEffect, useRef, useState } from 'react';
import { DRUM_MODEL_IDS, getDrumModel, type DrumModelId } from '../../audio/engines/drums';
import { KITS, type Kit } from '../../presets/kits';
import { loadDrumModel, loadKit } from '../../state/project';
import { useSelection } from '../../state/selection';
import { Button } from '../components/Button';
import { noMouseFocus } from '../components/noMouseFocus';
import { Panel } from '../components/Panel';
import { color, GROUP_IDS } from '../palette';
import styles from './BrowserSection.module.css';

type Tab = 'kits' | 'presets' | 'sonidos' | 'fx';
const TABS: Tab[] = ['kits', 'presets', 'sonidos', 'fx'];

const PENDING: Record<'presets' | 'fx', string> = {
  presets: 'los presets llegan con FM4 y SUBTRACT (Fases 4 y 5)',
  fx: 'los efectos llegan en la Fase 6',
};

const KIT_COLORS: Record<string, string> = {
  boom: color.orange,
  punch: color.blue,
  extras: color.violet,
};

type Item = { key: string; name: string; meta: string; chip: string; load: () => void };

/** Browser: kits (se cargan en el grupo) y modelos de drum (se cargan en el pad). */
export function BrowserSection() {
  const { gi, si, group, sound } = useSelection();
  const [tab, setTab] = useState<Tab>('kits');
  // Lo elegido con un click vale solo para la pestaña y el pad donde se eligió.
  const pickContext = `${tab}:${gi}:${si}`;
  const [picked, setPicked] = useState<{ context: string; key: string } | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const kitItem = (k: Kit): Item => ({
    key: k.id,
    name: k.name,
    meta: `${k.sounds.length} · ${k.kind}`,
    chip: KIT_COLORS[k.id] ?? color.line,
    load: () => loadKit(gi, k),
  });
  const modelItem = (id: DrumModelId): Item => ({
    key: id,
    name: getDrumModel(id).label,
    meta: 'drum',
    chip: group.color,
    load: () => loadDrumModel(gi, si, id),
  });

  const items =
    tab === 'kits' ? KITS.map(kitItem) : tab === 'sonidos' ? DRUM_MODEL_IDS.map(modelItem) : [];
  const current =
    tab === 'kits'
      ? KITS.find((k) => k.name === group.name)?.id
      : sound.engine.type === 'drum'
        ? sound.engine.model
        : undefined;
  const selected = picked?.context === pickContext ? picked.key : current;
  useEffect(() => {
    listRef.current?.querySelector('[data-selected]')?.scrollIntoView({ block: 'nearest' });
  }, [selected, tab]);

  const target =
    tab === 'sonidos' ? `→ pad ${String(si + 1).padStart(2, '0')}` : `→ grupo ${GROUP_IDS[gi]}`;

  return (
    <Panel title="Browser" aside={target} className={styles.panel}>
      <div className={styles.tabs} role="tablist">
        {TABS.map((t) => (
          <Button
            key={t}
            className={styles.tab}
            quiet
            role="tab"
            aria-selected={t === tab}
            active={t === tab}
            onClick={() => setTab(t)}
          >
            {t.toUpperCase()}
          </Button>
        ))}
      </div>

      {tab === 'presets' || tab === 'fx' ? (
        <p className={styles.empty}>{PENDING[tab]}</p>
      ) : (
        <ul ref={listRef} className={styles.list}>
          {items.map((it) => (
            <li key={it.key}>
              <button
                type="button"
                className={styles.item}
                data-selected={it.key === selected || undefined}
                onMouseDown={noMouseFocus}
                onClick={() => setPicked({ context: pickContext, key: it.key })}
                onDoubleClick={it.load}
              >
                <span className={styles.chip} style={{ background: it.chip }} />
                <span className={styles.itemName}>{it.name}</span>
                <span className={styles.meta}>{it.meta}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <footer className={styles.footer}>
        doble click: cargar en {tab === 'sonidos' ? 'el pad' : 'el grupo'}
      </footer>
    </Panel>
  );
}
