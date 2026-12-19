/**
 * FX en vivo, lado principal (spec §6.4): cuantiza la entrada y la salida a 1/16 del
 * transporte, maneja el latch y los throws, y le manda al worklet los tiempos exactos.
 * Nada de esto toca el proyecto: no entra en el undo, el autosave ni el export (punto 30).
 */
import { audibleTime, readClock } from '../clock';
import type { Engine } from '../engine';
import type { LiveMessage } from '../engines/synth/synth.worklet';
import type { Mixer } from '../mixer';
import { TICKS_PER_16TH } from '../scheduler/timing';
import type { Transport } from '../scheduler/transport';
import { FRAG_PEAKS, isCoreFx, type CoreFx, type LiveFxId } from './liveCore';

export type LiveFxState = {
  id: LiveFxId;
  latched: boolean;
  /** Tiempo de contexto en que entra (cuantizado). */
  at: number;
  /** Largo del fragmento o del barrido, en segundos (0 si no tiene). */
  len: number;
};

export type LiveFxDeps = {
  ctx: AudioContext;
  engine: Engine;
  mixer: Mixer;
  transport: Transport;
  bpm: () => number;
  onChange?: (states: LiveFxState[]) => void;
};

/** Nombres que se ven en el display, los pads y el mapa de teclado. */
export const LIVE_FX_LABEL: Record<LiveFxId, string> = {
  tape: 'tape stop',
  crusher: 'crusher',
  delayThrow: 'delay throw',
  reverbThrow: 'reverb throw',
  reverse: 'reverse',
  stutter4: 'stutter 1/4',
  stutter8: 'stutter 1/8',
  stutter16: 'stutter 1/16',
  stutter32: 'stutter 1/32',
  lp: 'filtro LP',
  hp: 'filtro HP',
};

/** Teclas por defecto, en el orden de `LIVE_FX_IDS` (Y U I O P / H J K L ; '). */
export const LIVE_FX_CODES = [
  'KeyY',
  'KeyU',
  'KeyI',
  'KeyO',
  'KeyP',
  'KeyH',
  'KeyJ',
  'KeyK',
  'KeyL',
  'Semicolon',
  'Quote',
] as const;

/** Duración de cada efecto en tiempos (negras): fragmento del stutter, reverse, barrido. */
const BEATS: Partial<Record<LiveFxId, number>> = {
  stutter4: 1,
  stutter8: 0.5,
  stutter16: 0.25,
  stutter32: 0.125,
  reverse: 1,
  lp: 4,
  hp: 4,
};

/** Rampa de entrada y salida de los throws. */
const THROW_RAMP = 0.005;

export class LiveFx {
  private readonly deps: LiveFxDeps;
  private node: AudioWorkletNode | null = null;
  private readonly states = new Map<LiveFxId, LiveFxState>();
  /** Picos del último fragmento del stutter (para el display). */
  peaks: Float32Array = new Float32Array(FRAG_PEAKS);

  constructor(deps: LiveFxDeps) {
    this.deps = deps;
  }

  /** Mete el worklet en el punto `perform` (cuando los worklets están cargados). */
  attach(): boolean {
    if (this.node) return true;
    const { ctx, engine } = this.deps;
    try {
      this.node = new AudioWorkletNode(ctx, 'seq-01-live', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
        channelInterpretation: 'speakers',
      });
    } catch {
      return false;
    }
    this.node.port.onmessage = (e: MessageEvent<{ t: string; peaks: Float32Array }>) => {
      if (e.data.t === 'frag') this.peaks = e.data.peaks;
    };
    engine.perform.input.disconnect(engine.perform.output);
    engine.perform.input.connect(this.node).connect(engine.perform.output);
    return true;
  }

  /** Lo que está prendido (o por entrar), para el display y los pads. */
  get active(): LiveFxState[] {
    return [...this.states.values()];
  }

  /** Disponible si el worklet cargó; los throws andan igual sin él. */
  get ready(): boolean {
    return this.node !== null;
  }

  /** Tecla apretada. Con `latch` (⇧) queda prendido hasta volver a apretarla. */
  press(id: LiveFxId, latch: boolean): void {
    const cur = this.states.get(id);
    if (cur?.latched) {
      this.end(id);
      return;
    }
    if (cur) {
      if (latch) {
        cur.latched = true;
        this.notify();
      }
      return;
    }
    if (isCoreFx(id) && !this.node) return;
    const at = this.quantize();
    const len = ((BEATS[id] ?? 0) * 60) / this.deps.bpm();
    this.states.set(id, { id, latched: latch, at, len });
    if (isCoreFx(id))
      this.post({ t: 'start', fx: id, time: at, len: Math.round(len * this.deps.ctx.sampleRate) });
    else this.throwTo(id, at, 1);
    this.notify();
  }

  /** Tecla suelta: apaga el efecto salvo que esté en latch. */
  release(id: LiveFxId): void {
    const cur = this.states.get(id);
    if (!cur || cur.latched) return;
    this.end(id);
  }

  /** Apaga todo, también lo que está en latch. */
  stopAll(): void {
    for (const id of [...this.states.keys()]) this.end(id);
  }

  dispose(): void {
    this.node?.disconnect();
    this.node = null;
  }

  private end(id: LiveFxId): void {
    const cur = this.states.get(id);
    if (!cur) return;
    // La salida también va a la grilla, y nunca antes de que haya sonado una semicorchea.
    const at = Math.max(this.quantize(), cur.at + this.sixteenth());
    if (isCoreFx(id)) this.post({ t: 'stop', fx: id as CoreFx, time: at });
    else this.throwTo(id, at, 0);
    this.states.delete(id);
    this.notify();
  }

  private sixteenth(): number {
    return 15 / this.deps.bpm();
  }

  /**
   * Próxima semicorchea después de lo que se está escuchando (con el transporte parado,
   * ya). Si ese momento ya pasó en el contexto, entra enseguida.
   */
  private quantize(): number {
    const { ctx, transport } = this.deps;
    const now = ctx.currentTime;
    if (!transport.isPlaying) return now;
    const tick = transport.tempo.tickAt(audibleTime(readClock(ctx)));
    const next = Math.ceil(tick / TICKS_PER_16TH - 1e-6) * TICKS_PER_16TH;
    return Math.max(now, transport.tempo.timeAt(next));
  }

  /** Throws: la suma de grupos al envío B (delay) o A (reverb); al soltar queda la cola. */
  private throwTo(id: LiveFxId, at: number, value: 0 | 1): void {
    const g = this.deps.mixer.throws[id === 'reverbThrow' ? 0 : 1];
    if (!g) return;
    g.gain.cancelScheduledValues(at);
    g.gain.setValueAtTime(1 - value, at);
    g.gain.linearRampToValueAtTime(value, at + THROW_RAMP);
  }

  private post(m: LiveMessage): void {
    this.node?.port.postMessage(m);
  }

  private notify(): void {
    this.deps.onChange?.(this.active);
  }
}
