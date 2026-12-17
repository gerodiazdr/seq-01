import { smoothSet } from './smoothing';

export type MasterMeters = {
  left: AnalyserNode;
  right: AnalyserNode;
  /** Suma mono para el osciloscopio del display. */
  scope: AnalyserNode;
};

export type Engine = {
  readonly ctx: BaseAudioContext;
  /** Suma de todo lo que va al master (grupos y sends, desde la Fase 2). */
  readonly input: GainNode;
  /** Entrada del metrónomo: después del nivel e inserts del master, antes del limiter (D-026). */
  readonly clickInput: GainNode;
  /** Analizadores del master; `null` si se creó sin medidores (render offline). */
  readonly meters: MasterMeters | null;
  setMasterLevel: (gain: number) => void;
  dispose: () => void;
};

export type EngineOptions = {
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
 * input → [inserts del master, Fase 6] → level → limiter → output → destino
 * clickInput ────────────────────────────────↗        ↘ medidores
 */
export function createEngine(ctx: BaseAudioContext, opts: EngineOptions = {}): Engine {
  const input = ctx.createGain();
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

  input.connect(level).connect(limiter);
  clickInput.connect(limiter);
  limiter.connect(output).connect(opts.destination ?? ctx.destination);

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
    limiter.connect(splitter);
    splitter.connect(meters.left, 0);
    splitter.connect(meters.right, 1);
    limiter.connect(meters.scope);
  }

  return {
    ctx,
    input,
    clickInput,
    meters,
    setMasterLevel: (gain) => smoothSet(level.gain, gain, ctx),
    dispose() {
      for (const n of [input, level, clickInput, limiter, output, splitter]) n?.disconnect();
      if (meters) for (const a of Object.values(meters)) a.disconnect();
    },
  };
}
