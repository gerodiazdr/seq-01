/**
 * Banco de samples decodificados (un AudioBuffer sirve para cualquier contexto: en
 * vivo y en el export). Guarda también el buffer invertido y picos para el display.
 */
import { getSampleRecord } from '../persistence/samples';

export type SampleInfo = { name: string; duration: number; sampleRate: number; channels: number };
export type LoadedSample = {
  buffer: AudioBuffer;
  reversed: AudioBuffer;
  peaks: Float32Array;
  info: SampleInfo;
};

const PEAKS = 600;

export function reverseBuffer(b: AudioBuffer): AudioBuffer {
  const out = new AudioBuffer({
    length: b.length,
    numberOfChannels: b.numberOfChannels,
    sampleRate: b.sampleRate,
  });
  for (let c = 0; c < b.numberOfChannels; c++) {
    const src = b.getChannelData(c);
    const dst = out.getChannelData(c);
    for (let i = 0; i < src.length; i++) dst[i] = src[src.length - 1 - i]!;
  }
  return out;
}

export function peaksOf(b: AudioBuffer, n = PEAKS): Float32Array {
  const d = b.getChannelData(0);
  const out = new Float32Array(n);
  const step = d.length / n;
  for (let i = 0; i < n; i++) {
    let m = 0;
    const end = Math.min(d.length, Math.floor((i + 1) * step));
    for (let j = Math.floor(i * step); j < end; j++) m = Math.max(m, Math.abs(d[j]!));
    out[i] = m;
  }
  return out;
}

export class SampleBank {
  private readonly samples = new Map<string, LoadedSample>();
  private readonly pending = new Map<string, Promise<LoadedSample | null>>();
  private readonly listeners = new Set<() => void>();

  get(id: string): LoadedSample | null {
    return this.samples.get(id) ?? null;
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Decodifica bytes y los registra con `id`. Tira un error claro si el formato no se puede leer. */
  async add(
    ctx: BaseAudioContext,
    id: string,
    name: string,
    bytes: ArrayBuffer,
  ): Promise<LoadedSample> {
    let buffer: AudioBuffer;
    try {
      buffer = await ctx.decodeAudioData(bytes.slice(0));
    } catch {
      throw new Error('Este navegador no decodifica ese formato. Probá con WAV o MP3.');
    }
    const s: LoadedSample = {
      buffer,
      reversed: reverseBuffer(buffer),
      peaks: peaksOf(buffer),
      info: {
        name,
        duration: buffer.duration,
        sampleRate: buffer.sampleRate,
        channels: buffer.numberOfChannels,
      },
    };
    this.samples.set(id, s);
    for (const fn of this.listeners) fn();
    return s;
  }

  /** Como `ensure`, pero espera a que estén decodificados (export). */
  async load(ctx: BaseAudioContext, ids: Iterable<string>): Promise<void> {
    const list = [...ids];
    this.ensure(ctx, list);
    await Promise.all(list.map((id) => this.pending.get(id)));
  }

  /** Carga desde IndexedDB los samples que falten. */
  ensure(ctx: BaseAudioContext, ids: Iterable<string>): void {
    for (const id of ids) {
      if (this.samples.has(id) || this.pending.has(id)) continue;
      const job = getSampleRecord(id)
        .then((rec) => (rec ? this.add(ctx, id, rec.name, rec.data) : null))
        .catch(() => null)
        .finally(() => this.pending.delete(id));
      this.pending.set(id, job);
    }
  }
}
