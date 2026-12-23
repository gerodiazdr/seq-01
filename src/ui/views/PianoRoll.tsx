import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { noteName } from '../../audio/params';
import { CELLS_PER_PAGE, GRID_TICKS } from '../../sequencer/ops';
import { useProject } from '../../state/project';
import { useSelection } from '../../state/selection';
import { addNote, deleteNote, editSlot, updateNote } from '../../state/sequencerActions';
import { useSettings } from '../../state/settings';
import { useTransport } from '../../state/transport';
import { useUi } from '../../state/ui';
import { mix } from '../color';
import { onPlayhead } from '../playhead';
import { color } from '../palette';
import styles from './PianoRoll.module.css';

const ROWS = 24;
const ROW_H = 11;
const W = 944;
const COL_W = W / CELLS_PER_PAGE;
const BLACK = new Set([1, 3, 6, 8, 10]);
const EDGE = 6;

type Drag =
  | { kind: 'move'; id: string; x: number; y: number; tick: number; note: number; moved: boolean }
  | { kind: 'stretch'; id: string; x: number; length: number }
  | { kind: 'draw'; id: string; x: number; length: number }
  | { kind: 'vel'; id: string; y: number; velocity: number };

/** Piano roll de los sonidos melódicos (FM4, SUBTRACT, sampler): notas con altura y duración. */
export function PianoRoll() {
  const { gi, si, group, sound } = useSelection();
  const seqPage = useUi((s) => s.seqPage);
  const velocity = useUi((s) => s.velocity);
  const grid = useSettings((s) => s.grid);
  useTransport((s) => s.queued[gi]);
  useProject((s) => s.project.currentPatterns[gi]);
  const step = GRID_TICKS[grid];
  const pattern = group.patterns[editSlot(gi)] ?? null;
  const notes = (pattern?.events ?? []).filter((e) => e.sound === si);
  const [lo, setLo] = useState(() => Math.max(0, (notes[0]?.note ?? sound.rootNote) - 10));
  const [selected, setSelected] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  const drag = useRef<Drag | null>(null);
  // Con pointer capture el doble click llega a la grilla: se usa la nota del último pointerdown.
  const lastDownNote = useRef<string | null>(null);
  const top = lo + ROWS - 1;
  const pageStart = seqPage * CELLS_PER_PAGE * step;
  const pageTicks = CELLS_PER_PAGE * step;
  const melodic =
    sound.engine.type === 'fm4' ||
    sound.engine.type === 'subtract' ||
    sound.engine.type === 'ladder' ||
    sound.engine.type === 'sampler';

  useEffect(() => {
    return onPlayhead((tick) => {
      const line = lineRef.current;
      if (!line) return;
      const visible = tick !== null && tick >= pageStart && tick < pageStart + pageTicks;
      line.hidden = !visible;
      if (visible) line.style.transform = `translateX(${((tick - pageStart) / step) * COL_W}px)`;
    });
  }, [pageStart, pageTicks, step]);

  // Rueda sobre el roll: sube o baja el rango de notas (Shift: de a octava).
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const d = (e.deltaY || e.deltaX) > 0 ? -1 : 1;
      setLo((v) => Math.max(0, Math.min(127 - ROWS + 1, v + d * (e.shiftKey ? 12 : 1))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  if (!melodic) {
    return (
      <p className={styles.pending}>
        el piano roll es para sonidos melódicos: FM4, SUBTRACT o un sample
      </p>
    );
  }

  const toTick = (x: number) => pageStart + Math.floor(x / COL_W) * step;
  const toNote = (y: number) => top - Math.floor(y / ROW_H);
  const local = (e: ReactPointerEvent) => {
    const r = gridRef.current!.getBoundingClientRect();
    const scale = r.width / W;
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const { x, y } = local(e);
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-note]');
    lastDownNote.current = target?.dataset.note ?? null;
    useProject.getState().beginGesture();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (target) {
      const n = notes.find((v) => v.id === target.dataset.note)!;
      setSelected(n.id);
      const right = ((n.tick + n.lengthTicks - pageStart) / step) * COL_W;
      drag.current =
        right - x <= EDGE
          ? { kind: 'stretch', id: n.id, x, length: n.lengthTicks }
          : { kind: 'move', id: n.id, x, y, tick: n.tick, note: n.note, moved: false };
      return;
    }
    const id = addNote(gi, si, toTick(x), toNote(y), step, velocity);
    setSelected(id);
    drag.current = { kind: 'draw', id, x: Math.floor(x / COL_W) * COL_W, length: step };
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    if (d.kind === 'vel') {
      updateNote(gi, d.id, { velocity: d.velocity - (e.clientY - d.y) * 0.8 });
      return;
    }
    const { x, y } = local(e);
    if (d.kind === 'move') {
      const dCells = Math.round((x - d.x) / COL_W);
      const dNotes = -Math.round((y - d.y) / ROW_H);
      if (!d.moved && dCells === 0 && dNotes === 0) return;
      d.moved = true;
      updateNote(gi, d.id, { tick: d.tick + dCells * step, note: d.note + dNotes });
    } else {
      // Dibujando, la nota cubre hasta la celda donde está el mouse; estirando, avanza de a celda.
      const length =
        d.kind === 'draw'
          ? Math.max(1, Math.floor((x - d.x) / COL_W) + 1) * step
          : d.length + Math.round((x - d.x) / COL_W) * step;
      updateNote(gi, d.id, { lengthTicks: Math.max(step / 2, length) });
    }
  };

  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    useProject.getState().endGesture();
  };

  const rows = Array.from({ length: ROWS }, (_, i) => top - i);
  const visible = notes.filter(
    (n) => n.tick + n.lengthTicks > pageStart && n.tick < pageStart + pageTicks,
  );
  const sel = notes.find((n) => n.id === selected);
  const border = mix(group.color, color.ink, 0.35);

  return (
    <div className={styles.roll}>
      <div className={styles.main}>
        <div className={styles.keys}>
          {rows.map((p) => (
            <div key={p} className={styles.keyRow} data-c={p % 12 === 0 || undefined}>
              {p % 12 === 0 && <span className={styles.keyLabel}>{noteName(p)}</span>}
              {BLACK.has(p % 12) && <span className={styles.blackKey} />}
            </div>
          ))}
        </div>
        <div
          ref={gridRef}
          className={styles.grid}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onDoubleClick={() => {
            const id = lastDownNote.current;
            if (id) {
              deleteNote(gi, id);
              setSelected(null);
            }
          }}
        >
          {rows.map((p) => (
            <div
              key={p}
              className={styles.lane}
              data-black={BLACK.has(p % 12) || undefined}
              data-c={p % 12 === 0 || undefined}
            />
          ))}
          {Array.from({ length: CELLS_PER_PAGE + 1 }, (_, i) => (
            <span
              key={i}
              className={styles.vline}
              data-beat={i % 4 === 0 || undefined}
              style={{ left: i * COL_W }}
            />
          ))}
          {visible.map((n) => {
            const y = (top - n.note) * ROW_H;
            if (y < 0 || y >= ROWS * ROW_H) return null;
            const x = ((n.tick - pageStart) / step) * COL_W;
            return (
              <span
                key={n.id}
                data-note={n.id}
                className={styles.note}
                data-selected={n.id === selected || undefined}
                style={{
                  left: x + 1,
                  top: y + 1,
                  width: Math.max(4, (n.lengthTicks / step) * COL_W - 2),
                  background: group.color,
                  borderColor: border,
                }}
              >
                {n.velocity >= 110 && <span className={styles.accent} />}
              </span>
            );
          })}
          {sel && (
            <span
              className={styles.info}
              style={{
                left: Math.max(0, ((sel.tick - pageStart) / step) * COL_W),
                top: Math.max(0, (top - sel.note) * ROW_H - 17),
              }}
            >
              {noteName(sel.note)} · vel {sel.velocity}
              {sel.velocity >= 110 ? ' · accent' : ''}
            </span>
          )}
          <span ref={lineRef} className={styles.playhead} hidden />
        </div>
      </div>
      <div className={styles.velRow}>
        <span className={styles.velLabel}>VEL</span>
        <div className={styles.velLane}>
          {visible.map((n) => (
            <span
              key={n.id}
              className={styles.velBar}
              style={{
                left: ((n.tick - pageStart) / step) * COL_W + 2,
                height: Math.round((34 * n.velocity) / 127),
                background: n.velocity >= 110 ? color.ink : group.color,
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                useProject.getState().beginGesture();
                drag.current = { kind: 'vel', id: n.id, y: e.clientY, velocity: n.velocity };
              }}
              onPointerMove={onMove}
              onPointerUp={onUp}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
