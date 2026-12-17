import { useEffect, useRef, useState } from 'react';
import { toggleSoundMute, toggleSoundSolo } from '../../state/project';
import { useSelection } from '../../state/selection';
import { useUi } from '../../state/ui';
import { Button } from '../components/Button';
import { onPlayhead } from '../playhead';
import { playheadX } from './sequencerLayout';
import styles from './SequencerSection.module.css';

type View = 'grid' | 'roll' | 'song';
const VIEWS: { id: View; label: string }[] = [
  { id: 'grid', label: 'GRID' },
  { id: 'roll', label: 'PIANO ROLL' },
  { id: 'song', label: 'SONG' },
];
const PENDING: Record<Exclude<View, 'grid'>, string> = {
  roll: 'el piano roll llega en la Fase 5',
  song: 'escenas y song llegan en la Fase 8',
};

const SLOTS = Array.from({ length: 16 }, (_, i) => i);

/**
 * Secuenciador: vista GRID vacía con su estética final y playhead conectado al
 * transporte. Los pasos y las escenas se conectan en la Fase 3.
 */
export function SequencerSection() {
  const { gi, si: soundIndex, group } = useSelection();
  const selectSound = useUi((s) => s.selectSound);
  const [view, setView] = useState<View>('grid');
  const stepsRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);

  // El playhead se mueve por refs y transform: la grilla no se re-renderiza.
  useEffect(() => {
    if (view !== 'grid') return;
    let lit: Element | null = null;
    return onPlayhead((step) => {
      const line = lineRef.current;
      lit?.removeAttribute('data-play');
      lit = step === null ? null : (stepsRef.current?.children[step] ?? null);
      lit?.setAttribute('data-play', '');
      if (!line) return;
      line.hidden = step === null;
      if (step !== null) line.style.transform = `translateX(${playheadX(step)}px)`;
    });
  }, [view]);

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
            <span key={i} className={styles.patternSlot} data-state={i === 0 ? 'cur' : undefined}>
              {i + 1}
            </span>
          ))}
        </div>
        <div className={styles.where}>
          <span className={styles.hint}>COMPÁS 1/1 · ⇧ ← →</span>
          <span className={styles.whereStrong}>grilla 1/16 · 1 compás</span>
        </div>
      </header>

      <div className={styles.body}>
        {view === 'grid' ? (
          <div className={styles.grid}>
            <span ref={lineRef} className={styles.playhead} hidden />
            <div className={styles.stepHead}>
              <span className={styles.rowLabel}>SONIDO</span>
              <div ref={stepsRef} className={styles.steps}>
                {SLOTS.map((i) => (
                  <span key={i} className={styles.step}>
                    {i + 1}
                  </span>
                ))}
              </div>
            </div>
            <div className={styles.rows}>
              {SLOTS.map((i) => {
                const sound = group.sounds[i]!;
                const name = sound.engine.type === 'empty' ? null : sound.name;
                return (
                  <div
                    key={i}
                    className={styles.row}
                    data-selected={i === soundIndex || undefined}
                    data-empty={!name || undefined}
                    data-muted={sound.mute || undefined}
                    onPointerDown={() => selectSound(i)}
                  >
                    <span className={styles.idx}>{String(i + 1).padStart(2, '0')}</span>
                    <span className={styles.name}>{name ?? 'vacío'}</span>
                    <Button
                      size="xs"
                      className={styles.ms}
                      active={sound.mute}
                      aria-pressed={sound.mute}
                      aria-label={`Mute ${name ?? i + 1}`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => toggleSoundMute(gi, i)}
                    >
                      M
                    </Button>
                    <Button
                      size="xs"
                      className={styles.ms}
                      tone="yellow"
                      active={sound.solo}
                      aria-pressed={sound.solo}
                      aria-label={`Solo ${name ?? i + 1}`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => toggleSoundSolo(gi, i)}
                    >
                      S
                    </Button>
                    <div className={styles.cells}>
                      {SLOTS.map((s) => (
                        <span key={s} className={styles.cell} />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p className={styles.pending}>{PENDING[view]}</p>
        )}
      </div>

      <footer className={styles.scenes}>
        <span className={styles.title}>Escenas</span>
        {SLOTS.map((i) => (
          <span key={i} className={styles.sceneSlot}>
            <span className={styles.sceneNum}>{i + 1}</span>
            <span className={styles.sceneName}>—</span>
          </span>
        ))}
      </footer>
    </section>
  );
}
