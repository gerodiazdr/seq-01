import { useEffect, useRef, type CSSProperties } from 'react';
import { useKeyLabel } from '../useKeyLabel';
import { TICKS_PER_16TH } from '../../audio/scheduler/timing';
import { STEP_CODES } from '../../input/keymap';
import { CELLS_PER_PAGE, eventsAt, GRID_TICKS } from '../../sequencer/ops';
import { useSelection } from '../../state/selection';
import { editSlot, toggleStepAt } from '../../state/sequencerActions';
import { useSettings } from '../../state/settings';
import { useTransport } from '../../state/transport';
import { useUi } from '../../state/ui';
import { useProject } from '../../state/project';
import { onColor } from '../color';
import { noMouseFocus } from '../components/noMouseFocus';
import { onPlayhead } from '../playhead';
import styles from './StepPads.module.css';

/** Modo STEP: la grilla 4×4 son los 16 pasos visibles del sonido seleccionado, en orden de lectura. */
export function StepPads() {
  const keyOf = useKeyLabel();
  const { gi, si, group } = useSelection();
  const seqPage = useUi((s) => s.seqPage);
  const selectedStep = useUi((s) => s.selectedStep);
  const grid = useSettings((s) => s.grid);
  useTransport((s) => s.queued[gi]);
  useProject((s) => s.project.currentPatterns[gi]);
  const gridRef = useRef<HTMLDivElement>(null);
  const step = GRID_TICKS[grid];
  const pattern = group.patterns[editSlot(gi)] ?? null;
  const fg = onColor(group.color);

  useEffect(() => {
    let lit: Element | null = null;
    return onPlayhead((tick) => {
      lit?.removeAttribute('data-play');
      lit = null;
      if (tick === null) return;
      const cell = Math.floor(tick / step);
      if (Math.floor(cell / CELLS_PER_PAGE) !== seqPage) return;
      lit = gridRef.current?.children[cell % CELLS_PER_PAGE] ?? null;
      lit?.setAttribute('data-play', '');
    });
  }, [step, seqPage]);

  return (
    <div
      ref={gridRef}
      className={styles.grid}
      style={{ '--pad-color': group.color, '--pad-fg': fg } as CSSProperties}
    >
      {STEP_CODES.map((code, i) => {
        const cell = seqPage * CELLS_PER_PAGE + i;
        const e = pattern ? eventsAt(pattern, si, cell, step)[0] : undefined;
        const info = e
          ? [e.probability < 100 ? `${e.probability}%` : '', e.ratchet > 1 ? `×${e.ratchet}` : '']
              .filter(Boolean)
              .join(' ')
          : '';
        return (
          <button
            key={code}
            type="button"
            className={styles.step}
            data-on={e ? '' : undefined}
            data-off={
              (pattern?.soundLength[si] &&
                cell * step >= pattern.soundLength[si]! * TICKS_PER_16TH) ||
              undefined
            }
            data-beat={i % 4 === 0 || undefined}
            data-selected={selectedStep === cell || undefined}
            aria-label={`Paso ${cell + 1}${e ? ' activo' : ''}`}
            onMouseDown={noMouseFocus}
            onPointerDown={(ev) => {
              if (ev.button !== 0) return;
              if (ev.shiftKey) useUi.getState().selectStep(selectedStep === cell ? null : cell);
              else toggleStepAt(gi, si, cell);
            }}
          >
            <span className={styles.num}>{cell + 1}</span>
            <span className={styles.key}>{keyOf(`step.toggle.${i + 1}`, 'step')}</span>
            {info && <span className={styles.info}>{info}</span>}
            {e && (
              <span
                className={styles.vel}
                style={{ width: `${Math.round((52 * e.velocity) / 127)}px` }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
