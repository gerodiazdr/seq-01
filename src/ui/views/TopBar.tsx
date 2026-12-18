import { PRODUCT_NAME } from '../../brand';
import { setBpm, setSwing, useProject } from '../../state/project';
import { play, stop, toggleRec } from '../../state/recording';
import { BPM_SPEC, SWING_SPEC, useTransport } from '../../state/transport';
import { INPUT_MODES, useUi } from '../../state/ui';
import { Button } from '../components/Button';
import { noMouseFocus } from '../components/noMouseFocus';
import { DragReadout } from '../components/DragReadout';
import {
  IconExport,
  IconFolder,
  IconKeyboard,
  IconPlay,
  IconRec,
  IconStop,
} from '../components/icons';
import { color } from '../palette';
import { MasterMeter } from './MasterMeter';
import { usePersistence, type SaveStatus } from '../../persistence/projects';

const SAVE_TEXT: Record<SaveStatus, string> = {
  idle: 'sin cambios',
  dirty: 'sin guardar',
  saving: 'guardando…',
  saved: 'guardado',
  error: 'no se pudo guardar',
};
import type { ParamSpec } from '../../audio/params';

const VEL_SPEC: ParamSpec = {
  id: 'vel',
  label: 'vel',
  min: 1,
  max: 127,
  default: 100,
  curve: 'lin',
  unit: '',
  page: 'TRANSPORT',
  step: 1,
};
import styles from './TopBar.module.css';

/** Barra superior: transporte, tempo, velocity, modo, herramientas y master. */
export function TopBar() {
  const mode = useUi((s) => s.mode);
  const velocity = useUi((s) => s.velocity);
  const { setMode, setVelocity } = useUi.getState();
  const playing = useTransport((s) => s.playing);
  const bpm = useProject((s) => s.project.bpm);
  const swing = useProject((s) => s.project.swing);
  const metro = useTransport((s) => s.metronome);
  const rec = useTransport((s) => s.rec);
  const projectName = useProject((s) => s.project.name);
  const saveStatus = usePersistence((s) => s.status);
  const saveError = usePersistence((s) => s.error);
  const { toggleMetronome } = useTransport.getState();

  return (
    <div className={styles.bar}>
      <div className={styles.brand}>
        <span className={styles.name}>{PRODUCT_NAME}</span>
        <span className={styles.divider} />
        <div className={styles.project}>
          <button
            type="button"
            className={styles.projectName}
            title="Proyectos"
            onMouseDown={noMouseFocus}
            onClick={() => useUi.getState().setModal('projects')}
          >
            {projectName}
          </button>
          <span className={styles.saved} title={saveError ?? undefined}>
            <span className={styles.dot} data-status={saveStatus} />
            {SAVE_TEXT[saveStatus]}
          </span>
        </div>
      </div>

      <div className={styles.readouts}>
        <DragReadout
          label="BPM"
          spec={BPM_SPEC}
          value={bpm}
          format={(v) => v.toFixed(1)}
          onChange={setBpm}
          dragRangePx={400}
          wheelStep={1}
        />
        <DragReadout
          className={styles.divided}
          label="Swing"
          spec={SWING_SPEC}
          value={swing}
          format={(v) => `${v}%`}
          onChange={setSwing}
          dragRangePx={150}
        />
      </div>

      <div className={styles.transport}>
        <Button
          size="lg"
          square
          tone="green"
          active={playing}
          aria-label="Play"
          aria-pressed={playing}
          onClick={play}
        >
          <IconPlay />
        </Button>
        <Button size="lg" square aria-label="Stop" onClick={stop}>
          <IconStop />
        </Button>
        <Button
          size="lg"
          square
          tone="rec"
          active={rec === 'on'}
          className={rec === 'countIn' ? styles.countIn : undefined}
          aria-label="Grabar"
          aria-pressed={rec !== 'off'}
          onClick={toggleRec}
        >
          <IconRec color={rec === 'on' ? color.white : color.rec} />
        </Button>
        <Button
          size="lg"
          className={styles.metro}
          active={metro}
          aria-pressed={metro}
          onClick={toggleMetronome}
        >
          METRO
        </Button>
      </div>

      <div className={styles.vel}>
        <DragReadout
          label="Vel"
          spec={VEL_SPEC}
          value={velocity}
          format={(v) => String(v)}
          onChange={setVelocity}
          dragRangePx={250}
        />
      </div>

      <div className={styles.modeBox}>
        <div className={styles.modeHead}>
          <span className={styles.label}>Mode</span>
          <span className={styles.hint}>Tab · Esc</span>
        </div>
        <div className={styles.modes} role="radiogroup" aria-label="Modo de entrada">
          {INPUT_MODES.map((m) => (
            <Button
              key={m}
              className={styles.mode}
              quiet
              active={m === mode}
              role="radio"
              aria-checked={m === mode}
              onClick={() => setMode(m)}
            >
              {m.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>

      <div className={styles.tools}>
        <Button
          size="md"
          square
          aria-label="Proyectos"
          onClick={() => useUi.getState().setModal('projects')}
        >
          <IconFolder />
        </Button>
        <Button
          size="md"
          square
          aria-label="Exportar WAV"
          onClick={() => useUi.getState().setModal('export')}
        >
          <IconExport />
        </Button>
        <Button
          size="md"
          square
          aria-label="Ajustes y atajos"
          onClick={() => useUi.getState().setModal('settings')}
        >
          <IconKeyboard />
        </Button>
        <Button
          size="md"
          square
          className={styles.help}
          aria-label="Mapa de teclado"
          onClick={() => useUi.getState().setModal('keymap')}
        >
          ?
        </Button>
      </div>

      <MasterMeter />
    </div>
  );
}
