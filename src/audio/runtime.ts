/**
 * Runtime de audio en vivo: el único AudioContext de la app y su cableado con el
 * store del transporte. El motor no depende de esto (se crea con `createEngine(ctx)`
 * y sirve igual en un contexto offline); esto es solo la instancia en vivo.
 */
import { useProject } from '../state/project';
import { useTransport } from '../state/transport';
import { createEngine, type Engine } from './engine';
import { createMetronome, type Metronome } from './metronome';
import { Mixer } from './mixer';
import { createPlayer, type Player } from './player';
import { createClock } from './scheduler/clock';
import { TICKS_PER_16TH } from './scheduler/timing';
import { LOOKAHEAD, ticksIn, Transport } from './scheduler/transport';
import { VisualQueue } from './scheduler/visualQueue';

export type Runtime = {
  ctx: AudioContext;
  engine: Engine;
  transport: Transport;
  metronome: Metronome;
  mixer: Mixer;
  player: Player;
  visual: VisualQueue;
  dispose: () => void;
};

/** Con la pestaña oculta se programa más adelante: el reloj puede atrasarse (D-025). */
export const LOOKAHEAD_HIDDEN = 0.25;
const STEPS_PER_BAR = 16;

let runtime: Runtime | null = null;

export function getRuntime(): Runtime | null {
  return runtime;
}

export function audioSupported(): boolean {
  return typeof window !== 'undefined' && 'AudioContext' in window;
}

/**
 * Llamar dentro de un gesto del usuario (punto de falla 1): crea el contexto si
 * hace falta y lo reanuda. Devuelve `true` si el audio quedó corriendo; si el
 * gesto no alcanzó (por ejemplo, Esc), se reintenta en el próximo.
 */
export async function bootAudio(): Promise<boolean> {
  if (!runtime) {
    runtime = createRuntime();
    // Acceso para depurar desde la consola en desarrollo.
    if (import.meta.env.DEV) (window as unknown as { __seq: Runtime }).__seq = runtime;
  }
  const { ctx } = runtime;
  if (ctx.state !== 'running') {
    try {
      await ctx.resume();
    } catch {
      // Sin activación de usuario: queda suspendido hasta el próximo gesto.
    }
  }
  return ctx.state === 'running';
}

function warnDev(msg: string) {
  if (import.meta.env.DEV) console.warn(`[seq-o1] ${msg}`);
}

function createRuntime(): Runtime {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  const engine = createEngine(ctx);
  const initial = useTransport.getState();
  const transport = new Transport(() => ctx.currentTime, {
    bpm: useProject.getState().project.bpm,
    swing: useProject.getState().project.swing,
  });
  const visual = new VisualQueue();
  const mixer = new Mixer(engine);
  mixer.sync(useProject.getState().project);
  const player = createPlayer(engine, mixer, () => useProject.getState().project);
  const unsubscribeProject = useProject.subscribe((s, prev) => {
    if (s.project === prev.project) return;
    mixer.sync(s.project);
    if (s.project.bpm !== prev.project.bpm) transport.setBpm(s.project.bpm);
    if (s.project.swing !== prev.project.swing) transport.setSwing(s.project.swing);
  });
  const metronome = createMetronome(engine, {
    onLate: (late) => warnDev(`click programado ${(late * 1000).toFixed(1)} ms tarde`),
  });
  metronome.enabled = initial.metronome;

  transport.addListener(metronome);
  transport.addListener({
    onWindow: (w) => {
      for (const tick of ticksIn(w.fromTick, w.toTick, TICKS_PER_16TH)) {
        const step = (tick / TICKS_PER_16TH) % STEPS_PER_BAR;
        visual.push({ time: w.timeOf(tick), kind: 'step', ref: step });
      }
    },
    onStop: (time) => {
      player.cancelAfter(time);
      visual.clear();
      visual.push({ time, kind: 'stop', ref: 0 });
    },
  });

  let skips = 0;
  const clock = createClock(() => {
    transport.pump();
    if (transport.skips !== skips) {
      skips = transport.skips;
      warnDev('el reloj se atrasó y se saltearon eventos');
    }
  });

  const unsubscribe = useTransport.subscribe((s, prev) => {
    if (s.metronome !== prev.metronome) metronome.enabled = s.metronome;
    if (s.playing !== prev.playing) {
      if (s.playing) {
        transport.start(0);
        clock.start();
      } else {
        transport.stop();
        clock.stop();
      }
    } else if (s.playing && s.restartSeq !== prev.restartSeq) {
      transport.start(0);
    }
  });

  const onVisibility = () => {
    transport.lookahead = document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD;
    transport.pump();
  };
  document.addEventListener('visibilitychange', onVisibility);
  onVisibility();

  // Safari puede volver a suspender el contexto: se reanuda en el próximo gesto.
  const resume = () => {
    if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume();
  };
  window.addEventListener('pointerdown', resume, true);
  window.addEventListener('keydown', resume, true);

  return {
    ctx,
    engine,
    transport,
    metronome,
    mixer,
    player,
    visual,
    dispose() {
      unsubscribe();
      unsubscribeProject();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', resume, true);
      window.removeEventListener('keydown', resume, true);
      transport.stop();
      clock.dispose();
      metronome.dispose();
      player.stopAll(ctx.currentTime);
      mixer.dispose();
      engine.dispose();
      void ctx.close();
    },
  };
}

if (import.meta.hot) {
  // Un AudioContext no sobrevive a un reemplazo en caliente: se recarga la página.
  import.meta.hot.dispose(() => {
    runtime?.dispose();
    runtime = null;
    location.reload();
  });
}
