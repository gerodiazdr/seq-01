/**
 * FX en vivo (spec §6.4), el DSP sin el AudioWorklet alrededor (así se prueba en Node).
 *
 * Un buffer circular estéreo reservado una sola vez (≥ 12 s, punto de falla 30) guarda
 * todo lo que entra. Los efectos de tiempo (stutter, reverse, tape stop) leen de ahí;
 * crusher y filtros procesan la salida. Cada borde (entrada, salida, vuelta de un
 * fragmento) lleva un crossfade de 4 ms, y al terminar la salida vuelve a ser la entrada
 * tal cual. Cero allocations por muestra (punto de falla 7).
 */

/** Los efectos de la mano derecha, en el orden de las teclas (Y U I O P / H J K L ; '). */
export const LIVE_FX_IDS = [
  'tape',
  'crusher',
  'delayThrow',
  'reverbThrow',
  'reverse',
  'stutter4',
  'stutter8',
  'stutter16',
  'stutter32',
  'lp',
  'hp',
] as const;
export type LiveFxId = (typeof LIVE_FX_IDS)[number];
/** Los que procesa el worklet; los throws van por los envíos del mixer. */
export type CoreFx = Exclude<LiveFxId, 'delayThrow' | 'reverbThrow'>;

export function isCoreFx(id: LiveFxId): id is CoreFx {
  return id !== 'delayThrow' && id !== 'reverbThrow';
}

export const BUFFER_SECONDS = 12;
export const XFADE_S = 0.004;
export const TAPE_STOP_S = 0.6;
export const TAPE_START_S = 0.12;
export const FILTER_RETURN_S = 0.25;
export const CRUSH_BITS = 6;
export const CRUSH_RATE = 8000;
export const LP_OPEN = 18000;
export const LP_CLOSED = 250;
export const HP_OPEN = 20;
export const HP_CLOSED = 2500;
/** Picos del fragmento del stutter que se mandan al display. */
export const FRAG_PEAKS = 64;

const Kind = { Stutter: 0, Reverse: 1, Tape: 2 } as const;
type Kind = (typeof Kind)[keyof typeof Kind];

const kindOf = (fx: CoreFx): Kind | null =>
  fx === 'tape'
    ? Kind.Tape
    : fx === 'reverse'
      ? Kind.Reverse
      : fx.startsWith('stutter')
        ? Kind.Stutter
        : null;

/** Una voz de tiempo: dos alcanzan para pasar de un efecto a otro con crossfade. */
class TimeVoice {
  fx: CoreFx | null = null;
  kind: Kind = Kind.Stutter;
  p0 = 0;
  len = 1;
  xf = 1;
  gain = 0;
  target = 0;
  step = 0;
  read = 0;
  rate = 1;
  /** Frame del release (tape: arranca la vuelta). */
  stopAt = Infinity;
}

/** Filtro de estado variable (TPT) estéreo que barre mientras se mantiene la tecla. */
class SweepFilter {
  readonly hp: boolean;
  on = false;
  gain = 0;
  target = 0;
  start = 0;
  len = 1;
  stopAt = Infinity;
  fc: number;
  retStep = 1;
  k = 1.4;
  a1 = 0;
  a2 = 0;
  a3 = 0;
  ic1L = 0;
  ic2L = 0;
  ic1R = 0;
  ic2R = 0;
  readonly open: number;
  readonly closed: number;

  constructor(hp: boolean, sr: number) {
    this.hp = hp;
    this.open = hp ? HP_OPEN : Math.min(LP_OPEN, sr * 0.45);
    this.closed = hp ? HP_CLOSED : LP_CLOSED;
    this.fc = this.open;
  }
}

export class LiveCore {
  readonly sr: number;
  readonly size: number;
  private readonly bufL: Float32Array;
  private readonly bufR: Float32Array;
  private readonly voices = [new TimeVoice(), new TimeVoice()];
  private readonly lp: SweepFilter;
  private readonly hp: SweepFilter;
  private readonly xfStep: number;
  // Crusher.
  private crushGain = 0;
  private crushTarget = 0;
  private crushCount = 0;
  private heldL = 0;
  private heldR = 0;
  private readonly crushHold: number;
  // Lectura de una voz (sin allocations).
  private sl = 0;
  private sr2 = 0;
  /** Picos del primer paso del stutter; `fragReady` avisa cuando están completos. */
  readonly fragPeaks = new Float32Array(FRAG_PEAKS);
  fragReady = false;
  private fragVoice: TimeVoice | null = null;

  constructor(sampleRate: number) {
    this.sr = sampleRate;
    this.size = Math.ceil(sampleRate * BUFFER_SECONDS);
    this.bufL = new Float32Array(this.size);
    this.bufR = new Float32Array(this.size);
    this.xfStep = 1 / Math.max(1, Math.round(XFADE_S * sampleRate));
    this.crushHold = Math.max(1, Math.round(sampleRate / CRUSH_RATE));
    this.lp = new SweepFilter(false, sampleRate);
    this.hp = new SweepFilter(true, sampleRate);
  }

  /** Hay algo procesando (si no, el worklet copia la entrada y listo). */
  get active(): boolean {
    return (
      this.voices[0]!.gain > 0 ||
      this.voices[0]!.target > 0 ||
      this.voices[1]!.gain > 0 ||
      this.voices[1]!.target > 0 ||
      this.crushGain > 0 ||
      this.crushTarget > 0 ||
      this.lp.on ||
      this.hp.on
    );
  }

  /**
   * Arranca un efecto en el frame absoluto `frame`. `len`: largo del fragmento del
   * stutter, del tiempo que se da vuelta en reverse o del barrido de los filtros (muestras).
   */
  start(fx: CoreFx, frame: number, len: number): void {
    const kind = kindOf(fx);
    if (kind !== null) {
      const [a, b] = this.voices as [TimeVoice, TimeVoice];
      // La voz libre (o la más baja) toma el efecto nuevo; la otra sale con crossfade.
      const v = a.target === 0 && (b.target > 0 || a.gain <= b.gain) ? a : b;
      const other = v === a ? b : a;
      if (other.target > 0) {
        other.target = 0;
        other.step = this.xfStep;
        if (other.kind === Kind.Tape) other.stopAt = Math.min(other.stopAt, frame);
      }
      // Una voz que todavía se está apagando arranca desde donde está (no salta a 0).
      v.fx = fx;
      v.kind = kind;
      v.p0 = frame;
      v.len = Math.max(64, Math.min(Math.round(len), this.size / 2));
      v.xf = Math.max(1, Math.min(Math.round(XFADE_S * this.sr), Math.floor(v.len / 4)));
      v.target = 1;
      v.step = this.xfStep;
      v.read = frame;
      v.rate = 1;
      v.stopAt = Infinity;
      if (kind === Kind.Stutter) {
        this.fragPeaks.fill(0);
        this.fragReady = false;
        this.fragVoice = v;
      }
      return;
    }
    if (fx === 'crusher') {
      this.crushTarget = 1;
      return;
    }
    const f = fx === 'lp' ? this.lp : this.hp;
    f.len = Math.max(1, len);
    if (!f.on) {
      f.ic1L = f.ic2L = f.ic1R = f.ic2R = 0;
      f.gain = 0;
      f.fc = f.open;
      f.start = frame;
    } else {
      // Volviendo: el barrido sigue desde el corte actual, sin saltar al punto abierto.
      const p = Math.log(f.fc / f.open) / Math.log(f.closed / f.open);
      f.start = frame - Math.max(0, Math.min(1, p)) * f.len;
    }
    f.on = true;
    f.target = 1;
    f.stopAt = Infinity;
  }

  /** Suelta un efecto en `frame` (el worklet ya lo llama en el frame justo). */
  stop(fx: CoreFx, frame: number): void {
    const kind = kindOf(fx);
    if (kind !== null) {
      for (const v of this.voices) {
        if (v.fx !== fx || v.target === 0) continue;
        v.target = 0;
        if (kind === Kind.Tape) {
          // Tape: vuelve con una rampa corta mientras la salida vuelve a la entrada.
          v.stopAt = frame;
          v.step = 1 / Math.max(1, Math.round(TAPE_START_S * this.sr));
        } else v.step = this.xfStep;
      }
      return;
    }
    if (fx === 'crusher') {
      this.crushTarget = 0;
      return;
    }
    const f = fx === 'lp' ? this.lp : this.hp;
    if (!f.on || f.stopAt !== Infinity) return;
    f.stopAt = frame;
    // Vuelve al punto abierto en FILTER_RETURN_S, exponencial desde donde quedó.
    f.retStep = (f.open / f.fc) ** (1 / Math.max(1, FILTER_RETURN_S * this.sr));
  }

  /** Corta todo de golpe (sin crossfade): solo para reiniciar. */
  reset(): void {
    for (const v of this.voices) {
      v.fx = null;
      v.gain = v.target = 0;
    }
    this.crushGain = this.crushTarget = 0;
    this.lp.on = this.hp.on = false;
  }

  private idx(frame: number): number {
    const i = frame % this.size;
    return i < 0 ? i + this.size : i;
  }

  private readAt(frame: number): void {
    const i = this.idx(frame);
    this.sl = this.bufL[i]!;
    this.sr2 = this.bufR[i]!;
  }

  /** Lee la voz en `frame` y deja la muestra en `sl`/`sr2`. */
  private readVoice(v: TimeVoice, frame: number): void {
    const n = frame - v.p0;
    if (v.kind === Kind.Tape) {
      if (frame < v.stopAt) v.rate = Math.max(0, 1 - n / (TAPE_STOP_S * this.sr));
      else v.rate = Math.min(1, v.rate + 1 / Math.max(1, TAPE_START_S * this.sr));
      const pos = Math.min(v.read, frame);
      const i0 = Math.floor(pos);
      const a = pos - i0;
      const j0 = this.idx(i0);
      const j1 = this.idx(i0 + 1);
      // Al frenar baja el volumen con la velocidad (sin DC cuando queda quieta).
      const amp = Math.sqrt(v.rate);
      this.sl = (this.bufL[j0]! * (1 - a) + this.bufL[j1]! * a) * amp;
      this.sr2 = (this.bufR[j0]! * (1 - a) + this.bufR[j1]! * a) * amp;
      v.read = pos + v.rate;
      return;
    }
    if (n < 0) {
      this.readAt(frame);
      return;
    }
    const L = v.len;
    const k = n % L;
    if (v.kind === Kind.Stutter) {
      const pos = v.p0 + k;
      if (k >= L - v.xf) {
        // Al final de cada vuelta se funde con lo que venía antes del fragmento, que
        // desemboca en su primera muestra: la vuelta no tiene salto.
        const x = (k - (L - v.xf) + 1) / v.xf;
        const a = this.idx(pos);
        const b = this.idx(pos - L);
        this.sl = this.bufL[a]! * (1 - x) + this.bufL[b]! * x;
        this.sr2 = this.bufR[a]! * (1 - x) + this.bufR[b]! * x;
      } else this.readAt(pos);
      return;
    }
    // Reverse: el último tiempo antes de la entrada, al revés, en loop.
    const pos = v.p0 - 1 - k;
    if (k >= L - v.xf) {
      const x = (k - (L - v.xf) + 1) / v.xf;
      const a = this.idx(pos);
      const b = this.idx(pos + L);
      this.sl = this.bufL[a]! * (1 - x) + this.bufL[b]! * x;
      this.sr2 = this.bufR[a]! * (1 - x) + this.bufR[b]! * x;
    } else this.readAt(pos);
  }

  private coefs(f: SweepFilter, progress: number): void {
    const g = Math.tan((Math.PI * Math.min(f.fc, this.sr * 0.45)) / this.sr);
    // La resonancia sube con el barrido.
    f.k = 1 / (0.75 + 1.4 * progress);
    f.a1 = 1 / (1 + g * (g + f.k));
    f.a2 = g * f.a1;
    f.a3 = g * f.a2;
  }

  /** Avanza el barrido de un filtro una muestra; devuelve si sigue prendido. */
  private sweep(f: SweepFilter, frame: number, every: boolean): boolean {
    if (frame < f.stopAt) {
      const p = Math.min(1, (frame - f.start) / f.len);
      f.fc = f.open * (f.closed / f.open) ** p;
      if (every) this.coefs(f, p);
    } else {
      f.fc = f.hp ? Math.max(f.open, f.fc * f.retStep) : Math.min(f.open, f.fc * f.retStep);
      const done = f.hp ? f.fc <= f.open * 1.001 : f.fc >= f.open * 0.999;
      if (done) f.target = 0;
      if (every) {
        const p = Math.log(f.fc / f.open) / Math.log(f.closed / f.open);
        this.coefs(f, Math.max(0, Math.min(1, p)));
      }
    }
    if (f.gain < f.target) f.gain = Math.min(1, f.gain + this.xfStep);
    else if (f.gain > f.target) f.gain = Math.max(0, f.gain - this.xfStep);
    if (f.gain === 0 && f.target === 0) f.on = false;
    return f.on;
  }

  /**
   * Procesa `[from, to)` de los buffers. `frame0` es el frame absoluto de la muestra `from`
   * (el `currentFrame` del worklet más el offset dentro del bloque).
   */
  process(
    inL: Float32Array,
    inR: Float32Array,
    outL: Float32Array,
    outR: Float32Array,
    from: number,
    to: number,
    frame0: number,
  ): void {
    const [va, vb] = this.voices as [TimeVoice, TimeVoice];
    const lp = this.lp;
    const hp = this.hp;
    const q = 2 ** (CRUSH_BITS - 1);
    let w = this.idx(frame0);
    for (let i = from; i < to; i++) {
      const frame = frame0 + (i - from);
      const xl = inL[i]!;
      const xr = inR[i]!;
      this.bufL[w] = xl;
      this.bufR[w] = xr;
      if (++w === this.size) w = 0;
      let l = xl;
      let r = xr;

      if (va.gain > 0 || va.target > 0 || vb.gain > 0 || vb.target > 0) {
        let wl = 0;
        let wr = 0;
        let sum = 0;
        for (let k = 0; k < 2; k++) {
          const v = k === 0 ? va : vb;
          if (v.gain === 0 && v.target === 0) continue;
          this.readVoice(v, frame);
          if (v === this.fragVoice && !this.fragReady) {
            const n = frame - v.p0;
            if (n >= 0 && n < v.len) {
              const bin = Math.min(FRAG_PEAKS - 1, Math.floor((n * FRAG_PEAKS) / v.len));
              const m = Math.max(Math.abs(this.sl), Math.abs(this.sr2));
              if (m > this.fragPeaks[bin]!) this.fragPeaks[bin] = m;
            } else if (n >= v.len) this.fragReady = true;
          }
          wl += this.sl * v.gain;
          wr += this.sr2 * v.gain;
          sum += v.gain;
          if (v.gain < v.target) v.gain = Math.min(v.target, v.gain + v.step);
          else if (v.gain > v.target) v.gain = Math.max(v.target, v.gain - v.step);
          if (v.gain === 0 && v.target === 0) v.fx = null;
        }
        const dry = Math.max(0, 1 - sum);
        l = l * dry + wl;
        r = r * dry + wr;
      }

      if (this.crushGain > 0 || this.crushTarget > 0) {
        if (--this.crushCount <= 0) {
          this.crushCount = this.crushHold;
          this.heldL = Math.round(l * q) / q;
          this.heldR = Math.round(r * q) / q;
        }
        const g = this.crushGain;
        l = l * (1 - g) + this.heldL * g;
        r = r * (1 - g) + this.heldR * g;
        if (g < this.crushTarget) this.crushGain = Math.min(1, g + this.xfStep);
        else if (g > this.crushTarget) this.crushGain = Math.max(0, g - this.xfStep);
      }

      for (let k = 0; k < 2; k++) {
        const f = k === 0 ? lp : hp;
        if (!f.on) continue;
        const g = f.gain;
        if (!this.sweep(f, frame, (frame & 15) === 0 || g === 0)) continue;
        // Canal izquierdo.
        let v3 = l - f.ic2L;
        let v1 = f.a1 * f.ic1L + f.a2 * v3;
        let v2 = f.ic2L + f.a2 * f.ic1L + f.a3 * v3;
        f.ic1L = 2 * v1 - f.ic1L;
        f.ic2L = 2 * v2 - f.ic2L;
        const yl = f.hp ? l - f.k * v1 - v2 : v2;
        // Canal derecho.
        v3 = r - f.ic2R;
        v1 = f.a1 * f.ic1R + f.a2 * v3;
        v2 = f.ic2R + f.a2 * f.ic1R + f.a3 * v3;
        f.ic1R = 2 * v1 - f.ic1R;
        f.ic2R = 2 * v2 - f.ic2R;
        const yr = f.hp ? r - f.k * v1 - v2 : v2;
        l = l * (1 - g) + yl * g;
        r = r * (1 - g) + yr * g;
      }

      outL[i] = l;
      outR[i] = r;
    }
  }
}

export type LiveEvent = { frame: number; fx: CoreFx; on: boolean; len: number };

/**
 * Cola de eventos con su frame absoluto: cada uno se aplica en su muestra exacta, partiendo
 * el bloque (como las notas de los sintes). Un evento que llega tarde se aplica al principio
 * del bloque: el stutter igual usa su frame para saber dónde empieza el fragmento.
 */
export class LiveQueue {
  private readonly q: LiveEvent[] = [];

  push(e: LiveEvent): void {
    let i = this.q.length;
    while (i > 0 && this.q[i - 1]!.frame > e.frame) i--;
    this.q.splice(i, 0, e);
  }

  clear(): void {
    this.q.length = 0;
  }

  get size(): number {
    return this.q.length;
  }

  render(
    core: LiveCore,
    inL: Float32Array,
    inR: Float32Array,
    outL: Float32Array,
    outR: Float32Array,
    frames: number,
    frame0: number,
  ): void {
    let at = 0;
    while (this.q.length && this.q[0]!.frame < frame0 + frames) {
      const e = this.q.shift()!;
      const off = Math.max(at, e.frame - frame0);
      if (off > at) core.process(inL, inR, outL, outR, at, off, frame0 + at);
      at = off;
      if (e.on) core.start(e.fx, e.frame, e.len);
      else core.stop(e.fx, Math.max(e.frame, frame0 + at));
    }
    if (at < frames) core.process(inL, inR, outL, outR, at, frames, frame0 + at);
  }
}
