/**
 * Voz del sampler con nodos nativos: BufferSource → lowpass → ADSR. La envolvente se
 * calcula analíticamente para soltarla en cualquier momento sin `cancelAndHoldAtTime`
 * (punto de falla 5: Firefox no lo tiene).
 */
import { isOffline, velocityGain } from '../drums/voice';
import type { VoiceLike } from '../../voices';

export type SamplerParams = Readonly<Record<string, number>>;

const FADE = 0.005;
const TAU_DIV = 4.6; // exp(-4.6) ≈ 1 %: la caída llega al sustain en ~`decay`

/** Región en segundos del buffer (normal o invertido). */
export function region(duration: number, p: SamplerParams): { offset: number; length: number } {
  let a = (p.start! / 100) * duration;
  let b = (p.end! / 100) * duration;
  if (b - a < 0.005) b = Math.min(duration, a + 0.005);
  if (p.reverse! >= 0.5) [a, b] = [duration - b, duration - a];
  return { offset: a, length: Math.max(0.001, b - a) };
}

export function playbackRate(note: number, root: number, p: SamplerParams): number {
  return 2 ** ((note - root + p.tune! + p.fine! / 100) / 12);
}

/** Valor de la envolvente (ataque lineal, caída exponencial al sustain) a `t` s del inicio. */
export function envAt(t: number, peak: number, p: SamplerParams): number {
  const a = Math.max(0.0005, p.attack! / 1000);
  if (t <= 0) return 0;
  if (t < a) return (t / a) * peak;
  const s = (p.sustain! / 100) * peak;
  const tau = Math.max(0.001, p.decay! / 1000) / TAU_DIV;
  return s + (peak - s) * Math.exp(-(t - a) / tau);
}

export class SamplerVoice implements VoiceLike {
  readonly time: number;
  end: number;
  onDone: (() => void) | null = null;
  private readonly src: AudioBufferSourceNode;
  private readonly env: GainNode;
  private readonly nodes: AudioNode[];
  private readonly p: SamplerParams;
  private readonly peak: number;
  private released = false;

  constructor(
    ctx: BaseAudioContext,
    destination: AudioNode,
    buffer: AudioBuffer,
    p: SamplerParams,
    time: number,
    note: number,
    root: number,
    velocity: number,
  ) {
    this.time = time;
    this.p = p;
    this.peak = velocityGain(velocity);
    const rate = playbackRate(note, root, p);
    const { offset, length } = region(buffer.duration, p);
    const mode = Math.round(p.mode!);

    this.src = ctx.createBufferSource();
    this.src.buffer = buffer;
    this.src.playbackRate.value = rate;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(p.cutoff!, ctx.sampleRate * 0.45);
    filter.Q.value = 0.7 + (p.reso! / 100) * 14;
    this.env = ctx.createGain();
    this.nodes = [this.src, filter, this.env];
    this.src.connect(filter).connect(this.env).connect(destination);

    // Ataque y caída al sustain.
    const g = this.env.gain;
    const a = Math.max(0.0005, p.attack! / 1000);
    g.setValueAtTime(0, time);
    g.linearRampToValueAtTime(this.peak, time + a);
    g.setTargetAtTime(
      (p.sustain! / 100) * this.peak,
      time + a,
      Math.max(0.001, p.decay! / 1000) / TAU_DIV,
    );

    if (mode === 2) {
      this.src.loop = true;
      this.src.loopStart = offset;
      this.src.loopEnd = offset + length;
      this.src.start(time, offset);
      this.end = Infinity;
    } else {
      const dur = length / rate;
      this.src.start(time, offset, length);
      this.end = time + dur;
      // Fundido corto al final de la región (el corte puede caer en medio de la onda).
      g.setValueAtTime(
        envAt(Math.max(0, dur - FADE), this.peak, p),
        time + Math.max(0, dur - FADE),
      );
      g.linearRampToValueAtTime(0, time + dur);
      this.src.stop(time + dur + 0.001);
    }
    this.src.onended = () => {
      // Offline no se desconecta: el momento del evento no es determinístico (ver drums/voice.ts).
      if (!isOffline(this.src.context)) for (const n of this.nodes) n.disconnect();
      this.onDone?.();
    };
  }

  get mode(): number {
    return Math.round(this.p.mode!);
  }

  /** noteOff: en gate y loop suelta con el release; el one-shot sigue hasta el final. */
  release(at: number): void {
    if (this.released || this.mode === 0 || at >= this.end) return;
    this.released = true;
    const r = Math.max(0.001, this.p.release! / 1000);
    const g = this.env.gain;
    g.cancelScheduledValues(at);
    g.setValueAtTime(envAt(at - this.time, this.peak, this.p), at);
    g.setTargetAtTime(0, at, r / TAU_DIV);
    const stop = at + r + 0.01;
    this.src.stop(stop);
    this.end = stop;
  }

  /** Corte rápido (choke, retrigger, stop del transporte). */
  choke(at: number): void {
    if (at >= this.end) return;
    const g = this.env.gain;
    if (at <= this.time) {
      g.cancelScheduledValues(0);
      g.setValueAtTime(0, 0);
      this.src.stop(this.time);
      this.end = this.time;
      return;
    }
    g.cancelScheduledValues(at);
    g.setValueAtTime(envAt(at - this.time, this.peak, this.p), at);
    g.linearRampToValueAtTime(0, at + 0.004);
    this.src.stop(at + 0.005);
    this.end = at + 0.005;
    this.released = true;
  }
}
