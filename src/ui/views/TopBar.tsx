import { useState } from 'react';
import { PRODUCT_NAME } from '../../brand';
import { setBpm, setSwing, useProject } from '../../state/project';
import { BPM_SPEC, SWING_SPEC, useTransport } from '../../state/transport';
import { INPUT_MODES, useUi } from '../../state/ui';
import { Button } from '../components/Button';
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
  const { play, stop, toggleMetronome } = useTransport.getState();
  // REC se conecta en la Fase 3 (grabación en vivo); por ahora solo cambia de estado visual.
  const [rec, setRec] = useState(false);

  return (
    <div className={styles.bar}>
      <div className={styles.brand}>
        <span className={styles.name}>{PRODUCT_NAME}</span>
        <span className={styles.divider} />
        <div className={styles.project}>
          <span className={styles.projectName}>sin título</span>
          <span className={styles.saved}>
            <span className={styles.dot} />
            sin guardar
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
        <Button
          size="lg"
          square
          aria-label="Stop"
          onClick={() => {
            stop();
            setRec(false);
          }}
        >
          <IconStop />
        </Button>
        <Button
          size="lg"
          square
          tone="rec"
          active={rec}
          aria-label="Grabar"
          aria-pressed={rec}
          onClick={() => setRec((r) => !r)}
        >
          <IconRec color={rec ? color.white : color.rec} />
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
        <Button size="md" square aria-label="Proyectos">
          <IconFolder />
        </Button>
        <Button size="md" square aria-label="Exportar WAV">
          <IconExport />
        </Button>
        <Button size="md" square aria-label="Ajustes y atajos">
          <IconKeyboard />
        </Button>
        <Button size="md" square className={styles.help} aria-label="Mapa de teclado">
          ?
        </Button>
      </div>

      <MasterMeter />
    </div>
  );
}
