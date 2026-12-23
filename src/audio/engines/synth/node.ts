/**
 * Lado principal de los sintes: carga del worklet por contexto (en vivo y offline,
 * punto de falla 10) y un nodo por sonido con su protocolo de mensajes.
 */
import workletUrl from './synth.worklet.ts?worker&url';
import type { SynthMessage } from './synth.worklet';

export type SynthKind = 'fm4' | 'subtract' | 'ladder';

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
  private readonly pongs = new Map<number, () => void>();
  private pingId = 0;

  constructor(ctx: BaseAudioContext, kind: SynthKind, destination: AudioNode) {
    this.node = new AudioWorkletNode(ctx, `seq-01-${kind}`, {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });
    this.node.connect(destination);
    this.node.port.onmessage = (
      e: MessageEvent<{
        t: string;
        a: number;
        b: number;
        c: number;
        d: number;
        voices: number;
        id: number;
      }>,
    ) => {
      if (e.data.t === 'pong') {
        this.pongs.get(e.data.id)?.();
        this.pongs.delete(e.data.id);
        return;
      }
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

  /**
   * Se resuelve cuando el worklet procesó todos los mensajes enviados hasta ahora
   * (el puerto conserva el orden). Con un tope por si el worklet no responde.
   */
  flush(timeoutMs = 1000): Promise<void> {
    const id = ++this.pingId;
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        this.pongs.delete(id);
        resolve();
      }, timeoutMs);
      this.pongs.set(id, done);
      this.send({ t: 'ping', id });
    });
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
