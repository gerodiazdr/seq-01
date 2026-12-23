import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  CELLS_PER_PAGE,
  cellCount,
  eventsAt,
  GRID_RESOLUTIONS,
  GRID_TICKS,
  nudgeOf,
  pageCount,
} from '../../sequencer/ops';
import { toggleSoundMute, toggleSoundSolo, useProject } from '../../state/project';
import { barsOf, MAX_PATTERN_BARS, type Pattern } from '../../state/projectModel';
import { useSelection } from '../../state/selection';
import {
  editSlot,
  renamePattern,
  selectPattern,
  setCellVelocity,
  setPatternBars,
  toggleStepAt,
} from '../../state/sequencerActions';
import { cycle, useSettings } from '../../state/settings';
import { useTransport } from '../../state/transport';
import { useUi, type SeqView } from '../../state/ui';
import { captureScene, launchOrJump } from '../../state/songActions';
import { SongView } from './SongView';
import { MixView } from './MixView';
import { PanelView } from './PanelView';
import { Button } from '../components/Button';
import { noMouseFocus } from '../components/noMouseFocus';
import { onPlayhead } from '../playhead';
import { mix } from '../color';
import { color } from '../palette';
import { PianoRoll } from './PianoRoll';
import { playheadX } from './sequencerLayout';
import { CONDITION_LABEL } from '../../sequencer/conditions';
import { generatePreview } from '../../state/generateActions';
import { TICKS_PER_16TH } from '../../audio/scheduler/timing';
import styles from './SequencerSection.module.css';

const VIEWS: { id: SeqView; label: string }[] = [
  { id: 'grid', label: 'GRID' },
  { id: 'roll', label: 'PIANO ROLL' },
  { id: 'song', label: 'SONG' },
  { id: 'mix', label: 'MIX' },
  { id: 'panel', label: 'PANEL' },
];

const SLOTS = Array.from({ length: 16 }, (_, i) => i);
const CELLS = Array.from({ length: CELLS_PER_PAGE }, (_, i) => i);

type Drag = {
  row: number;
  cell: number;
  y: number;
  velocity: number;
  hadEvents: boolean;
  moved: boolean;
};

/** Celda de la grilla: barras de velocity (una por ratchet), probabilidad y nudge. */
function Cell({
  pattern,
  row,
  cell,
  step,
  tint,
  selected,
  off,
  preview,
}: {
  pattern: Pattern | null;
  row: number;
  cell: number;
  step: number;
  tint: string;
  selected: boolean;
  /** Fuera del largo propio de la fila: no suena. */
  off: boolean;
  /** Preview de GENERAR en la fila elegida: true = golpe, false = vacío, null = sin preview. */
  preview: boolean | null;
}) {
  const evs = pattern ? eventsAt(pattern, row, cell, step) : [];
  const e = evs[0];
  if (preview !== null)
    return (
      <span
        className={styles.cell}
        data-cell={cell}
        data-preview={preview || undefined}
        data-off={off || undefined}
      />
    );
  if (!e)
    return (
      <span
        className={styles.cell}
        data-cell={cell}
        data-selected={selected || undefined}
        data-off={off || undefined}
      />
    );
  const prob = e.probability < 100;
  const fill = prob ? mix(tint, color.panel, 0.45) : tint;
  const nudge = pattern ? nudgeOf(e, step, cellCount(pattern, step)) : 0;
  return (
    <span
      className={styles.cell}
      data-cell={cell}
      data-on
      data-selected={selected || undefined}
      data-off={off || undefined}
    >
      <span
        className={styles.bars}
        style={{
          height: `${Math.max(4, Math.round((13 * e.velocity) / 127))}px`,
          transform: `translateX(${(nudge / 100) * 47}px)`,
        }}
      >
        {Array.from({ length: e.ratchet }, (_, i) => (
          <span key={i} className={styles.bar} style={{ background: fill }} />
        ))}
      </span>
      {e.cond && e.cond !== 'always' && (
        <span className={styles.cond}>{CONDITION_LABEL[e.cond]}</span>
      )}
      {prob && <span className={styles.prob}>{e.probability}%</span>}
    </span>
  );
}

/** Secuenciador: patterns del grupo, grilla de pasos de 16 celdas por página y escenas. */
export function SequencerSection() {
  const { gi, si: soundIndex, group } = useSelection();
  const ui = useUi.getState();
  const seqPage = useUi((s) => s.seqPage);
  const selectedStep = useUi((s) => s.selectedStep);
  const scene = useUi((s) => s.scene);
  const scenes = useProject((s) => s.project.scenes);
  const current = useProject((s) => s.project.currentPatterns[gi] ?? null);
  const queued = useTransport((s) => s.queued[gi]);
  const grid = useSettings((s) => s.grid);
  const view = useUi((s) => s.seqView);
  const setView = useUi((s) => s.setSeqView);
  const [renaming, setRenaming] = useState(false);
  const stepsRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const generate = useUi((s) => s.generate);
  // Preview de GENERAR: pasos de 1/16 con golpe en la fila del sonido elegido (y su largo).
  const preview = generate ? generatePreview() : null;
  const drag = useRef<Drag | null>(null);

  const slot = queued ?? current ?? 0;
  const pattern = group.patterns[slot] ?? null;
  const step = GRID_TICKS[grid];
  const pages = pattern ? pageCount(pattern, step) : 1;
  const page = Math.min(seqPage, pages - 1);
  const bars = pattern ? barsOf(pattern) : 1;

  // El playhead se mueve por refs y transform: la grilla no se re-renderiza. Las filas
  // con largo propio marcan su propia posición (polimetría; punto de falla 34).
  const ownLengths = pattern?.soundLength ?? [];
  const ownKey = ownLengths.join(',');
  useEffect(() => {
    if (view !== 'grid') return;
    let lit: Element | null = null;
    let rowLit: Element[] = [];
    const lens = ownKey.split(',').map((x) => (x ? Number(x) : null));
    return onPlayhead((tick, phases) => {
      const line = lineRef.current;
      lit?.removeAttribute('data-play');
      lit = null;
      for (const el of rowLit) el.removeAttribute('data-rowplay');
      rowLit = [];
      if (tick !== null && phases) {
        lens.forEach((len, row) => {
          if (!len || phases[row] === undefined) return;
          const c = Math.floor(phases[row]! / step);
          if (Math.floor(c / CELLS_PER_PAGE) !== page) return;
          const cells = rowsRef.current?.children[row]?.querySelector('[data-cells]');
          const el = cells?.children[c % CELLS_PER_PAGE];
          if (el) {
            el.setAttribute('data-rowplay', '');
            rowLit.push(el);
          }
        });
      }
      const cell = tick === null ? -1 : Math.floor(tick / step);
      const visible = cell >= 0 && Math.floor(cell / CELLS_PER_PAGE) === page;
      if (visible) {
        lit = stepsRef.current?.children[cell % CELLS_PER_PAGE] ?? null;
        lit?.setAttribute('data-play', '');
      }
      if (!line) return;
      line.hidden = !visible;
      if (visible) line.style.transform = `translateX(${playheadX(cell % CELLS_PER_PAGE)}px)`;
    });
  }, [view, step, page, ownKey]);

  const onCellDown = (e: ReactPointerEvent<HTMLDivElement>, row: number) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-cell]');
    if (!target || e.button !== 0) return;
    const cell = page * CELLS_PER_PAGE + Number(target.dataset.cell);
    e.stopPropagation();
    if (e.shiftKey) {
      ui.selectSound(row);
      ui.selectStep(cell);
      return;
    }
    const evs = pattern ? eventsAt(pattern, row, cell, step) : [];
    useProject.getState().beginGesture();
    if (!evs.length) toggleStepAt(gi, row, cell);
    const velocity = evs[0]?.velocity ?? ui.velocity;
    drag.current = { row, cell, y: e.clientY, velocity, hadEvents: evs.length > 0, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onCellMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dy) < 3) return;
    d.moved = true;
    setCellVelocity(gi, d.row, d.cell, d.velocity - dy * 0.75);
  };

  const onCellUp = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    if (d.hadEvents && !d.moved) toggleStepAt(gi, d.row, d.cell);
    useProject.getState().endGesture();
  };

  const slotState = (i: number) => {
    if (i === queued) return 'queued';
    if (i === current) return 'cur';
    return group.patterns[i]?.events.length ? 'has' : undefined;
  };

  return (
    <section className={styles.panel}>
      <header className={styles.header}>
        <div className={styles.views} role="tablist">
          {VIEWS.map((v) => (
            <Button
              key={v.id}
              className={styles.view}
              quiet
              role="tab"
              aria-selected={v.id === view}
              active={v.id === view}
              onClick={() => setView(v.id)}
            >
              {v.label}
            </Button>
          ))}
        </div>
        <div className={styles.patterns}>
          <span className={styles.title}>Pattern</span>
          {SLOTS.map((i) => (
            <button
              key={i}
              type="button"
              className={styles.patternSlot}
              data-state={slotState(i)}
              aria-label={`Pattern ${i + 1}${group.patterns[i] ? ` ${group.patterns[i]!.name}` : ''}`}
              onMouseDown={noMouseFocus}
              onClick={() => {
                selectPattern(gi, i);
                useUi.getState().showPatternSummary();
              }}
              onDoubleClick={() => setRenaming(true)}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <div className={styles.where}>
          {renaming ? (
            <input
              className={styles.rename}
              defaultValue={pattern?.name ?? `pattern ${slot + 1}`}
              autoFocus
              maxLength={24}
              aria-label="Nombre del pattern"
              onBlur={(e) => {
                renamePattern(gi, editSlot(gi), e.currentTarget.value);
                setRenaming(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'Escape') setRenaming(false);
              }}
            />
          ) : (
            <button
              type="button"
              className={styles.nameButton}
              onMouseDown={noMouseFocus}
              onClick={() => setRenaming(true)}
              title="Renombrar"
            >
              {pattern?.name ?? 'vacío'}
            </button>
          )}
          <span className={styles.pager}>
            <button
              type="button"
              className={styles.link}
              onMouseDown={noMouseFocus}
              disabled={page <= 0}
              onClick={() => ui.setSeqPage(page - 1)}
              aria-label="Página anterior"
            >
              ‹
            </button>
            {grid === '1/16' ? 'COMPÁS' : 'PÁG'} {page + 1}/{pages}
            <button
              type="button"
              className={styles.link}
              onMouseDown={noMouseFocus}
              disabled={page >= pages - 1}
              onClick={() => ui.setSeqPage(page + 1)}
              aria-label="Página siguiente"
            >
              ›
            </button>
          </span>
          <button
            type="button"
            className={styles.linkStrong}
            onMouseDown={noMouseFocus}
            onClick={() => useSettings.getState().set({ grid: cycle(GRID_RESOLUTIONS, grid) })}
            title="Cambiar la grilla"
          >
            grilla {grid}
          </button>
          <button
            type="button"
            className={styles.linkStrong}
            onMouseDown={noMouseFocus}
            onClick={(e) =>
              setPatternBars(gi, e.shiftKey ? bars - 1 : bars >= MAX_PATTERN_BARS ? 1 : bars + 1)
            }
            title="Largo del pattern (Shift: acortar)"
          >
            {bars} {bars === 1 ? 'compás' : 'compases'}
          </button>
        </div>
      </header>

      <div className={styles.body}>
        {view === 'grid' ? (
          <div className={styles.grid}>
            <span ref={lineRef} className={styles.playhead} hidden />
            <div className={styles.stepHead}>
              <span className={styles.rowLabel}>SONIDO</span>
              <div ref={stepsRef} className={styles.steps}>
                {CELLS.map((i) => (
                  <span key={i} className={styles.step}>
                    {page * CELLS_PER_PAGE + i + 1}
                  </span>
                ))}
              </div>
            </div>
            <div className={styles.rows} ref={rowsRef}>
              {SLOTS.map((row) => {
                const sound = group.sounds[row]!;
                const name = sound.engine.type === 'empty' ? null : sound.name;
                const anySolo = group.sounds.some((s) => s.solo);
                const dim = sound.mute || (anySolo && !sound.solo);
                const tint = dim ? mix(group.color, color.panel, 0.7) : group.color;
                return (
                  <div
                    key={row}
                    className={styles.row}
                    data-selected={row === soundIndex || undefined}
                    data-empty={!name || undefined}
                    data-muted={dim || undefined}
                    onPointerDown={() => ui.selectSound(row)}
                  >
                    <span className={styles.idx}>{String(row + 1).padStart(2, '0')}</span>
                    <span className={styles.name}>
                      {name ?? 'vacío'}
                      {pattern?.soundLength[row] ? (
                        <span className={styles.rowLen} title="largo propio (pasos)">
                          ·{pattern.soundLength[row]}
                        </span>
                      ) : null}
                    </span>
                    <Button
                      size="xs"
                      className={styles.ms}
                      active={sound.mute}
                      aria-pressed={sound.mute}
                      aria-label={`Mute ${name ?? row + 1}`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => toggleSoundMute(gi, row)}
                    >
                      M
                    </Button>
                    <Button
                      size="xs"
                      className={styles.ms}
                      tone="yellow"
                      active={sound.solo}
                      aria-pressed={sound.solo}
                      aria-label={`Solo ${name ?? row + 1}`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => toggleSoundSolo(gi, row)}
                    >
                      S
                    </Button>
                    <div
                      className={styles.cells}
                      data-cells
                      data-disabled={!name || undefined}
                      onPointerDown={name ? (e) => onCellDown(e, row) : undefined}
                      onPointerMove={onCellMove}
                      onPointerUp={onCellUp}
                      onPointerCancel={onCellUp}
                    >
                      {CELLS.map((c) => (
                        <Cell
                          key={c}
                          pattern={pattern}
                          row={row}
                          cell={page * CELLS_PER_PAGE + c}
                          step={step}
                          tint={tint}
                          selected={
                            row === soundIndex && selectedStep === page * CELLS_PER_PAGE + c
                          }
                          off={
                            preview && row === soundIndex
                              ? (page * CELLS_PER_PAGE + c) * step >=
                                generate!.steps * TICKS_PER_16TH
                              : !!pattern?.soundLength[row] &&
                                (page * CELLS_PER_PAGE + c) * step >=
                                  pattern.soundLength[row]! * TICKS_PER_16TH
                          }
                          preview={
                            preview && row === soundIndex
                              ? step === TICKS_PER_16TH && preview.has(page * CELLS_PER_PAGE + c)
                              : null
                          }
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : view === 'roll' ? (
          <PianoRoll />
        ) : view === 'mix' ? (
          <MixView />
        ) : view === 'panel' ? (
          <PanelView />
        ) : (
          <SongView />
        )}
      </div>

      <footer className={styles.scenes}>
        <span className={styles.title}>Escenas</span>
        {SLOTS.map((i) => {
          const sc = scenes[i];
          // El primer slot libre guarda lo que suena como escena nueva.
          const capture = !sc && i === scenes.length;
          return (
            <button
              key={i}
              type="button"
              className={styles.sceneSlot}
              data-state={sc ? (i === scene ? 'cur' : 'has') : undefined}
              disabled={!sc && !capture}
              title={capture ? 'Guardar lo que suena como escena nueva' : undefined}
              onMouseDown={noMouseFocus}
              onClick={() => (sc ? launchOrJump(i) : captureScene())}
            >
              <span className={styles.sceneNum}>{i + 1}</span>
              <span className={styles.sceneName}>{sc?.name ?? (capture ? '+' : '—')}</span>
            </button>
          );
        })}
      </footer>
    </section>
  );
}
