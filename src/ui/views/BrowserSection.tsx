import { useEffect, useRef, useState } from 'react';
import { DRUM_MODEL_IDS, getDrumModel, type DrumModelId } from '../../audio/engines/drums';
import { KITS, type Kit } from '../../presets/kits';
import { loadDrumModel, loadKit, loadSound } from '../../state/project';
import { FM4_PRESETS } from '../../presets/fm4';
import { soundFromFm4, soundFromSubtract } from '../../presets/defaultProject';
import { SUBTRACT_PRESETS } from '../../presets/subtract';
import { useSelection } from '../../state/selection';
import { Button } from '../components/Button';
import { noMouseFocus } from '../components/noMouseFocus';
import { Panel } from '../components/Panel';
import { color, GROUP_IDS } from '../palette';
import { FxChainList } from './FxChainList';
import styles from './BrowserSection.module.css';

type Tab = 'kits' | 'presets' | 'sonidos' | 'fx';
const TABS: Tab[] = ['kits', 'presets', 'sonidos', 'fx'];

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

  const presetItems: Item[] = [
    ...FM4_PRESETS.map((pr) => ({
      key: `fm4:${pr.name}`,
      name: pr.name,
      meta: 'fm4',
      chip: color.green,
      load: () => loadSound(gi, si, soundFromFm4(pr)),
    })),
    ...SUBTRACT_PRESETS.map((pr) => ({
      key: `subtract:${pr.name}`,
      name: pr.name,
      meta: 'subtract',
      chip: color.yellow,
      load: () => loadSound(gi, si, soundFromSubtract(pr)),
    })),
  ];
  const items =
    tab === 'kits'
      ? KITS.map(kitItem)
      : tab === 'sonidos'
        ? DRUM_MODEL_IDS.map(modelItem)
        : tab === 'presets'
          ? presetItems
          : [];
  const current =
    tab === 'kits'
      ? KITS.find((k) => k.name === group.name)?.id
      : tab === 'presets'
        ? sound.engine.type === 'fm4' || sound.engine.type === 'subtract'
          ? `${sound.engine.type}:${sound.name}`
          : undefined
        : sound.engine.type === 'drum'
          ? sound.engine.model
          : undefined;
  const selected = picked?.context === pickContext ? picked.key : current;
  useEffect(() => {
    listRef.current?.querySelector('[data-selected]')?.scrollIntoView({ block: 'nearest' });
  }, [selected, tab]);

  const toPad = tab === 'sonidos' || tab === 'presets';
  const target =
    tab === 'fx'
      ? `${GROUP_IDS[gi]} · ${String(si + 1).padStart(2, '0')}`
      : toPad
        ? `→ pad ${String(si + 1).padStart(2, '0')}`
        : `→ grupo ${GROUP_IDS[gi]}`;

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

      {tab === 'fx' ? (
        <FxChainList />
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
        {tab === 'fx'
          ? 'click: editar con los encoders · encoder 1 elige el efecto'
          : `doble click: cargar en ${toPad ? 'el pad' : 'el grupo'}`}
      </footer>
    </Panel>
  );
}
