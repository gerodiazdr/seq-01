import { useState } from 'react';
import { PRODUCT_NAME } from '../../brand';
import { INPUT_MODES, useUi } from '../../state/ui';
import { Button } from '../components/Button';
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

/**
 * Barra superior. En la Fase 0 el transporte solo cambia de estado visual;
 * desde la Fase 1 lo maneja el motor de audio.
 */
export function TopBar() {
  const mode = useUi((s) => s.mode);
  const setMode = useUi((s) => s.setMode);
  const [playing, setPlaying] = useState(false);
  const [rec, setRec] = useState(false);
  const [metro, setMetro] = useState(false);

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
        <div className={styles.readout}>
          <span className={styles.label}>BPM</span>
          <span className={styles.value}>124.0</span>
        </div>
        <div className={styles.readout}>
          <span className={styles.label}>Swing</span>
          <span className={styles.value}>50%</span>
        </div>
      </div>

      <div className={styles.transport}>
        <Button
          size="lg"
          square
          tone="green"
          active={playing}
          aria-label="Play"
          aria-pressed={playing}
          onClick={() => setPlaying(true)}
        >
          <IconPlay />
        </Button>
        <Button
          size="lg"
          square
          aria-label="Stop"
          onClick={() => {
            setPlaying(false);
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
          onClick={() => setMetro((m) => !m)}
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
