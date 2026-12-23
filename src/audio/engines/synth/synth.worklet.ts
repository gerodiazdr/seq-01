/**
 * AudioWorklet de los sintes (punto de falla 8: autocontenido; Vite lo empaqueta
 * con sus imports vía `?worker&url`). Cada nodo es un sonido con hasta 8 voces.
 * Las notas llegan con su tiempo de contexto y se aplican con precisión de muestra.
 * El mismo módulo registra el crusher, los FX en vivo y la captura del resampleo.
 */
import { LiveCore, LiveQueue, type CoreFx } from '../../live/liveCore';
import { LadderSynth } from '../ladder/core';
import { Fm4Synth } from './fm4core';
import { SubtractSynth } from './subcore';

declare const sampleRate: number;
declare const currentTime: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  process?(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
    params: Record<string, Float32Array>,
  ): boolean;
}
declare function registerProcessor(
  name: string,
  ctor: new (options?: unknown) => AudioWorkletProcessor,
): void;

export type SynthMessage =
  | { t: 'on'; time: number; note: number; vel: number; id: number }
  | { t: 'off'; time: number; id: number }
  | { t: 'alloff'; time: number }
  | { t: 'stop'; time: number }
  | { t: 'params'; values: number[] }
  | { t: 'bpm'; bpm: number }
  | { t: 'kill' }
  /** Responde `pong` cuando procesó todo lo anterior (el export espera antes de seguir). */
  | { t: 'ping'; id: number };

type Queued = { time: number; kind: 0 | 1 | 2; note: number; vel: number; id: number };

type Core = {
  noteOn(note: number, vel: number, id: number): void;
  noteOff(id: number): void;
  allNotesOff(): void;
  kill(): void;
  setParams(values: ArrayLike<number>): void;
  setBpm(bpm: number): void;
  render(out: Float32Array, start: number, end: number): void;
  readonly activeVoices: number;
  levels(): Float32Array;
};

const BLOCK = 128;
const LEVELS_EVERY = Math.round(48000 / 30 / BLOCK);

function makeProcessor(create: (sr: number) => Core) {
  return class extends AudioWorkletProcessor {
    private readonly core = create(sampleRate);
    private readonly queue: Queued[] = [];
    private blocks = 0;
    private wasActive = false;

    constructor() {
      super();
      this.port.onmessage = (e: MessageEvent<SynthMessage>) => this.onMessage(e.data);
    }

    private insert(q: Queued): void {
      let i = this.queue.length;
      while (i > 0 && this.queue[i - 1]!.time > q.time) i--;
      this.queue.splice(i, 0, q);
    }

    private onMessage(m: SynthMessage): void {
      switch (m.t) {
        case 'on':
          return this.insert({ time: m.time, kind: 0, note: m.note, vel: m.vel, id: m.id });
        case 'off':
          return this.insert({ time: m.time, kind: 1, note: 0, vel: 0, id: m.id });
        case 'alloff':
          return this.insert({ time: m.time, kind: 2, note: 0, vel: 0, id: 0 });
        case 'stop':
          // Descarta lo programado después de `time` y suelta todo en ese momento.
          for (let i = this.queue.length - 1; i >= 0; i--)
            if (this.queue[i]!.time >= m.time) this.queue.splice(i, 1);
          return this.insert({ time: m.time, kind: 2, note: 0, vel: 0, id: 0 });
        case 'params':
          return this.core.setParams(m.values);
        case 'bpm':
          return this.core.setBpm(m.bpm);
        case 'kill':
          this.queue.length = 0;
          return this.core.kill();
        case 'ping':
          return this.port.postMessage({ t: 'pong', id: m.id });
      }
    }

    process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
      const out = outputs[0]?.[0];
      if (!out) return true;
      const end = currentTime + BLOCK / sampleRate;
      let frame = 0;
      while (this.queue.length > 0 && this.queue[0]!.time < end) {
        const q = this.queue.shift()!;
        const f = Math.min(BLOCK, Math.max(0, Math.round((q.time - currentTime) * sampleRate)));
        if (f > frame) {
          this.core.render(out, frame, f);
          frame = f;
        }
        if (q.kind === 0) this.core.noteOn(q.note, q.vel, q.id);
        else if (q.kind === 1) this.core.noteOff(q.id);
        else this.core.allNotesOff();
      }
      const active = this.core.activeVoices > 0;
      if (active || frame > 0) this.core.render(out, frame, BLOCK);
      // Niveles para el display ~30 veces por segundo, nunca por bloque (punto de falla 7).
      // Al apagarse la última voz se avisa enseguida (si no, quedaría "sonando" en la UI).
      if ((active && ++this.blocks >= LEVELS_EVERY) || (this.wasActive && !active)) {
        this.blocks = 0;
        const l = this.core.levels();
        this.port.postMessage({
          t: 'levels',
          a: l[0],
          b: l[1],
          c: l[2],
          d: l[3],
          voices: this.core.activeVoices,
        });
      }
      this.wasActive = active;
      return true;
    }
  };
}

registerProcessor(
  'seq-01-fm4',
  makeProcessor((sr) => new Fm4Synth(sr)),
);
registerProcessor(
  'seq-01-subtract',
  makeProcessor((sr) => new SubtractSynth(sr)),
);
registerProcessor(
  'seq-01-ladder',
  makeProcessor((sr) => new LadderSynth(sr)),
);

/**
 * Crusher (spec §6): reducción de bits y de sample rate (sample & hold).
 * Parámetros k-rate: alcanza con un valor por bloque.
 */
class CrusherProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'bits', defaultValue: 8, minValue: 1, maxValue: 16, automationRate: 'k-rate' },
      {
        name: 'rate',
        defaultValue: 12000,
        minValue: 100,
        maxValue: 96000,
        automationRate: 'k-rate',
      },
    ];
  }

  private phase = 0;
  private readonly held = new Float32Array(2);

  process(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
    params: Record<string, Float32Array>,
  ): boolean {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !output || input.length === 0) return true;
    const half = 2 ** ((params.bits?.[0] ?? 8) - 1);
    const step = Math.min(1, (params.rate?.[0] ?? sampleRate) / sampleRate);
    const frames = input[0]!.length;
    let phase = this.phase;
    for (let n = 0; n < frames; n++) {
      phase += step;
      const take = phase >= 1;
      if (take) phase -= 1;
      for (let ch = 0; ch < output.length; ch++) {
        const x = (input[ch] ?? input[0]!)[n]!;
        if (take) this.held[ch] = Math.round(x * half) / half;
        output[ch]![n] = this.held[ch]!;
      }
    }
    this.phase = phase;
    return true;
  }
}

registerProcessor('seq-01-crusher', CrusherProcessor);

declare const currentFrame: number;

export type LiveMessage =
  | { t: 'start'; fx: CoreFx; time: number; len: number }
  | { t: 'stop'; fx: CoreFx; time: number }
  | { t: 'reset' }
  | { t: 'ping'; id: number };

/**
 * FX en vivo (spec §6.4) en el punto `perform` del master. La entrada y la salida llegan
 * cuantizadas con su tiempo de contexto y se aplican en la muestra exacta (punto de falla 30).
 */
class LiveProcessor extends AudioWorkletProcessor {
  private readonly core = new LiveCore(sampleRate);
  private readonly queue = new LiveQueue();
  private readonly zeros = new Float32Array(BLOCK);
  private fragPending = false;

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<LiveMessage>) => {
      const m = e.data;
      if (m.t === 'reset') {
        this.queue.clear();
        this.core.reset();
        return;
      }
      if (m.t === 'ping') {
        this.port.postMessage({ t: 'pong', id: m.id });
        return;
      }
      const frame = Math.round(m.time * sampleRate);
      this.queue.push({ frame, fx: m.fx, on: m.t === 'start', len: m.t === 'start' ? m.len : 0 });
      if (m.t === 'start' && m.fx.startsWith('stutter')) this.fragPending = true;
    };
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0];
    if (!out?.[0]) return true;
    const input = inputs[0];
    const inL = input?.[0] ?? this.zeros;
    const inR = input?.[1] ?? inL;
    const outL = out[0];
    const outR = out[1] ?? out[0];
    this.queue.render(this.core, inL, inR, outL, outR, outL.length, currentFrame);
    // Los picos del fragmento van una vez por stutter, cuando termina la primera pasada.
    if (this.fragPending && this.core.fragReady) {
      this.fragPending = false;
      this.port.postMessage({ t: 'frag', peaks: this.core.fragPeaks });
    }
    return true;
  }
}

registerProcessor('seq-01-live', LiveProcessor);

export type CaptureMessage =
  /** Graba de `from` a `to` (tiempos de contexto); `to` puede achicarse con `stopAt`. */
  | { t: 'arm'; from: number; to: number }
  | { t: 'stopAt'; time: number }
  | { t: 'cancel' }
  | { t: 'ping'; id: number }
  /** El hilo principal devuelve un buffer ya copiado al pool. */
  | { t: 'buffer'; l: Float32Array; r: Float32Array };

const CHUNK_S = 0.5;
const POOL = 6;

/**
 * Resampleo (spec §4, §5.4): copia la señal a buffers de ~0,5 s que pasa al hilo principal
 * como Transferable, nunca por bloque (punto de falla 32). El hilo principal los devuelve
 * después de copiarlos, así `process()` no reserva memoria.
 */
class CaptureProcessor extends AudioWorkletProcessor {
  private readonly pool: { l: Float32Array; r: Float32Array }[] = [];
  private cur: { l: Float32Array; r: Float32Array } | null = null;
  private fill = 0;
  private from = 0;
  private to = 0;
  private armed = false;
  private dropped = 0;
  private readonly chunk = Math.round(sampleRate * CHUNK_S);

  constructor() {
    super();
    for (let i = 0; i < POOL; i++)
      this.pool.push({ l: new Float32Array(this.chunk), r: new Float32Array(this.chunk) });
    this.port.onmessage = (e: MessageEvent<CaptureMessage>) => {
      const m = e.data;
      if (m.t === 'arm') {
        this.from = Math.round(m.from * sampleRate);
        this.to = Math.round(m.to * sampleRate);
        this.armed = true;
        this.fill = 0;
        this.dropped = 0;
      } else if (m.t === 'stopAt') this.to = Math.min(this.to, Math.round(m.time * sampleRate));
      else if (m.t === 'cancel') this.armed = false;
      else if (m.t === 'ping') this.port.postMessage({ t: 'pong', id: m.id });
      else this.pool.push({ l: m.l, r: m.r });
    };
  }

  private flush(done: boolean): void {
    const c = this.cur;
    if (c) {
      this.port.postMessage({ t: 'chunk', l: c.l, r: c.r, frames: this.fill }, [
        c.l.buffer,
        c.r.buffer,
      ]);
      this.cur = null;
      this.fill = 0;
    }
    if (done) this.port.postMessage({ t: 'done', dropped: this.dropped });
  }

  process(inputs: Float32Array[][]): boolean {
    if (!this.armed) return true;
    const input = inputs[0];
    const inL = input?.[0];
    const frames = inL?.length ?? BLOCK;
    for (let i = 0; i < frames; i++) {
      const f = currentFrame + i;
      if (f < this.from) continue;
      if (f >= this.to) {
        this.armed = false;
        this.flush(true);
        return true;
      }
      if (!this.cur) {
        this.cur = this.pool.pop() ?? null;
        // Sin buffers libres (el hilo principal se atrasó): se cuenta lo perdido.
        if (!this.cur) {
          this.dropped++;
          continue;
        }
      }
      this.cur.l[this.fill] = inL?.[i] ?? 0;
      this.cur.r[this.fill] = (input?.[1] ?? inL)?.[i] ?? 0;
      if (++this.fill === this.chunk) this.flush(false);
    }
    return true;
  }
}

registerProcessor('seq-01-capture', CaptureProcessor);
