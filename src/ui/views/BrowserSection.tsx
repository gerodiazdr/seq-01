import { useEffect, useRef, useState } from 'react';
import { DRUM_MODEL_IDS, getDrumModel, type DrumModelId } from '../../audio/engines/drums';
import { KITS, type Kit } from '../../presets/kits';
import { loadDrumModel, loadKit, loadSound } from '../../state/project';
import { FM4_PRESETS } from '../../presets/fm4';
import { soundFromFm4, soundFromLadder, soundFromSubtract } from '../../presets/defaultProject';
import { SUBTRACT_PRESETS } from '../../presets/subtract';
import { LADDER_PRESETS } from '../../presets/ladder';
import {
  deleteUserPreset,
  parsePresetFile,
  PRESET_EXTENSION,
  presetFile,
  saveUserPreset,
  useUserPresets,
} from '../../persistence/userPresets';
import { loadUserPreset, userPresetFor } from '../../state/presetActions';
import type { UserPreset } from '../../state/projectModel';
import { useUi } from '../../state/ui';
import { downloadBlob, slugify } from '../files';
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

type Item = {
  key: string;
  name: string;
  meta: string;
  chip: string;
  load: () => void;
  user?: UserPreset;
};

/** Browser: kits (se cargan en el grupo) y modelos de drum (se cargan en el pad). */
export function BrowserSection() {
  const { gi, si, group, sound } = useSelection();
  const [tab, setTab] = useState<Tab>('kits');
  // Lo elegido con un click vale solo para la pestaña y el pad donde se eligió.
  const pickContext = `${tab}:${gi}:${si}`;
  const [picked, setPicked] = useState<{ context: string; key: string } | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const userPresets = useUserPresets((st) => st.list);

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
    ...LADDER_PRESETS.map((pr) => ({
      key: `ladder:${pr.name}`,
      name: pr.name,
      meta: 'ladder',
      chip: color.magenta,
      load: () => loadSound(gi, si, soundFromLadder(pr)),
    })),
    // Los propios, primero los más nuevos y marcados como «tuyo».
    ...userPresets.map((pr) => ({
      key: `user:${pr.id}`,
      name: pr.name,
      meta: `${pr.engine} · tuyo`,
      chip: color.ink,
      load: () => loadUserPreset(pr),
      user: pr,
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
        ? userPresetFor(sound)
          ? `user:${userPresetFor(sound)!.id}`
          : sound.engine.type === 'fm4' ||
              sound.engine.type === 'subtract' ||
              sound.engine.type === 'ladder'
            ? `${sound.engine.type}:${sound.name}`
            : undefined
        : sound.engine.type === 'drum'
          ? sound.engine.model
          : undefined;
  const selected = picked?.context === pickContext ? picked.key : current;
  const pickedUser = tab === 'presets' ? items.find((it) => it.key === selected)?.user : undefined;

  const importPreset = async (file: File) => {
    try {
      const p = parsePresetFile(await file.text());
      await saveUserPreset(p);
      useUi
        .getState()
        .showNotice(`Preset «${p.name}» importado`, 'Está en PRESETS, marcado como tuyo.');
    } catch (e) {
      useUi
        .getState()
        .showNotice('No se pudo importar el preset', e instanceof Error ? e.message : String(e));
    }
  };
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
        {tab === 'presets' && (
          <span className={styles.actions}>
            {pickedUser && (
              <>
                <button
                  type="button"
                  className={styles.action}
                  onMouseDown={noMouseFocus}
                  onClick={() =>
                    downloadBlob(
                      new Blob([presetFile(pickedUser)], { type: 'application/json' }),
                      `${slugify(pickedUser.name)}${PRESET_EXTENSION}`,
                    )
                  }
                >
                  exportar
                </button>
                <button
                  type="button"
                  className={styles.action}
                  onMouseDown={noMouseFocus}
                  onClick={() => void deleteUserPreset(pickedUser.id)}
                >
                  borrar
                </button>
              </>
            )}
            <button
              type="button"
              className={styles.action}
              onMouseDown={noMouseFocus}
              onClick={() => fileRef.current?.click()}
            >
              importar
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void importPreset(f);
              }}
            />
          </span>
        )}
      </footer>
    </Panel>
  );
}
