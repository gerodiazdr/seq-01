import { useKeyLabel } from '../useKeyLabel';
import { PAD_GRID_CODES, padIndexAt } from '../../input/padLayout';
import { useSelection } from '../../state/selection';
import { useUi } from '../../state/ui';
import { Pad } from '../components/Pad';
import { KeysView } from './KeysView';
import { StepPads } from './StepPads';
import { loadFileIntoPad } from '../samplerDrop';
import { useSettings } from '../../state/settings';
import { pressPad, releasePad, velocityForPad } from '../performance';
import { GROUP_IDS } from '../palette';
import { LIVE_FX_LABEL } from '../../audio/live/liveFx';
import { liveColor } from './liveDraw';
import styles from './PadsSection.module.css';

const TITLE = { pad: 'Pads', keys: 'Teclado', step: 'Pasos' } as const;
const HINTS = {
  pad: [
    "⇧ + tecla: elegir · T: 16 vel · Y–' FX en vivo",
    'mantener M mute · B solo · N repeat · G fill · ⌫ borrar',
  ],
  keys: ['acordes en sonidos polifónicos', 'en drums, la tecla transpone'],
  step: ['⇧ + tecla: seleccionar paso · T: generar', '⇧ ← →: compás · ⇧ ↑ ↓: largo · ⌫: borrar'],
} as const;

export function PadsSection() {
  const keyOf = useKeyLabel();
  const mode = useUi((s) => s.mode);
  const hold = useUi((s) => s.hold);
  const velPads = useUi((s) => s.velocityPads);
  const liveFx = useUi((s) => s.liveFx);
  const seqPage = useUi((s) => s.seqPage);
  const rate = useSettings((s) => s.repeatRate);
  const { gi, si, group } = useSelection();
  const holdText =
    hold &&
    {
      mute: 'M · mute',
      solo: 'B · solo',
      erase: '⌫ · borrar',
      repeat: `N · repeat ${rate}`,
      fill: 'G · fill',
    }[hold];
  const sound = group.sounds[si]!;

  return (
    <section className={styles.panel}>
      <header className={styles.header}>
        <span className={styles.title}>{TITLE[mode]}</span>
        <span className={styles.mode}>{mode}</span>
        {holdText && <span className={styles.hold}>{holdText}</span>}
        {velPads && mode === 'pad' && <span className={styles.hold}>T · 16 vel</span>}
        {liveFx.length > 0 && (
          <span
            className={styles.hold}
            style={{ background: liveColor(liveFx[liveFx.length - 1]!.id) }}
            title={liveFx.map((x) => LIVE_FX_LABEL[x.id]).join(' · ')}
          >
            FX {LIVE_FX_LABEL[liveFx[liveFx.length - 1]!.id]}
            {liveFx.length > 1 ? ` +${liveFx.length - 1}` : ''}
            {liveFx.some((x) => x.latched) ? ' · latch' : ''}
          </span>
        )}
        <span className={styles.group}>
          {mode === 'step'
            ? `${GROUP_IDS[gi]} · ${String(si + 1).padStart(2, '0')} ${sound.name || 'vacío'} · ${seqPage + 1}`
            : mode === 'keys'
              ? `${GROUP_IDS[gi]} · ${String(si + 1).padStart(2, '0')} ${sound.name || 'vacío'}`
              : velPads
                ? `${GROUP_IDS[gi]} · ${String(si + 1).padStart(2, '0')} ${sound.name || 'vacío'}`
                : `${GROUP_IDS[gi]} · ${group.name || 'vacío'}`}
        </span>
      </header>
      {mode === 'step' ? (
        <StepPads />
      ) : mode === 'keys' ? (
        <KeysView />
      ) : (
        <div className={styles.grid}>
          {PAD_GRID_CODES.map((row, r) =>
            row.map((_code, c) => {
              const index = padIndexAt(r, c);
              // En el modo 16 velocidades todos los pads tocan el sonido elegido.
              const sound = group.sounds[velPads ? si : index]!;
              const empty = sound.engine.type === 'empty';
              return (
                <Pad
                  key={index}
                  index={index}
                  label={empty ? null : velPads ? `vel ${velocityForPad(index)}` : sound.name}
                  keyLabel={keyOf(`pad.trigger.${index + 1}`, 'pad')}
                  color={group.color}
                  selected={!velPads && index === si}
                  badge={sound.mute ? 'M' : sound.solo ? 'S' : null}
                  onPress={(i, opts) => pressPad(i, opts)}
                  onRelease={releasePad}
                  onDropFile={(i, file) => void loadFileIntoPad(gi, i, file)}
                />
              );
            }),
          )}
        </div>
      )}
      <footer className={styles.hints}>
        {HINTS[mode].map((h) => (
          <span key={h}>{h}</span>
        ))}
      </footer>
    </section>
  );
}
