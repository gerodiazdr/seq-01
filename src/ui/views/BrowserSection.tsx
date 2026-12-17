import { useState } from 'react';
import { useUi } from '../../state/ui';
import { Button } from '../components/Button';
import { noMouseFocus } from '../components/noMouseFocus';
import { Panel } from '../components/Panel';
import { color, groupColor } from '../palette';
import { PLACEHOLDER_GROUPS } from './placeholder';
import styles from './BrowserSection.module.css';

type Tab = 'kits' | 'presets' | 'sonidos' | 'fx';
const TABS: Tab[] = ['kits', 'presets', 'sonidos', 'fx'];

const PENDING: Record<Exclude<Tab, 'kits'>, string> = {
  presets: 'los presets llegan con FM4 y SUBTRACT (Fases 4 y 5)',
  sonidos: 'los modelos de drum llegan en la Fase 2',
  fx: 'los efectos llegan en la Fase 6',
};

const KITS = PLACEHOLDER_GROUPS.filter((g) => g.sounds.length > 0);

/** Browser de kits, presets, sonidos y efectos. En la Fase 0 solo lista los kits. */
export function BrowserSection() {
  const groupIndex = useUi((s) => s.groupIndex);
  const [tab, setTab] = useState<Tab>('kits');
  const [picked, setPicked] = useState<string | null>(null);
  const group = PLACEHOLDER_GROUPS[groupIndex]!;
  const selected = picked ?? group.name;

  return (
    <Panel title="Browser" aside={`→ grupo ${group.id}`}>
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

      {tab === 'kits' ? (
        <ul className={styles.list}>
          {KITS.map((k) => (
            <li key={k.id}>
              <button
                type="button"
                className={styles.item}
                data-selected={k.name === selected || undefined}
                onMouseDown={noMouseFocus}
                onClick={() => setPicked(k.name)}
              >
                <span
                  className={styles.chip}
                  style={{ background: groupColor[k.id] ?? color.line }}
                />
                <span className={styles.itemName}>{k.name}</span>
                <span className={styles.meta}>
                  {k.sounds.length} · {k.kind}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>{PENDING[tab]}</p>
      )}

      <footer className={styles.footer}>↵ cargar · ⇧↵ reemplazar</footer>
    </Panel>
  );
}
