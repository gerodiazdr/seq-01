/**
 * Export offline (punto de falla 10): el mismo engine, mixer, player, secuenciador
 * y song que en vivo, sobre un OfflineAudioContext con los worklets cargados. Se
 * programa por tramos con `suspend()` para no crear todos los nodos de golpe y
 * poder informar el progreso.
 */
import { songLengthTicks, songTimeline, sceneLengthTicks } from '../../sequencer/song';
import { computeGates, type Project } from '../../state/projectModel';
import { createEngine } from '../engine';
import { delaySeconds, FX_DEFS, resolveFxParams } from '../fx/defs';
import { loadSynthWorklet } from '../engines/synth/node';
import { Mixer } from '../mixer';
import { createPlayer } from '../player';
import { SampleBank } from '../samples';
import { PPQ } from '../scheduler/timing';
import { Transport, type TransportListener } from '../scheduler/transport';
import type { VisualQueue } from '../scheduler/visualQueue';
import { Sequencer } from '../sequencer';
import { SongConductor } from '../song';

export type ExportTarget =
  | { kind: 'pattern'; group: number; slot: number }
  | { kind: 'scene'; scene: number }
  | { kind: 'song' };

export type ExportPlan = {
  ticks: number;
  /** Duración musical (sin la cola de efectos). */
  seconds: number;
  label: string;
};

const ticksToSeconds = (ticks: number, bpm: number) => ((ticks / PPQ) * 60) / bpm;

export function exportPlan(p: Project, t: ExportTarget): ExportPlan | null {
  let ticks: number;
  let label: string;
  if (t.kind === 'pattern') {
    const pattern = p.groups[t.group]?.patterns[t.slot];
    if (!pattern) return null;
    ticks = pattern.lengthTicks;
    label = `pattern ${t.slot + 1} · ${pattern.name}`;
  } else if (t.kind === 'scene') {
    const scene = p.scenes[t.scene];
    if (!scene) return null;
    ticks = sceneLengthTicks(p, scene);
    label = `escena ${t.scene + 1} · ${scene.name}`;
  } else {
    ticks = songLengthTicks(p);
    if (!ticks) return null;
    label = 'song';
  }
  return { ticks, seconds: ticksToSeconds(ticks, p.bpm), label };
}

/** Cola de la reverb y del delay si algo les manda (o si están en un insert). */
export function tailSeconds(p: Project): number {
  const sounds = p.groups.flatMap((g) => g.sounds);
  const slots = [
    ...p.master.inserts,
    ...p.groups.flatMap((g) => [...g.inserts, ...g.sounds.flatMap((s) => s.inserts)]),
  ];
  let tail = 0.5;
  const rev = (params: Record<string, number>) => {
    const q = resolveFxParams(FX_DEFS.reverb, params);
    return (q.decay! + q.predelay!) / 1000;
  };
  const dly = (params: Record<string, number>) => {
    const q = resolveFxParams(FX_DEFS.delay, params);
    const fb = Math.min(0.95, q.feedback! / 100);
    const repeats = fb > 0.01 ? Math.log(0.001) / Math.log(fb) : 1;
    return delaySeconds(q.time!, p.bpm) * (repeats + 1);
  };
  if (sounds.some((s) => s.sendA > 0)) tail = Math.max(tail, rev(p.master.sendA.params));
  if (sounds.some((s) => s.sendB > 0)) tail = Math.max(tail, dly(p.master.sendB.params));
  for (const s of slots) {
    if (s.bypass) continue;
    if (s.type === 'reverb') tail = Math.max(tail, rev(s.params));
    if (s.type === 'delay') tail = Math.max(tail, dly(s.params));
  }
  return Math.min(10, tail + 0.25);
}

/** Proyecto armado para el export: qué toca cada grupo al arrancar. */
function arrange(p: Project, t: ExportTarget): Project {
  const q = structuredClone(p);
  if (t.kind === 'pattern')
    q.currentPatterns = q.currentPatterns.map((_, gi) => (gi === t.group ? t.slot : null));
  else if (t.kind === 'scene') q.currentPatterns = [...q.scenes[t.scene]!.patternByGroup];
  return q;
}

export type RenderOptions = {
  sampleRate: number;
  /** Progreso: segundos renderizados, total y qué suena (en la song). */
  onProgress?: (done: number, total: number, label: string) => void;
  signal?: AbortSignal;
  /** Samples ya decodificados (los del runtime en vivo); si no, se cargan de IndexedDB. */
  samples?: SampleBank;
  /** Stem: solo suena este grupo (con sus envíos). */
  stem?: number;
  /** Con o sin el limiter del master (los stems van sin él). */
  limiter?: boolean;
};

/**
 * Grupos que suenan en lo que se exporta (los que tienen stem): con un pattern con
 * eventos en algún momento y audibles (sin mute, o con el solo).
 */
export function stemGroups(p: Project, t: ExportTarget): number[] {
  const gates = computeGates(p).groups;
  const slots = new Set<string>();
  const add = (g: number, slot: number | null | undefined) => {
    if (slot !== null && slot !== undefined) slots.add(`${g}:${slot}`);
  };
  if (t.kind === 'pattern') add(t.group, t.slot);
  else if (t.kind === 'scene') p.scenes[t.scene]?.patternByGroup.forEach((s, g) => add(g, s));
  else
    for (const s of songTimeline(p))
      p.scenes[s.scene]?.patternByGroup.forEach((slot, g) => add(g, slot));
  const out = new Set<number>();
  for (const key of slots) {
    const [g, slot] = key.split(':').map(Number) as [number, number];
    if (gates[g] && p.groups[g]?.patterns[slot]?.events.length) out.add(g);
  }
  return [...out].sort((a, b) => a - b);
}

export class ExportAborted extends Error {
  constructor() {
    super('Export cancelado');
  }
}

/**
 * Tope de espera de los sintes por tramo. Cada contexto offline arranca su propio
 * worklet (y arma sus tablas): con la máquina cargada puede tardar.
 */
const FLUSH_MS = 10000;

/**
 * Fundido de 50 ms al final, por si la cola no llegó al silencio. El largo es fijo
 * (música + cola calculada): recortar por umbral no sería reproducible, porque el
 * convolver varía en el último bit y eso mueve el punto de corte.
 */
function fadeOut(buffer: AudioBuffer): Float32Array[] {
  const n = Math.min(buffer.length, Math.round(buffer.sampleRate * 0.05));
  return Array.from({ length: buffer.numberOfChannels }, (_, c) => {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < n; i++) d[d.length - n + i]! *= 1 - (i + 1) / n;
    return d;
  });
}

export async function renderProject(
  project: Project,
  target: ExportTarget,
  opts: RenderOptions,
): Promise<{ channels: Float32Array[]; sampleRate: number; seconds: number }> {
  const plan = exportPlan(project, target);
  if (!plan) throw new Error('No hay nada para exportar.');
  const p = arrange(project, target);
  const sr = opts.sampleRate;
  const total = plan.seconds + tailSeconds(p);
  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const worklets = await loadSynthWorklet(ctx);
  const engine = createEngine(ctx, { meters: false, limiter: opts.limiter ?? true });
  const mixer = new Mixer(engine);
  mixer.setContext({ bpm: p.bpm, worklets });
  mixer.sync(p, true);
  if (opts.stem !== undefined) mixer.setStem(opts.stem);
  const samples = opts.samples ?? new SampleBank();
  const ids = p.groups.flatMap((g) =>
    g.sounds.flatMap((s) => (s.engine.type === 'sampler' ? [s.engine.sampleId] : [])),
  );
  await samples.load(ctx, ids);
  const player = createPlayer(
    engine,
    mixer,
    () => p,
    () => worklets,
    samples,
  );
  player.setBpm(p.bpm);
  player.syncParams(p);

  // Ventanas de 1 s (múltiplo del quantum de render), programadas con 2 s de adelanto.
  const chunk = (128 * Math.round(sr / 128)) / sr;
  let cursor = 0;
  const transport = new Transport(() => cursor, {
    bpm: p.bpm,
    swing: p.swing,
    lookahead: chunk * 2,
    startDelay: 0,
    maxLateness: Infinity,
  });
  const visual = { push: () => {} } as unknown as VisualQueue;
  const sequencer = new Sequencer({
    getProject: () => p,
    player,
    visual,
    transport,
    queued: () => undefined,
    switchTo: (gi, slot) => void (p.currentPatterns[gi] = slot),
    launchMode: () => 'bar',
    viewGroup: () => 0,
    addEvent: () => {
      throw new Error('El export no graba.');
    },
  });
  // Nada empieza después del final: el resto es la cola de los efectos.
  const end = plan.ticks;
  const clipped: TransportListener = {
    onStart: (time, tick) => sequencer.onStart(time, tick),
    onWindow: (w) => {
      if (w.fromTick < end) sequencer.onWindow({ ...w, toTick: Math.min(w.toTick, end) });
    },
  };
  if (target.kind === 'song') {
    const song = new SongConductor({
      getProject: () => p,
      setPending: (sw) => sequencer.setPending(sw),
      enabled: () => true,
      loop: false,
    });
    transport.addListener(song);
  }
  transport.addListener(clipped);

  const timeline = target.kind === 'song' ? songTimeline(p) : [];
  const describe = (sec: number): string => {
    if (!timeline.length) return plan.label;
    const tick = (sec / 60) * p.bpm * PPQ;
    const s = timeline.find((x) => tick < x.end) ?? timeline.at(-1)!;
    const loop = Math.min(s.repeats, Math.floor((tick - s.start) / s.loopTicks) + 1);
    return `escena ${s.scene + 1} ${p.scenes[s.scene]?.name ?? ''} · vuelta ${loop} de ${s.repeats}`;
  };

  let aborted = false;
  const onAbort = () => (aborted = true);
  opts.signal?.addEventListener('abort', onAbort);
  // Firefox no tiene `suspend()` en el contexto offline: ahí se programa todo antes de
  // renderizar (en las mismas ventanas, para que la song cambie igual) y no hay progreso.
  const canSuspend = typeof (ctx as { suspend?: unknown }).suspend === 'function';
  if (canSuspend) {
    for (let t = chunk; t < total; t += chunk) {
      void ctx.suspend(t).then(async () => {
        if (!aborted) {
          cursor = t;
          transport.pump();
          // Las notas de los sintes viajan por mensajes: se espera a que lleguen antes de seguir.
          await player.flush(FLUSH_MS);
          opts.onProgress?.(Math.min(t, total), total, describe(t));
        }
        void ctx.resume();
      });
    }
    transport.start(0);
  } else {
    transport.start(0);
    for (let t = chunk; t < total; t += chunk) {
      cursor = t;
      transport.pump();
    }
  }
  await player.flush(FLUSH_MS);
  opts.onProgress?.(
    0,
    total,
    canSuspend ? describe(0) : `${plan.label} · sin progreso en este navegador`,
  );
  const rendered = await ctx.startRendering();
  opts.signal?.removeEventListener('abort', onAbort);
  if (aborted) throw new ExportAborted();
  opts.onProgress?.(total, total, describe(plan.seconds));
  return {
    channels: fadeOut(rendered),
    sampleRate: sr,
    seconds: plan.seconds,
  };
}
