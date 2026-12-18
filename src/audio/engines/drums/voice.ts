/**
 * Construcción de voces de un disparo con nodos nativos. Cada voz termina en una
 * ganancia `out` que vale 1 salvo cuando la cortan (choke): las envolventes viven
 * en nodos internos, así el corte nunca pelea con otra automatización (punto de
 * falla 5) y no hace falta `cancelAndHoldAtTime`.
 */
import { impulseBuffer, nextNoiseOffset, noiseBuffer } from './buffers';

/** Render offline (export): ahí los eventos del hilo principal no tienen un momento fijo. */
export const isOffline = (ctx: BaseAudioContext): boolean =>
  typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;

/** Fade del choke (spec: 3–5 ms). */
export const CHOKE_FADE = 0.004;
/** Las caídas exponenciales llegan a −60 dB relativos al pico… */
export const ENV_FLOOR = 1e-3;
/** …y de ahí bajan a 0 en línea recta, sin escalón (punto de falla 4). */
export const ENV_TAIL = 0.005;

/** Velocity 1–127 → ganancia (curva de potencia 1,5: 100 ≈ −3 dB, 64 ≈ −9 dB). */
export function velocityGain(velocity: number): number {
  const x = Math.min(127, Math.max(1, velocity)) / 127;
  return x ** 1.5;
}

/**
 * Ataque lineal y caída exponencial hasta −60 dB relativos en `decay` segundos;
 * después baja a 0. Devuelve el momento en que llega a 0.
 */
export function adEnv(
  param: AudioParam,
  t0: number,
  peak: number,
  attack: number,
  decay: number,
): number {
  if (!(peak > 0)) {
    param.setValueAtTime(0, t0);
    return t0;
  }
  const a = Math.max(0.0005, attack);
  const t1 = t0 + a + Math.max(0.005, decay);
  param.setValueAtTime(0, t0);
  param.linearRampToValueAtTime(peak, t0 + a);
  param.exponentialRampToValueAtTime(peak * ENV_FLOOR, t1);
  param.linearRampToValueAtTime(0, t1 + ENV_TAIL);
  return t1 + ENV_TAIL;
}

/** Barrido exponencial de frecuencia: arranca en `from` y tiende a `to` con constante `tau`. */
export function sweep(param: AudioParam, t0: number, from: number, to: number, tau: number): void {
  param.setValueAtTime(from, t0);
  param.setTargetAtTime(to, t0, Math.max(0.001, tau));
}

type Source = { node: AudioScheduledSourceNode; stop: number };

export class VoiceBuilder {
  readonly ctx: BaseAudioContext;
  readonly time: number;
  readonly out: GainNode;
  /** Cuándo termina la voz (se actualiza a medida que se agregan fuentes). */
  end: number;
  onDone: (() => void) | null = null;

  private readonly nodes: AudioNode[] = [];
  private readonly sources: Source[] = [];
  private live = 0;
  private choked = false;

  constructor(ctx: BaseAudioContext, destination: AudioNode, time: number) {
    this.ctx = ctx;
    this.time = time;
    this.end = time;
    this.out = this.track(ctx.createGain());
    this.out.connect(destination);
  }

  get isChoked(): boolean {
    return this.choked;
  }

  gain(value = 1): GainNode {
    const g = this.track(this.ctx.createGain());
    g.gain.value = value;
    return g;
  }

  osc(type: OscillatorType, frequency: number): OscillatorNode {
    const o = this.track(this.ctx.createOscillator());
    o.type = type;
    o.frequency.value = frequency;
    return o;
  }

  filter(type: BiquadFilterType, frequency: number, q = Math.SQRT1_2): BiquadFilterNode {
    const f = this.track(this.ctx.createBiquadFilter());
    f.type = type;
    f.frequency.value = Math.min(frequency, this.ctx.sampleRate * 0.45);
    f.Q.value = q;
    return f;
  }

  shaper(curve: Float32Array<ArrayBuffer>, oversample: OverSampleType = '2x'): WaveShaperNode {
    const s = this.track(this.ctx.createWaveShaper());
    s.curve = curve;
    s.oversample = oversample;
    return s;
  }

  /** Ruido blanco pregenerado (en loop, desde un offset distinto en cada voz). */
  noise(start: number, stop: number): AudioBufferSourceNode {
    const src = this.track(this.ctx.createBufferSource());
    src.buffer = noiseBuffer(this.ctx);
    src.loop = true;
    this.run(src, start, stop, nextNoiseOffset(this.ctx));
    return src;
  }

  /** Impulso corto (transiente de click). */
  impulse(start: number): AudioBufferSourceNode {
    const src = this.track(this.ctx.createBufferSource());
    src.buffer = impulseBuffer(this.ctx);
    this.run(src, start, start + src.buffer.duration);
    return src;
  }

  /** Arranca una fuente en `start` y la para en `stop`; la voz se limpia cuando terminan todas. */
  run(src: AudioScheduledSourceNode, start: number, stop: number, offset = 0): void {
    if (offset && src instanceof AudioBufferSourceNode) src.start(start, offset);
    else src.start(start);
    src.stop(stop);
    this.sources.push({ node: src, stop });
    this.live++;
    this.end = Math.max(this.end, stop);
    src.onended = () => {
      if (--this.live === 0) this.cleanup();
    };
  }

  /** Corta la voz con un fade corto desde `at` (choke, retrigger o stop del transporte). */
  choke(at: number): void {
    if (this.choked || at >= this.end) return;
    this.choked = true;
    let stop: number;
    if (at <= this.time) {
      // Todavía no arrancó (programada a futuro): no suena nada.
      this.out.gain.setValueAtTime(0, at);
      stop = this.time;
    } else {
      this.out.gain.setValueAtTime(1, at);
      this.out.gain.linearRampToValueAtTime(0, at + CHOKE_FADE);
      stop = at + CHOKE_FADE + 0.001;
    }
    for (const s of this.sources) {
      if (stop < s.stop) {
        s.node.stop(stop);
        s.stop = stop;
      }
    }
    this.end = Math.min(this.end, stop);
  }

  private track<T extends AudioNode>(node: T): T {
    this.nodes.push(node);
    return node;
  }

  private cleanup(): void {
    // `onended` llega al hilo principal cuando quiere: en un render offline cortaría la
    // cola de los filtros en un punto distinto cada vez. Ahí la voz queda conectada
    // (sin fuentes no suena) y el grafo se descarta con el contexto.
    if (!isOffline(this.ctx)) for (const n of this.nodes) n.disconnect();
    this.nodes.length = 0;
    this.onDone?.();
  }
}
