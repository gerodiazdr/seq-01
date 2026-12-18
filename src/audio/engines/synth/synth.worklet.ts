/**
 * AudioWorklet de los sintes (punto de falla 8: autocontenido; Vite lo empaqueta
 * con sus imports vía `?worker&url`). Cada nodo es un sonido con hasta 8 voces.
 * Las notas llegan con su tiempo de contexto y se aplican con precisión de muestra.
 */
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
  'seq-o1-fm4',
  makeProcessor((sr) => new Fm4Synth(sr)),
);
registerProcessor(
  'seq-o1-subtract',
  makeProcessor((sr) => new SubtractSynth(sr)),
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

registerProcessor('seq-o1-crusher', CrusherProcessor);
