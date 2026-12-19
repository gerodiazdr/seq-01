/**
 * Resampleo (spec §5.4): graba la salida del master (con los FX en vivo) o el bus de un
 * grupo (sin envíos) por 1, 2, 4 u 8 compases o libre. Arranca en el próximo compás (o al
 * apretar play) y corta en el compás. El audio llega del worklet en tandas de ~0,5 s.
 */
import type { CaptureMessage } from './engines/synth/synth.worklet';
import type { Engine } from './engine';
import type { Mixer } from './mixer';
import { TICKS_PER_BAR } from './scheduler/timing';
import type { Transport } from './scheduler/transport';

/** `master` o el índice del grupo. */
export type ResampleSource = 'master' | number;
/** Compases; 0 = libre. */
export type ResampleBars = 0 | 1 | 2 | 4 | 8;
export const RESAMPLE_BARS: readonly ResampleBars[] = [1, 2, 4, 8, 0];
/** Tope de una grabación libre (corta aunque nadie la frene; punto de falla 32). */
export const MAX_FREE_SECONDS = 64;
/** Picos por segundo de la forma de onda que se ve mientras graba. */
export const PEAKS_PER_SECOND = 40;

export type ResamplePhase = 'idle' | 'waiting' | 'recording' | 'saving';

export type ResampleStatus = {
  phase: ResamplePhase;
  source: ResampleSource;
  bars: ResampleBars;
  /** Tiempos de contexto de inicio y fin (el fin se acorta al frenar una libre). */
  from: number;
  to: number;
  peaks: number[];
};

export type ResamplerDeps = {
  ctx: AudioContext;
  engine: Engine;
  mixer: Mixer;
  transport: Transport;
  bpm: () => number;
  onStatus?: (s: ResampleStatus) => void;
};

/** Qué hacer con lo grabado (guardarlo en un pad): lo pasa quien arma la grabación. */
export type ResampleDone = (
  channels: [Float32Array, Float32Array],
  sampleRate: number,
) => Promise<void>;

const IDLE: ResampleStatus = {
  phase: 'idle',
  source: 'master',
  bars: 4,
  from: 0,
  to: 0,
  peaks: [],
};

export class Resampler {
  private readonly deps: ResamplerDeps;
  private node: AudioWorkletNode | null = null;
  private sink: GainNode | null = null;
  private chunks: [Float32Array, Float32Array][] = [];
  private unlisten: (() => void) | null = null;
  private peakAcc = 0;
  private peakCount = 0;
  private onDone: ResampleDone | null = null;
  status: ResampleStatus = IDLE;

  constructor(deps: ResamplerDeps) {
    this.deps = deps;
  }

  get busy(): boolean {
    return this.status.phase !== 'idle';
  }

  /** Arma la grabación. `false` si ya hay una o si el worklet no está disponible. */
  arm(source: ResampleSource, bars: ResampleBars, onDone: ResampleDone): boolean {
    if (this.busy) return false;
    this.onDone = onDone;
    const { ctx, engine, mixer, transport } = this.deps;
    const tap = source === 'master' ? engine.master : mixer.groupOutput(source);
    if (!tap) return false;
    try {
      this.node = new AudioWorkletNode(ctx, 'seq-01-capture', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: 2,
        channelCountMode: 'explicit',
        channelInterpretation: 'speakers',
      });
    } catch {
      return false;
    }
    // La salida no suena: solo mantiene el nodo en el grafo que procesa el navegador.
    this.sink = ctx.createGain();
    this.sink.gain.value = 0;
    tap.connect(this.node);
    this.node.connect(this.sink).connect(ctx.destination);
    this.node.port.onmessage = (e) => this.onMessage(e.data);
    this.chunks = [];
    this.peakAcc = 0;
    this.peakCount = 0;
    if (transport.isPlaying) this.start(this.nextBar(), source, bars);
    else {
      this.setStatus({ ...IDLE, phase: 'waiting', source, bars });
      // Con el transporte parado espera el play y graba desde el compás 1.
      this.unlisten = transport.addListener({
        onStart: (time, tick) => {
          this.unlisten?.();
          this.unlisten = null;
          const from = tick < 0 ? transport.tempo.timeAt(0) : time;
          this.start(from, source, bars);
        },
      });
    }
    return true;
  }

  /** Corta en el próximo compás (una libre, o una de largo fijo antes de tiempo). */
  stop(): void {
    if (this.status.phase === 'waiting') return this.cancel();
    if (this.status.phase !== 'recording') return;
    const { ctx } = this.deps;
    // Antes de que arranque no hay nada que guardar.
    if (ctx.currentTime < this.status.from) return this.cancel();
    const at = Math.min(this.status.to, this.nextBar());
    this.post({ t: 'stopAt', time: at });
    this.setStatus({ ...this.status, to: at });
  }

  /** Descarta lo grabado. */
  cancel(): void {
    this.post({ t: 'cancel' });
    this.cleanup();
  }

  private start(from: number, source: ResampleSource, bars: ResampleBars): void {
    const barSec = (TICKS_PER_BAR / 96) * (60 / this.deps.bpm());
    const to = bars ? from + bars * barSec : from + MAX_FREE_SECONDS;
    this.post({ t: 'arm', from, to });
    this.setStatus({ phase: 'recording', source, bars, from, to, peaks: [] });
  }

  /** Próximo compás del transporte (o ya, si está parado). */
  private nextBar(): number {
    const { ctx, transport } = this.deps;
    const now = ctx.currentTime;
    if (!transport.isPlaying) return now;
    const tick = transport.tempo.tickAt(now);
    const next = Math.ceil(tick / TICKS_PER_BAR - 1e-6) * TICKS_PER_BAR;
    return Math.max(now, transport.tempo.timeAt(next));
  }

  private onMessage(m: { t: string; l?: Float32Array; r?: Float32Array; frames?: number }): void {
    if (m.t === 'chunk' && m.l && m.r) {
      const n = m.frames ?? m.l.length;
      const l = m.l.slice(0, n);
      const r = m.r.slice(0, n);
      this.chunks.push([l, r]);
      // El buffer vuelve al pool del worklet.
      this.node?.port.postMessage({ t: 'buffer', l: m.l, r: m.r } satisfies CaptureMessage, [
        m.l.buffer,
        m.r.buffer,
      ]);
      this.addPeaks(l, r);
      return;
    }
    if (m.t === 'done') void this.finish();
  }

  private addPeaks(l: Float32Array, r: Float32Array): void {
    const every = Math.max(1, Math.round(this.deps.ctx.sampleRate / PEAKS_PER_SECOND));
    const peaks = [...this.status.peaks];
    for (let i = 0; i < l.length; i++) {
      this.peakAcc = Math.max(this.peakAcc, Math.abs(l[i]!), Math.abs(r[i]!));
      if (++this.peakCount === every) {
        peaks.push(this.peakAcc);
        this.peakAcc = 0;
        this.peakCount = 0;
      }
    }
    this.setStatus({ ...this.status, peaks });
  }

  private async finish(): Promise<void> {
    const frames = this.chunks.reduce((n, c) => n + c[0].length, 0);
    const chunks = this.chunks;
    this.setStatus({ ...this.status, phase: 'saving' });
    this.disconnect();
    if (frames > 0) {
      const l = new Float32Array(frames);
      const r = new Float32Array(frames);
      let at = 0;
      for (const [cl, cr] of chunks) {
        l.set(cl, at);
        r.set(cr, at);
        at += cl.length;
      }
      try {
        await this.onDone?.([l, r], this.deps.ctx.sampleRate);
      } catch {
        // `onDone` avisa sus errores; acá solo hay que volver a idle.
      }
    }
    this.cleanup();
  }

  private post(m: CaptureMessage): void {
    this.node?.port.postMessage(m);
  }

  private disconnect(): void {
    this.node?.disconnect();
    this.sink?.disconnect();
    if (this.node) {
      const { engine, mixer } = this.deps;
      const tap =
        this.status.source === 'master' ? engine.master : mixer.groupOutput(this.status.source);
      try {
        tap?.disconnect(this.node);
      } catch {
        // Ya estaba desconectado.
      }
    }
    this.node = null;
    this.sink = null;
  }

  private cleanup(): void {
    this.unlisten?.();
    this.unlisten = null;
    this.disconnect();
    this.chunks = [];
    this.onDone = null;
    this.setStatus(IDLE);
  }

  private setStatus(s: ResampleStatus): void {
    this.status = s;
    this.deps.onStatus?.(s);
  }
}
