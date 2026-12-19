import { useEffect } from 'react';
import { isMacPlatform } from '../../input/match';
import { RESAMPLE_BARS, type ResampleBars, type ResampleSource } from '../../audio/resample';
import { getRuntime } from '../../audio/runtime';
import { useProject } from '../../state/project';
import { armResample, cancelResample, findEmptyPad } from '../../state/resampleActions';
import { useUi } from '../../state/ui';
import { color, GROUP_IDS } from '../palette';
import { Modal } from './Modal';
import styles from './ResampleDialog.module.css';

const isMac = isMacPlatform();

const NOTES = [
  { c: color.rec, t: 'Arranca en el próximo compás (con el transporte parado, al apretar play).' },
  { c: color.orange, t: 'Graba los FX en vivo: es la forma de capturarlos.' },
  { c: color.blue, t: 'Queda en el primer pad vacío como sampler: se toca y se corta con CHOP.' },
];

/** Resampleo (⇧↵, spec §5.4): fuente, largo y armar con Mod ↵. */
export function ResampleDialog() {
  const project = useProject((s) => s.project);
  const gi = useUi((s) => s.groupIndex);
  const opts = useUi((s) => s.resampleOpts);
  const phase = useUi((s) => s.resample.phase);
  const setOpts = useUi.getState().setResampleOpts;
  const close = () => useUi.getState().setModal(null);
  const dest = findEmptyPad(project, gi);
  const busy = phase !== 'idle';
  // Mientras carga el worklet (recién arrancado) se puede armar igual: espera la carga.
  const ready = getRuntime() !== null;

  // Con el panel abierto el teclado global está bloqueado: Mod ↵ se atiende acá.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = isMac ? e.metaKey : e.ctrlKey;
      if (e.code !== 'Enter' || e.repeat) return;
      if (mod) {
        e.preventDefault();
        if (useUi.getState().resample.phase === 'idle') void armResample();
      } else if (e.shiftKey) {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const seg = (label: string, on: boolean, onClick: () => void, disabled = false) => (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      className={styles.seg}
      disabled={disabled || busy}
      onClick={onClick}
    >
      {label}
    </button>
  );
  const sourceSeg = (s: ResampleSource, label: string) =>
    seg(
      label,
      opts.source === s,
      () => setOpts({ source: s }),
      s !== 'master' && !project.groups[s]?.sounds.some((x) => x.engine.type !== 'empty'),
    );
  const barsLabel = (b: ResampleBars) => (b === 0 ? 'LIBRE' : String(b));

  return (
    <Modal label="Resampleo" onClose={close} className={styles.dialog}>
      <div className={styles.head}>
        <h1 className={styles.title}>Resampleo</h1>
        <button type="button" className={styles.esc} aria-label="Cerrar" onClick={close}>
          Esc
        </button>
      </div>

      <div className={styles.field}>
        <span className={styles.label}>FUENTE</span>
        <div className={styles.segs} role="radiogroup" aria-label="Fuente">
          {sourceSeg('master', 'MASTER')}
          {GROUP_IDS.map((id, i) => (
            <span key={id}>{sourceSeg(i, id)}</span>
          ))}
        </div>
        <span className={styles.mono}>
          {opts.source === 'master'
            ? 'la salida del master, con los FX en vivo y el limiter'
            : `el bus del grupo ${GROUP_IDS[opts.source]} (${project.groups[opts.source]?.name || 'vacío'}), sin envíos`}
        </span>
      </div>

      <div className={styles.field}>
        <span className={styles.label}>LARGO</span>
        <div className={styles.segs} role="radiogroup" aria-label="Largo">
          {RESAMPLE_BARS.map((b) => (
            <span key={b}>{seg(barsLabel(b), opts.bars === b, () => setOpts({ bars: b }))}</span>
          ))}
        </div>
        <span className={styles.mono}>
          {opts.bars === 0
            ? 'hasta que lo cortes con Mod ↵ (como mucho 64 s)'
            : `${opts.bars} ${opts.bars === 1 ? 'compás' : 'compases'} a ${Math.round(project.bpm)} BPM`}
        </span>
      </div>

      <div className={styles.field}>
        <span className={styles.label}>DESTINO</span>
        <span className={styles.mono} style={{ color: dest ? undefined : color.rec }}>
          {dest
            ? `pad ${dest.si + 1} del grupo ${GROUP_IDS[dest.gi]} (el primero vacío)`
            : 'no hay pads vacíos: vaciá uno antes de grabar'}
        </span>
      </div>

      <div className={styles.notes}>
        {NOTES.map((n) => (
          <div key={n.t} className={styles.note}>
            <span className={styles.dot} style={{ background: n.c }} />
            <span>{n.t}</span>
          </div>
        ))}
      </div>

      <div className={styles.foot}>
        <span className={styles.hint}>
          {ready ? (busy ? 'grabando…' : 'Mod ↵ arma') : 'sin audio todavía'}
        </span>
        {busy ? (
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              cancelResample();
              close();
            }}
          >
            Descartar
          </button>
        ) : (
          <button type="button" className={styles.button} onClick={close}>
            Cerrar
          </button>
        )}
        <button
          type="button"
          className={styles.primary}
          disabled={!dest || busy || !ready}
          onClick={() => void armResample()}
        >
          Armar
        </button>
      </div>
    </Modal>
  );
}
