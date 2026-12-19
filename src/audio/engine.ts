import { InsertChain } from './fx/slot';
import type { FxContext } from './fx/types';
import { smoothSet } from './smoothing';
import type { FxSlot } from '../state/projectModel';

export type MasterMeters = {
  left: AnalyserNode;
  right: AnalyserNode;
  /** Suma mono para el osciloscopio del display. */
  scope: AnalyserNode;
};

export type Engine = {
  readonly ctx: BaseAudioContext;
  /** Suma de grupos: acá entran los buses de grupo (de acá salen los throws, Fase 7). */
  readonly input: GainNode;
  /** Retornos de los sends A/B: entran después de la suma de grupos, así nunca arman un ciclo. */
  readonly returns: GainNode;
  /**
   * Punto de los FX en vivo (spec §6.4): suma de grupos + retornos → perform → inserts del
   * master. Sin el worklet (offline, o sin AudioWorklet) `input` va directo a `output`.
   */
  readonly perform: { readonly input: GainNode; readonly output: GainNode };
  /** Entrada del metrónomo: después del limiter, fuera de la mezcla (D-026, D-153). */
  readonly clickInput: GainNode;
  /** Salida del master sin el metrónomo (después del limiter): la graba el resampleo. */
  readonly master: AudioNode;
  /** Analizadores del master; `null` si se creó sin medidores (render offline). */
  readonly meters: MasterMeters | null;
  setMasterLevel: (gain: number) => void;
  /** Inserts del master (antes del limiter). */
  setMasterInserts: (slots: readonly FxSlot[], c: FxContext) => void;
  /** Techo del limiter en dBFS. */
  setCeiling: (db: number) => void;
  dispose: () => void;
};

export type EngineOptions = {
  /** Sin limiter (los stems del export): el nivel del master va directo a la salida. */
  limiter?: boolean;
  /** Destino final; por defecto `ctx.destination`. */
  destination?: AudioNode;
  meters?: boolean;
};

/** Techo del limiter del master, en dBFS. */
export const LIMITER_CEILING_DB = -1;

/**
 * Crea el motor sobre cualquier contexto (en vivo u offline): nada depende de un
 * contexto global, así el mismo grafo sirve para exportar WAV (punto de falla 10).
 *
 * input (suma de grupos) ─┐
 * returns (sends A/B) ─────┴→ perform (FX en vivo) → inserts del master → level → limiter ─→ output
 *                                                        medidores y resampleo (master) ↙      ↗
 * clickInput ───────────────────────────────────────────────────────────────────────────────┘
 */
export function createEngine(ctx: BaseAudioContext, opts: EngineOptions = {}): Engine {
  const input = ctx.createGain();
  const returns = ctx.createGain();
  const performIn = ctx.createGain();
  const performOut = ctx.createGain();
  const level = ctx.createGain();
  const clickInput = ctx.createGain();
  const output = ctx.createGain();

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = LIMITER_CEILING_DB;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.1;
  // Siempre estéreo: una fuente mono se reparte a L y R (si no, el medidor R queda mudo).
  limiter.channelCount = 2;
  limiter.channelCountMode = 'explicit';
  limiter.channelInterpretation = 'speakers';

  const inserts = new InsertChain(ctx);
  input.connect(performIn);
  returns.connect(performIn);
  performIn.connect(performOut);
  performOut.connect(inserts.input);
  const useLimiter = opts.limiter ?? true;
  inserts.output.connect(level);
  if (useLimiter) level.connect(limiter);
  else level.connect(output);
  // El metrónomo entra después del limiter: no lo graban los medidores ni el resampleo (D-153).
  clickInput.connect(output);
  if (useLimiter) limiter.connect(output);
  output.connect(opts.destination ?? ctx.destination);
  const master: AudioNode = useLimiter ? limiter : level;

  let meters: MasterMeters | null = null;
  let splitter: ChannelSplitterNode | null = null;
  if (opts.meters ?? true) {
    splitter = ctx.createChannelSplitter(2);
    const analyser = () => {
      const a = ctx.createAnalyser();
      a.fftSize = 2048;
      a.smoothingTimeConstant = 0;
      return a;
    };
    meters = { left: analyser(), right: analyser(), scope: analyser() };
    master.connect(splitter);
    splitter.connect(meters.left, 0);
    splitter.connect(meters.right, 1);
    master.connect(meters.scope);
  }

  return {
    ctx,
    input,
    returns,
    perform: { input: performIn, output: performOut },
    clickInput,
    master,
    meters,
    setMasterLevel: (gain) => smoothSet(level.gain, gain, ctx),
    setMasterInserts: (slots, c) => inserts.apply(slots, c),
    setCeiling: (db) => smoothSet(limiter.threshold, db, ctx),
    dispose() {
      inserts.dispose();
      for (const n of [
        input,
        returns,
        performIn,
        performOut,
        level,
        clickInput,
        limiter,
        output,
        splitter,
      ])
        n?.disconnect();
      if (meters) for (const a of Object.values(meters)) a.disconnect();
    },
  };
}
