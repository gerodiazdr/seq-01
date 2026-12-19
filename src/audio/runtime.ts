/**
 * Runtime de audio en vivo: el único AudioContext de la app y su cableado con el
 * store del transporte. El motor no depende de esto (se crea con `createEngine(ctx)`
 * y sirve igual en un contexto offline); esto es solo la instancia en vivo.
 */
import { useProject } from '../state/project';
import type { Project } from '../state/projectModel';
import { addRecordedEvent } from '../state/sequencerActions';
import { REPEAT_TICKS, useSettings } from '../state/settings';
import { useTransport } from '../state/transport';
import { useUi } from '../state/ui';
import { createEngine, type Engine } from './engine';
import { createMetronome, type Metronome } from './metronome';
import { Mixer } from './mixer';
import { loadSynthWorklet } from './engines/synth/node';
import { NoteRepeat } from './noteRepeat';
import { Arpeggiator } from './arp';
import { SampleBank } from './samples';
import { createPlayer, type Player } from './player';
import { Sequencer } from './sequencer';
import { SongConductor } from './song';
import { createClock } from './scheduler/clock';
import { TICKS_PER_BAR } from './scheduler/timing';
import { LOOKAHEAD, Transport } from './scheduler/transport';
import { VisualQueue } from './scheduler/visualQueue';
import { LiveFx } from './live/liveFx';
import { Resampler } from './resample';

export type Runtime = {
  ctx: AudioContext;
  engine: Engine;
  transport: Transport;
  metronome: Metronome;
  mixer: Mixer;
  player: Player;
  /** Si los sintes (AudioWorklet) están disponibles. */
  synthsReady: boolean;
  samples: SampleBank;
  sequencer: Sequencer;
  song: SongConductor;
  noteRepeat: NoteRepeat;
  arp: Arpeggiator;
  /** FX en vivo de la mano derecha (spec §6.4). */
  live: LiveFx;
  resampler: Resampler;
  visual: VisualQueue;
  dispose: () => void;
};

/** Con la pestaña oculta se programa más adelante: el reloj puede atrasarse (D-025). */
export const LOOKAHEAD_HIDDEN = 0.25;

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
  const rt = runtime;
  const { ctx } = rt;
  if (ctx.state !== 'running') {
    try {
      await ctx.resume();
    } catch {
      // Sin activación de usuario: queda suspendido hasta el próximo gesto.
    }
  }
  if (ctx.state !== 'running') return false;
  rt.synthsReady = await loadSynthWorklet(ctx);
  rt.mixer.setContext({ worklets: rt.synthsReady });
  if (rt.synthsReady) rt.live.attach();
  else warnDev('no se pudo cargar el AudioWorklet de los sintes');
  return true;
}

function sampleIds(p: Project): string[] {
  return p.groups.flatMap((g) =>
    g.sounds.flatMap((s) => (s.engine.type === 'sampler' ? [s.engine.sampleId] : [])),
  );
}

function warnDev(msg: string) {
  if (import.meta.env.DEV) console.warn(`[seq-01] ${msg}`);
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
  mixer.setContext({ bpm: useProject.getState().project.bpm });
  mixer.sync(useProject.getState().project);
  const samples = new SampleBank();
  const player = createPlayer(
    engine,
    mixer,
    () => useProject.getState().project,
    () => runtime?.synthsReady ?? false,
    samples,
  );
  samples.ensure(ctx, sampleIds(useProject.getState().project));
  player.setBpm(useProject.getState().project.bpm);
  const unsubscribeProject = useProject.subscribe((s, prev) => {
    if (s.project === prev.project) return;
    mixer.sync(s.project);
    player.syncParams(s.project);
    samples.ensure(ctx, sampleIds(s.project));
    if (s.project.bpm !== prev.project.bpm) {
      transport.setBpm(s.project.bpm);
      player.setBpm(s.project.bpm);
      mixer.setContext({ bpm: s.project.bpm });
    }
    if (s.project.swing !== prev.project.swing) transport.setSwing(s.project.swing);
  });
  const metronome = createMetronome(engine, {
    onLate: (late) => warnDev(`click programado ${(late * 1000).toFixed(1)} ms tarde`),
  });
  metronome.enabled = initial.metronome;

  const sequencer = new Sequencer({
    getProject: () => useProject.getState().project,
    player,
    visual,
    transport,
    queued: (gi) => useTransport.getState().queued[gi],
    switchTo: (gi, slot) => {
      useProject.getState().update((d) => void (d.currentPatterns[gi] = slot), { history: false });
      useTransport.getState().setQueued(gi, undefined);
    },
    launchMode: () => useSettings.getState().launchQuantize,
    viewGroup: () => useUi.getState().groupIndex,
    addEvent: addRecordedEvent,
    fill: () => useUi.getState().hold === 'fill',
  });

  const song = new SongConductor({
    getProject: () => useProject.getState().project,
    setPending: (sw) => sequencer.setPending(sw),
    visual,
    enabled: () => useTransport.getState().songMode === 'song',
    loop: true,
  });

  // Relojes propios (note repeat, arpegiador) que mantienen vivo el reloj sin transporte.
  const freeRunners = new Set<string>();
  const setFree = (who: string, running: boolean) => {
    if (running) {
      freeRunners.add(who);
      clock.start();
    } else {
      freeRunners.delete(who);
      if (!transport.isPlaying && freeRunners.size === 0) clock.stop();
    }
  };
  const noteRepeat = new NoteRepeat({
    player,
    visual,
    main: transport,
    now: () => ctx.currentTime,
    rateTicks: () => REPEAT_TICKS[useSettings.getState().repeatRate],
    bpm: () => useProject.getState().project.bpm,
    record: (gi, sound, tick, velocity, length) => {
      if (useTransport.getState().rec !== 'off')
        sequencer.recordAt(gi, sound, tick, velocity, length);
    },
    onFreeRunning: (running) => setFree('repeat', running),
  });

  const arp = new Arpeggiator({
    player,
    visual,
    main: transport,
    now: () => ctx.currentTime,
    bpm: () => useProject.getState().project.bpm,
    settings: () => {
      const a = useProject.getState().project.keys.arp;
      return { ...a, rateTicks: REPEAT_TICKS[a.rate] };
    },
    record: (gi, sound, tick, velocity, length, note) => {
      if (useTransport.getState().rec !== 'off')
        sequencer.recordAt(gi, sound, tick, velocity, length, note);
    },
    onFreeRunning: (running) => setFree('arp', running),
  });

  const live = new LiveFx({
    ctx,
    engine,
    mixer,
    transport,
    bpm: () => useProject.getState().project.bpm,
    onChange: (states) => useUi.getState().setLiveFx(states),
  });
  const resampler = new Resampler({
    ctx,
    engine,
    mixer,
    transport,
    bpm: () => useProject.getState().project.bpm,
    onStatus: (s) => useUi.getState().setResample(s),
  });

  // Orden: la song antes que el secuenciador (le pide el cambio de escena de esta ventana) y
  // el secuenciador antes que el note repeat (lo grabado en esta ventana no se duplica).
  transport.addListener(song);
  transport.addListener(sequencer);
  transport.addListener(noteRepeat);
  transport.addListener(arp);
  transport.addListener(metronome);
  transport.addListener({
    onStop: (time) => {
      player.cancelAfter(time);
      visual.clear();
      visual.push({ time, kind: 'stop', ref: 0 });
    },
  });

  let skips = 0;
  const clock = createClock(() => {
    transport.pump();
    noteRepeat.pump();
    arp.pump();
    if (transport.skips !== skips) {
      skips = transport.skips;
      warnDev('el reloj se atrasó y se saltearon eventos');
    }
  });

  const unsubscribe = useTransport.subscribe((s, prev) => {
    if (s.metronome !== prev.metronome) metronome.enabled = s.metronome;
    if (s.playing !== prev.playing) {
      if (s.playing) {
        transport.start(s.rec === 'countIn' ? -TICKS_PER_BAR : 0);
        clock.start();
      } else {
        transport.stop();
        if (freeRunners.size === 0) clock.stop();
      }
    } else if (s.playing && s.restartSeq !== prev.restartSeq) {
      transport.start(s.rec === 'countIn' ? -TICKS_PER_BAR : 0);
    }
  });

  // El arpegiador se frena al perder el foco, al ocultar la pestaña o al salir de KEYS,
  // aunque esté en latch (punto de falla 16).
  const stopArp = () => {
    if (!arp.active) return;
    arp.releaseAll();
    useUi.getState().setHeldNotes([]);
  };
  const onVisibility = () => {
    transport.lookahead = document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD;
    if (document.hidden) stopArp();
    transport.pump();
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('blur', stopArp);
  const unsubscribeMode = useUi.subscribe((s, prev) => {
    if (s.mode !== prev.mode && s.mode !== 'keys') stopArp();
  });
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
    synthsReady: false,
    samples,
    sequencer,
    song,
    noteRepeat,
    arp,
    live,
    resampler,
    visual,
    dispose() {
      unsubscribe();
      unsubscribeProject();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', stopArp);
      unsubscribeMode();
      window.removeEventListener('pointerdown', resume, true);
      window.removeEventListener('keydown', resume, true);
      transport.stop();
      resampler.cancel();
      live.dispose();
      noteRepeat.releaseAll();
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
