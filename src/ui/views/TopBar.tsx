import { useState } from 'react';
import { PRODUCT_NAME } from '../../brand';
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
import styles from './TopBar.module.css';

const METER_SEGMENTS = 24;

/** Barra superior: transporte, tempo, velocity, modo, herramientas y master. */
export function TopBar() {
  const mode = useUi((s) => s.mode);
  const setMode = useUi((s) => s.setMode);
  const playing = useTransport((s) => s.playing);
  const bpm = useTransport((s) => s.bpm);
  const swing = useTransport((s) => s.swing);
  const metro = useTransport((s) => s.metronome);
  const { play, stop, setBpm, setSwing, toggleMetronome } = useTransport.getState();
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
        <div className={styles.readout}>
          <span className={styles.label}>Vel</span>
          <span className={styles.value}>100</span>
        </div>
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

      <div className={styles.master}>
        <div className={styles.masterHead}>
          <span className={styles.label}>Master</span>
          <span className={styles.peak}>−∞ dB</span>
        </div>
        {[0, 1].map((ch) => (
          <div key={ch} className={styles.meterRow} aria-hidden="true">
            {Array.from({ length: METER_SEGMENTS }, (_, i) => (
              <span key={i} className={styles.segment} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
