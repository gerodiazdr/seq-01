import { useEffect, useState } from 'react';
import { audioSupported, bootAudio } from '../../audio/runtime';
import { PRODUCT_NAME } from '../../brand';
import { useKeyLabel } from '../useKeyLabel';
import { PAD_GRID_CODES, padIndexAt } from '../../input/padLayout';
import { color } from '../palette';
import { DeviceFrame } from './DeviceFrame';
import styles from './BootScreen.module.css';

const FIRST_KEYS: { actions: string[]; text: string }[] = [
  { actions: ['transport.toggle'], text: 'play / stop' },
  { actions: [1, 2, 3, 4].map((n) => `pad.trigger.${n}`), text: 'tocar la fila de abajo de pads' },
  { actions: ['mode.next'], text: 'cambiar de modo: PAD · KEYS · STEP' },
  { actions: ['transport.rec'], text: 'grabar, con count-in' },
  { actions: [1, 2, 3, 4].map((n) => `encoder.arm.${n}`), text: 'armar un encoder' },
  { actions: ['encoder.dec', 'encoder.inc'], text: 'girar el encoder armado' },
  { actions: ['group.prev', 'group.next'], text: 'grupo anterior / siguiente' },
  { actions: ['help.keymap'], text: 'ver el mapa de teclado completo' },
];

function tips(): { color: string; text: string }[] {
  const list: { color: string; text: string }[] = [
    {
      color: color.blue,
      text: 'Pensado para Chrome y Edge en desktop. Firefox y Safari funcionan con algunas diferencias.',
    },
    { color: color.green, text: 'Tus proyectos y samples se guardan solos en este navegador.' },
    {
      color: color.yellow,
      text: `Algunos teclados no registran tres o más teclas a la vez: no es un error de ${PRODUCT_NAME}.`,
    },
  ];
  if (!window.isSecureContext) {
    list[0] = {
      color: color.orange,
      text: 'Abrilo por HTTPS (o en localhost): sin un contexto seguro los instrumentos no funcionan.',
    };
  }
  return list;
}

/**
 * Pantalla de arranque: el AudioContext solo puede arrancar con un gesto del
 * usuario (punto de falla 1). Cualquier tecla o click lo crea y lo reanuda.
 */
const LEAVE_MS = 160;

const STATUS = {
  idle: 'audio en espera',
  starting: 'arrancando el audio…',
  failed: 'el audio no arrancó · probá otra tecla',
  leaving: 'listo',
} as const;

export function BootScreen({ onBooted }: { onBooted: () => void }) {
  const supported = audioSupported();
  const keyOf = useKeyLabel();
  const keysLabel = (actions: string[]) =>
    actions.map((id) => keyOf(id, id.startsWith('pad.') ? 'pad' : 'global') || '—').join(' ');

  const [phase, setPhase] = useState<'idle' | 'starting' | 'failed' | 'leaving'>('idle');

  useEffect(() => {
    if (!supported) return;
    let done = false;
    const onGesture = () => {
      if (done) return;
      setPhase('starting');
      void bootAudio().then((running) => {
        if (done) return;
        if (!running) return setPhase('failed');
        done = true;
        // La pantalla se apaga (160 ms) y aparece el dispositivo.
        setPhase('leaving');
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        setTimeout(onBooted, reduced ? 0 : LEAVE_MS);
      });
    };
    window.addEventListener('keydown', onGesture);
    window.addEventListener('pointerdown', onGesture);
    return () => {
      done = true;
      window.removeEventListener('keydown', onGesture);
      window.removeEventListener('pointerdown', onGesture);
    };
  }, [supported, onBooted]);

  return (
    <DeviceFrame>
      <div className={styles.boot} data-phase={phase}>
        <header className={styles.top}>
          <span className={styles.name}>{PRODUCT_NAME}</span>
          <span className={styles.divider} />
          <span className={styles.tagline}>groovebox para el navegador</span>
          <span className={styles.status}>
            <span className={styles.dot} />
            {STATUS[phase]}
          </span>
        </header>

        <section className={styles.screen}>
          <h1 className={styles.title}>{PRODUCT_NAME}</h1>
          <svg
            className={styles.wave}
            width="640"
            height="56"
            viewBox="0 0 640 56"
            aria-hidden="true"
          >
            <path
              d="M0 28 H252 C 262 28, 266 12, 276 28 S 292 46, 302 28 S 318 16, 328 28 S 344 38, 352 28 H640"
              fill="none"
              stroke={color.orange}
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          {supported ? (
            <>
              <div className={styles.prompt}>
                apretá cualquier tecla
                <span className={styles.cursor} />
              </div>
              <div className={styles.sub}>
                el audio arranca con tu primer gesto · después, Space y ya suena
              </div>
            </>
          ) : (
            <>
              <div className={styles.prompt}>este navegador no tiene Web Audio</div>
              <div className={styles.sub}>
                probá con Chrome, Edge, Firefox o Safari actualizados
              </div>
            </>
          )}
        </section>

        <div className={styles.bottom}>
          <section className={styles.hands}>
            <div className={styles.cardHead}>
              <span className={styles.cardTitle}>Tu mano izquierda</span>
              <span className={styles.cardHint}>pads 1–16</span>
            </div>
            <div className={styles.padGrid}>
              {PAD_GRID_CODES.map((row, r) =>
                row.map((code, c) => {
                  const n = padIndexAt(r, c) + 1;
                  return (
                    <span key={code} className={styles.padKey} data-first={n === 1 || undefined}>
                      <span className={styles.padLetter}>{keyOf(`pad.trigger.${n}`, 'pad')}</span>
                      <span className={styles.padNum}>pad {String(n).padStart(2, '0')}</span>
                    </span>
                  );
                }),
              )}
            </div>
          </section>

          <section className={styles.keys}>
            <span className={styles.cardTitle}>Primeras teclas</span>
            <div className={styles.keyList}>
              {FIRST_KEYS.map((k) => (
                <div key={k.text} className={styles.keyRow}>
                  <span className={styles.keycap}>{keysLabel(k.actions)}</span>
                  <span className={styles.keyText}>{k.text}</span>
                </div>
              ))}
            </div>
          </section>

          <section className={styles.tips}>
            <span className={styles.cardTitle}>Antes de empezar</span>
            {tips().map((t) => (
              <div key={t.text} className={styles.tip}>
                <span className={styles.tipSwatch} style={{ background: t.color }} />
                <span className={styles.tipText}>{t.text}</span>
              </div>
            ))}
          </section>
        </div>
      </div>
    </DeviceFrame>
  );
}
