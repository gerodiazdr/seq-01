/**
 * Lado principal de los sintes: carga del worklet por contexto (en vivo y offline,
 * punto de falla 10) y un nodo por sonido con su protocolo de mensajes.
 */
import workletUrl from './synth.worklet.ts?worker&url';
import type { SynthMessage } from './synth.worklet';

export type SynthKind = 'fm4' | 'subtract';

const loaded = new WeakMap<BaseAudioContext, Promise<boolean>>();

/** Registra el worklet en el contexto. `false` si no se puede (por ejemplo, sin HTTPS). */
export function loadSynthWorklet(ctx: BaseAudioContext): Promise<boolean> {
  let p = loaded.get(ctx);
  if (!p) {
    p = ctx.audioWorklet
      ? ctx.audioWorklet.addModule(workletUrl).then(
          () => true,
          () => false,
        )
      : Promise.resolve(false);
    loaded.set(ctx, p);
  }
  return p;
}

export type SynthLevels = { ops: [number, number, number, number]; voices: number };

let nextId = 1;

export class SynthNode {
  readonly node: AudioWorkletNode;
  readonly levels: SynthLevels = { ops: [0, 0, 0, 0], voices: 0 };
  private lastParams: number[] | null = null;

  constructor(ctx: BaseAudioContext, kind: SynthKind, destination: AudioNode) {
    this.node = new AudioWorkletNode(ctx, `seq-o1-${kind}`, {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });
    this.node.connect(destination);
    this.node.port.onmessage = (
      e: MessageEvent<{ t: string; a: number; b: number; c: number; d: number; voices: number }>,
    ) => {
      if (e.data.t !== 'levels') return;
      this.levels.ops = [e.data.a, e.data.b, e.data.c, e.data.d];
      this.levels.voices = e.data.voices;
    };
  }

  private send(m: SynthMessage): void {
    this.node.port.postMessage(m);
  }

  noteOn(time: number, note: number, vel: number): number {
    const id = nextId++;
    this.send({ t: 'on', time, note, vel, id });
    return id;
  }

  noteOff(time: number, id: number): void {
    this.send({ t: 'off', time, id });
  }

  setParams(values: number[]): void {
    if (this.lastParams && values.every((v, i) => v === this.lastParams![i])) return;
    this.lastParams = values;
    this.send({ t: 'params', values });
  }

  setBpm(bpm: number): void {
    this.send({ t: 'bpm', bpm });
  }

  /** Descarta lo programado después de `time` y suelta todas las notas. */
  stop(time: number): void {
    this.send({ t: 'stop', time });
  }

  allNotesOff(time: number): void {
    this.send({ t: 'alloff', time });
  }

  dispose(): void {
    this.send({ t: 'kill' });
    this.node.port.onmessage = null;
    this.node.disconnect();
  }
}
