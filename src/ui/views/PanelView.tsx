import type { CSSProperties, DragEvent } from 'react';
import { formatParam, toNormalized } from '../../audio/params';
import { useUserPresets } from '../../persistence/userPresets';
import { assignMainParam, clearMainSlot } from '../../state/mainActions';
import {
  initSound,
  isEdited,
  presetEngine,
  presetOf,
  toggleCompare,
} from '../../state/presetActions';
import { setSoundParam, useProject } from '../../state/project';
import { useSelection } from '../../state/selection';
import { mainIds, readParam, soundParamPages, type SoundParam } from '../../state/soundParams';
import { useUi } from '../../state/ui';
import { noMouseFocus } from '../components/noMouseFocus';
import { useValueGesture } from '../components/useValueGesture';
import { encoderColor } from '../palette';
import styles from './PanelView.module.css';

const DRAG_TYPE = 'application/x-seq01-param';
const gestures = {
  onGestureStart: () => useProject.getState().beginGesture(),
  onGestureEnd: () => useProject.getState().endGesture(),
};

/** Arco de 270° de un knob (de −135° a +135°). */
function arc(n: number, r: number): string {
  const a0 = (-225 * Math.PI) / 180;
  const a1 = a0 + n * ((270 * Math.PI) / 180);
  const x0 = 14 + r * Math.cos(a0);
  const y0 = 14 + r * Math.sin(a0);
  const x1 = 14 + r * Math.cos(a1);
  const y1 = 14 + r * Math.sin(a1);
  return `M ${x0} ${y0} A ${r} ${r} 0 ${n > 2 / 3 ? 1 : 0} 1 ${x1} ${y1}`;
}

/** Knob chico de la vista PANEL: drag vertical, rueda, ⇧ fino, doble click = default. */
function Knob({
  spec,
  value,
  tint,
  slot,
  armed,
  onPress,
  onChange,
}: {
  spec: SoundParam;
  value: number;
  tint: string | null;
  slot: number;
  armed: boolean;
  onPress: () => void;
  onChange: (v: number) => void;
}) {
  const { ref, handlers } = useValueGesture<HTMLDivElement>({
    spec,
    value,
    onChange,
    onPress,
    dragRangePx: 140,
    ...gestures,
  });
  const n = toNormalized(spec, value);
  const color = tint ?? 'var(--c-ink)';
  const a = ((-225 + n * 270) * Math.PI) / 180;
  return (
    <div className={styles.knob} data-armed={armed || undefined}>
      <div
        ref={ref}
        className={styles.dial}
        role="slider"
        tabIndex={0}
        aria-label={spec.label}
        aria-valuemin={spec.min}
        aria-valuemax={spec.max}
        aria-valuenow={value}
        aria-valuetext={formatParam(spec, value)}
        style={{ '--knob': color } as CSSProperties}
        {...handlers}
      >
        <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
          <path d={arc(1, 11)} className={styles.track} />
          {n > 0.002 && <path d={arc(n, 11)} className={styles.value} />}
          <line
            x1={14}
            y1={14}
            x2={14 + 7 * Math.cos(a)}
            y2={14 + 7 * Math.sin(a)}
            className={styles.needle}
          />
        </svg>
        {slot >= 0 && <span className={styles.slot}>{slot + 1}</span>}
      </div>
      <span className={styles.knobValue}>{formatParam(spec, value)}</span>
      <span
        className={styles.knobLabel}
        draggable
        title="Arrastrá a una ranura de la MAIN"
        onDragStart={(e) => {
          e.dataTransfer.setData(DRAG_TYPE, spec.id);
          e.dataTransfer.effectAllowed = 'copy';
        }}
      >
        {spec.label}
      </span>
    </div>
  );
}

/** Orden de LADDER: el flujo de la voz arriba (OSC → MIX → FILTER), modulación abajo. */
const LADDER_ROWS = [
  ['OSC', 'MIX', 'FILTER', 'VOZ', 'SONIDO'],
  ['F-EG', 'A-EG', 'LFO', 'MOD'],
];
const FLOW = new Set(['OSC', 'MIX']);

/**
 * Vista PANEL (spec §7): el sonido elegido entero, como el frente de un instrumento. Las
 * secciones salen del schema (LADDER trae su propio orden); la de la página activa toma
 * los colores de los encoders. A la derecha, la MAIN propia.
 */
export function PanelView() {
  const { gi, si, sound } = useSelection();
  useProject((s) => s.project);
  useUserPresets((s) => s.list);
  const paramPage = useUi((s) => s.paramPage);
  const armed = useUi((s) => s.armedEncoder);
  const compare = useUi((s) => s.compare);
  const assigning = useUi((s) => s.mainAssign);
  const ui = useUi.getState();

  if (sound.engine.type === 'empty') {
    return (
      <div className={styles.empty}>
        <span>Pad vacío</span>
        <span className={styles.muted}>Cargá un sonido o un preset desde el browser.</span>
      </div>
    );
  }

  const pages = soundParamPages(sound);
  const ids = mainIds(sound) ?? [];
  const ref = presetOf(sound);
  const edited = ref ? isEdited(sound, ref) : false;
  const side = compare?.soundId === sound.id ? compare.side : null;
  const activePage = Math.min(paramPage, pages.length - 1);
  const byName = new Map(pages.map((pg, i) => [pg.name, i] as const));
  const sections = pages.map((pg, i) => ({ pg, i })).filter((x) => x.pg.name !== 'MAIN');
  const rows =
    sound.engine.type === 'ladder'
      ? LADDER_ROWS.map((r) =>
          r.flatMap((name) => {
            const i = byName.get(name);
            return i === undefined ? [] : [{ pg: pages[i]!, i }];
          }),
        )
      : [sections];
  const allParams = pages.flatMap((pg) => pg.params).filter((p): p is SoundParam => p !== null);
  const specOf = (id: string | null) => (id ? allParams.find((p) => p.id === id) : undefined);

  const onDrop = (slot: number) => (e: DragEvent) => {
    const id = e.dataTransfer.getData(DRAG_TYPE);
    if (!id) return;
    e.preventDefault();
    assignMainParam(id, slot);
  };

  return (
    <div className={styles.panel}>
      <header className={styles.head}>
        <span className={styles.title}>PRESET</span>
        <span className={styles.preset}>{ref?.name ?? sound.name ?? 'sin preset'}</span>
        {ref?.source === 'user' && <span className={styles.badge}>tuyo</span>}
        {edited && <span className={styles.edited}>editado</span>}
        {side && (
          <span className={styles.side}>
            suena: {side === 'preset' ? 'el preset' : 'tus cambios'}
          </span>
        )}
        <span className={styles.spacer} />
        <button
          type="button"
          className={styles.button}
          aria-pressed={side !== null}
          disabled={!ref || (!edited && side === null)}
          onMouseDown={noMouseFocus}
          onClick={() => toggleCompare()}
          title="Alterna entre el preset cargado y tus cambios, sin perder nada"
        >
          Comparar
        </button>
        <button
          type="button"
          className={styles.button}
          onMouseDown={noMouseFocus}
          onClick={initSound}
          title="Todos los parámetros a su valor por defecto"
        >
          Init
        </button>
        <button
          type="button"
          className={styles.primary}
          disabled={!presetEngine(sound) || sound.engine.type === 'sampler'}
          onMouseDown={noMouseFocus}
          onClick={() => ui.setModal('savePreset')}
          title="Guardar preset (Mod ↵)"
        >
          Guardar preset
        </button>
      </header>

      <div className={styles.body}>
        <div className={styles.sections}>
          {rows.map((row, r) => (
            <div key={r} className={styles.row}>
              {row.map(({ pg, i }, k) => {
                const active = i === activePage;
                const cols = Math.max(1, Math.ceil(pg.params.filter(Boolean).length / 2));
                return (
                  <div key={pg.name} className={styles.sectionWrap}>
                    {k > 0 &&
                      sound.engine.type === 'ladder' &&
                      r === 0 &&
                      FLOW.has(row[k - 1]!.pg.name) && (
                        <span className={styles.flow} aria-hidden="true">
                          →
                        </span>
                      )}
                    <section
                      className={styles.section}
                      data-active={active || undefined}
                      style={{ '--cols': cols } as CSSProperties}
                    >
                      <h3 className={styles.sectionTitle}>{pg.name}</h3>
                      <div className={styles.grid}>
                        {pg.params.map((p, e) =>
                          p ? (
                            <Knob
                              key={p.id}
                              spec={p}
                              value={readParam(sound, p)}
                              tint={active ? encoderColor(e) : null}
                              slot={ids.indexOf(p.id)}
                              armed={active && armed === e}
                              onPress={() => {
                                ui.setParamPage(i);
                                ui.armEncoder(e);
                              }}
                              onChange={(v) => {
                                setSoundParam(gi, si, p, v);
                                ui.touchParam({
                                  label: p.label,
                                  text: formatParam(p, v),
                                  encoder: e,
                                  n: toNormalized(p, v),
                                });
                              }}
                            />
                          ) : null,
                        )}
                      </div>
                    </section>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <aside className={styles.main} data-assigning={assigning ? true : undefined}>
          <div className={styles.mainHead}>
            <span className={styles.title}>MAIN PROPIA</span>
            <span className={styles.muted}>
              {assigning ? `${assigning.label}: 5–8 · ⇧5–8` : 'Mod+F o arrastrá un knob'}
            </span>
          </div>
          <div className={styles.slots}>
            {Array.from({ length: 8 }, (_, slot) => {
              const spec = specOf(ids[slot] ?? null);
              return (
                <div
                  key={slot}
                  className={styles.mainSlot}
                  data-filled={spec ? true : undefined}
                  style={{ '--slot': encoderColor(slot) } as CSSProperties}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault();
                  }}
                  onDrop={onDrop(slot)}
                >
                  <span className={styles.slotNum}>{slot + 1}</span>
                  <span className={styles.slotLabel}>{spec?.label ?? 'vacía'}</span>
                  {spec && (
                    <span className={styles.slotValue}>
                      {formatParam(spec, readParam(sound, spec))}
                    </span>
                  )}
                  {spec && (
                    <button
                      type="button"
                      className={styles.clear}
                      aria-label={`Vaciar la ranura ${slot + 1}`}
                      onMouseDown={noMouseFocus}
                      onClick={() => clearMainSlot(slot)}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
