import { useState } from 'react';
import { openSharedProject } from '../../persistence/library';
import { useUi } from '../../state/ui';
import { color, GROUP_IDS } from '../palette';
import { Modal } from './Modal';
import styles from './ShareDialog.module.css';

/** Preview de un proyecto que llegó por link: se abre como nuevo, nunca pisa el actual. */
export function ShareDialog() {
  const shared = useUi((s) => s.shared);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => useUi.getState().setShared(null);
  if (!shared) return null;
  const p = shared.project;
  const groups = p.groups
    .map((g, gi) => ({ g, gi }))
    .filter(({ g }) => g.sounds.some((s) => s.engine.type !== 'empty'));
  const patterns = p.groups.reduce((n, g) => n + g.patterns.filter(Boolean).length, 0);

  const open = async () => {
    setBusy(true);
    try {
      await openSharedProject(p);
      useUi.getState().setShared(null);
      useUi
        .getState()
        .showNotice(`Se abrió «${p.name}»`, 'Quedó como un proyecto nuevo en este navegador.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <Modal label="Proyecto compartido" onClose={close} className={styles.dialog}>
      <div className={styles.head}>
        <h1 className={styles.title}>Proyecto compartido</h1>
        <button type="button" className={styles.esc} aria-label="Cerrar" onClick={close}>
          Esc
        </button>
      </div>

      <div className={styles.field}>
        <span className={styles.label}>PROYECTO</span>
        <p className={styles.name}>{p.name || 'sin título'}</p>
        <span className={styles.mono}>
          {Math.round(p.bpm)} BPM · swing {Math.round(p.swing)}% · {patterns} patterns ·{' '}
          {p.scenes.length} {p.scenes.length === 1 ? 'escena' : 'escenas'}
          {p.song.length ? ` · song de ${p.song.length}` : ''}
        </span>
      </div>

      <div className={styles.field}>
        <span className={styles.label}>GRUPOS</span>
        <div className={styles.groups}>
          {groups.map(({ g, gi }) => (
            <span key={gi} className={styles.chip}>
              <span className={styles.dot} style={{ background: g.color }} />
              {GROUP_IDS[gi]} {g.name || 'sin nombre'}
            </span>
          ))}
        </div>
      </div>

      <div className={styles.notes}>
        <div className={styles.note}>
          <span className={styles.noteDot} style={{ background: color.blue }} />
          <span>Se abre como proyecto nuevo: el que tenés abierto queda guardado como está.</span>
        </div>
        {shared.emptied > 0 && (
          <div className={styles.note}>
            <span className={styles.noteDot} style={{ background: color.yellow }} />
            <span>
              {shared.emptied === 1
                ? 'Un pad tenía un sample: el link no lleva audio, así que queda vacío.'
                : `${shared.emptied} pads tenían samples: el link no lleva audio, así que quedan vacíos.`}
            </span>
          </div>
        )}
        {error && (
          <div className={styles.note}>
            <span className={styles.noteDot} style={{ background: color.rec }} />
            <span>No se pudo abrir: {error}</span>
          </div>
        )}
      </div>

      <div className={styles.foot}>
        <button type="button" className={styles.button} onClick={close}>
          Cancelar
        </button>
        <button
          type="button"
          className={styles.primary}
          disabled={busy}
          onClick={() => void open()}
        >
          Abrir como proyecto nuevo
        </button>
      </div>
    </Modal>
  );
}
