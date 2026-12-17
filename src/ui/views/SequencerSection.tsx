import { useState } from 'react';
import { useUi } from '../../state/ui';
import { Button } from '../components/Button';
import { PLACEHOLDER_GROUPS } from './placeholder';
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
 * Secuenciador: vista GRID vacía con su estética final. Los pasos, el playhead
 * y las escenas se conectan en la Fase 3.
 */
export function SequencerSection() {
  const groupIndex = useUi((s) => s.groupIndex);
  const soundIndex = useUi((s) => s.soundIndex);
  const selectSound = useUi((s) => s.selectSound);
  const [view, setView] = useState<View>('grid');
  const group = PLACEHOLDER_GROUPS[groupIndex]!;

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
          <>
            <div className={styles.stepHead}>
              <span className={styles.rowLabel}>SONIDO</span>
              <div className={styles.steps}>
                {SLOTS.map((i) => (
                  <span key={i} className={styles.step}>
                    {i + 1}
                  </span>
                ))}
              </div>
            </div>
            <div className={styles.rows}>
              {SLOTS.map((i) => {
                const name = group.sounds[i];
                return (
                  <div
                    key={i}
                    className={styles.row}
                    data-selected={i === soundIndex || undefined}
                    data-empty={!name || undefined}
                    onPointerDown={() => selectSound(i)}
                  >
                    <span className={styles.idx}>{String(i + 1).padStart(2, '0')}</span>
                    <span className={styles.name}>{name ?? 'vacío'}</span>
                    <Button size="xs" className={styles.ms} aria-label={`Mute ${name ?? i + 1}`}>
                      M
                    </Button>
                    <Button size="xs" className={styles.ms} aria-label={`Solo ${name ?? i + 1}`}>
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
          </>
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
