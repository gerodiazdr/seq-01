import { useEffect, useRef, useState } from 'react';
import {
  exportPlan,
  ExportAborted,
  renderProject,
  type ExportTarget,
} from '../../audio/export/render';
import { encodeWav, type WavBits } from '../../audio/export/wav';
import { getRuntime } from '../../audio/runtime';
import { downloadBlob, slugify } from '../files';
import { songTimeline } from '../../sequencer/song';
import { useProject } from '../../state/project';
import { barsOf } from '../../state/projectModel';
import { editSlot } from '../../state/sequencerActions';
import { useUi } from '../../state/ui';
import { color, GROUP_IDS } from '../palette';
import { Modal } from './Modal';
import styles from './ExportDialog.module.css';

type Kind = ExportTarget['kind'];

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

const NOTES = [
  {
    c: color.blue,
    t: 'Se renderiza con el mismo motor que escuchás, más rápido que en tiempo real.',
  },
  {
    c: color.green,
    t: 'La probabilidad usa la misma seed que en vivo: el WAV suena igual que la toma.',
  },
  { c: color.yellow, t: 'Entran los efectos, los sends y el limiter del master.' },
];

/** Exportar WAV (Export.dc.html): pattern, escena o song, 16/24 bits, 44,1/48 kHz. */
export function ExportDialog() {
  const project = useProject((s) => s.project);
  const gi = useUi((s) => s.groupIndex);
  const scene = useUi((s) => s.scene);
  const targets: Record<Kind, ExportTarget> = {
    pattern: { kind: 'pattern', group: gi, slot: editSlot(gi) },
    scene: { kind: 'scene', scene },
    song: { kind: 'song' },
  };
  const plans = {
    pattern: exportPlan(project, targets.pattern),
    scene: exportPlan(project, targets.scene),
    song: exportPlan(project, targets.song),
  };
  const [kind, setKind] = useState<Kind>(plans.song ? 'song' : plans.scene ? 'scene' : 'pattern');
  const [bits, setBits] = useState<WavBits>(24);
  const [rate, setRate] = useState(48000);
  const [name, setName] = useState<string | null>(null);
  const [job, setJob] = useState<{ done: number; total: number; label: string } | null>(null);
  const [result, setResult] = useState<{ text: string; error?: boolean } | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const plan = plans[kind];
  const fileName = name ?? `${slugify(project.name)}-${Math.round(project.bpm)}-${kind}.wav`;
  const close = () => useUi.getState().setModal(null);

  const info = (() => {
    if (!plan) {
      return kind === 'song'
        ? 'la lista de la song está vacía'
        : kind === 'scene'
          ? 'no hay escenas'
          : 'el pattern está vacío';
    }
    if (kind === 'pattern') {
      const g = project.groups[gi]!;
      const pattern = g.patterns[editSlot(gi)]!;
      const bars = barsOf(pattern);
      return `${GROUP_IDS[gi]} ${g.name} · ${plan.label} · ${bars} ${bars === 1 ? 'compás' : 'compases'} · ${mmss(plan.seconds)}`;
    }
    if (kind === 'scene') return `${plan.label} · 1 vuelta · ${mmss(plan.seconds)}`;
    const tl = songTimeline(project);
    const loops = tl.reduce((n, s) => n + s.repeats, 0);
    return `${tl.length} escenas en la lista · ${loops} vueltas · ${mmss(plan.seconds)}`;
  })();

  const start = async () => {
    if (!plan || job) return;
    const ac = new AbortController();
    abort.current = ac;
    setResult(null);
    setJob({ done: 0, total: plan.seconds, label: plan.label });
    try {
      const r = await renderProject(project, targets[kind], {
        sampleRate: rate,
        signal: ac.signal,
        samples: getRuntime()?.samples,
        onProgress: (done, total, label) => setJob({ done, total, label }),
      });
      const wav = encodeWav(r.channels, r.sampleRate, bits);
      const file = fileName.toLowerCase().endsWith('.wav') ? fileName : `${fileName}.wav`;
      downloadBlob(new Blob([wav], { type: 'audio/wav' }), file);
      const mb = (wav.byteLength / 1048576).toFixed(1).replace('.', ',');
      setResult({
        text: `Listo: ${file} · ${mmss(r.channels[0]!.length / r.sampleRate)} · ${mb} MB`,
      });
    } catch (e) {
      if (!(e instanceof ExportAborted))
        setResult({
          text: `No se pudo exportar: ${e instanceof Error ? e.message : String(e)}`,
          error: true,
        });
    } finally {
      abort.current = null;
      setJob(null);
    }
  };

  const pct = job ? Math.min(1, job.done / Math.max(0.001, job.total)) : 0;
  const seg = (label: string, on: boolean, onClick: () => void, disabled = false) => (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      className={styles.seg}
      disabled={disabled || !!job}
      onClick={onClick}
    >
      {label}
    </button>
  );

  return (
    <Modal label="Exportar WAV" onClose={close} className={styles.dialog}>
      <div className={styles.head}>
        <h1 className={styles.title}>Exportar WAV</h1>
        <button type="button" className={styles.esc} aria-label="Cerrar" onClick={close}>
          Esc
        </button>
      </div>

      <div className={styles.field}>
        <span className={styles.label}>QUÉ</span>
        <div className={styles.segs} role="radiogroup" aria-label="Qué exportar">
          {seg('PATTERN', kind === 'pattern', () => setKind('pattern'), !plans.pattern)}
          {seg('ESCENA', kind === 'scene', () => setKind('scene'), !plans.scene)}
          {seg('SONG', kind === 'song', () => setKind('song'), !plans.song)}
        </div>
        <span className={styles.mono}>{info}</span>
      </div>

      <div className={styles.pair}>
        <div className={styles.field}>
          <span className={styles.label}>PROFUNDIDAD</span>
          <div className={styles.segs} role="radiogroup" aria-label="Profundidad">
            {seg('16 BIT', bits === 16, () => setBits(16))}
            {seg('24 BIT', bits === 24, () => setBits(24))}
          </div>
        </div>
        <div className={styles.field}>
          <span className={styles.label}>SAMPLE RATE</span>
          <div className={styles.segs} role="radiogroup" aria-label="Sample rate">
            {seg('44,1 KHZ', rate === 44100, () => setRate(44100))}
            {seg('48 KHZ', rate === 48000, () => setRate(48000))}
          </div>
        </div>
      </div>

      <label className={styles.field}>
        <span className={styles.label}>ARCHIVO</span>
        <span className={styles.input}>
          <input
            aria-label="Nombre del archivo"
            value={fileName}
            disabled={!!job}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void start()}
          />
        </span>
      </label>

      <div className={styles.notes}>
        {NOTES.map((n) => (
          <div key={n.t} className={styles.note}>
            <span className={styles.dot} style={{ background: n.c }} />
            <span>{n.t}</span>
          </div>
        ))}
      </div>

      <div className={styles.progress} aria-live="polite">
        {job ? (
          <>
            <div className={styles.progressHead}>
              <span className={styles.label}>RENDERIZANDO</span>
              <span className={styles.mono}>
                {mmss(job.done)} de {mmss(job.total)} · {Math.round(pct * 100)}%
              </span>
            </div>
            <div className={styles.bar}>
              {Array.from({ length: 40 }, (_, i) => (
                <span key={i} data-on={i < Math.round(pct * 40) || undefined} />
              ))}
            </div>
            <span className={styles.mono}>{job.label}</span>
          </>
        ) : (
          result && (
            <span className={styles.result} data-error={result.error || undefined}>
              {result.text}
            </span>
          )
        )}
      </div>

      <div className={styles.foot}>
        <button
          type="button"
          className={styles.button}
          onClick={() => (job ? abort.current?.abort() : close())}
        >
          {job ? 'Cancelar' : 'Cerrar'}
        </button>
        <button
          type="button"
          className={styles.primary}
          disabled={!plan || !!job}
          onClick={() => void start()}
        >
          {job ? 'Exportando…' : 'Exportar'}
        </button>
      </div>
    </Modal>
  );
}
