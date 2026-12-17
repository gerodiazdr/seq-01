/**
 * Núcleo de FM4 (sin Web Audio: se testea en Node y corre dentro del worklet).
 * Modulación de fase como los FM clásicos, 4 operadores, 11 algoritmos, feedback
 * promediado, filtro SVF por voz, LFO, pitch envelope, glide y hasta 8 voces.
 * `render` no aloca memoria (punto de falla 7).
 */
import { ALGORITHMS, COARSE_VALUES, FM4_INDEX as I, FM4_PARAMS } from '../fm4/params';
import { Adsr } from './dsp/envelope';
import { Lfo, lfoRate } from './dsp/lfo';
import { Svf } from './dsp/svf';
import { readTable, SINE, tableFor } from './dsp/wavetables';

export const MAX_VOICES = 8;
const CONTROL_RATE = 16;
/** Un modulador al 100 % corre la fase del modulado hasta un ciclo entero (2π rad). */
const MOD_SCALE = 1;
const FB_SCALE = 0.5;
const OUTPUT_GAIN = 0.32;

const opGain = (pct: number) => (pct <= 0 ? 0 : (pct / 100) ** 2);
const velCurve = (v: number) => (Math.min(127, Math.max(1, v)) / 127) ** 1.5;
const dbToGain = (db: number) => 10 ** (db / 20);

class Operator {
  phase = 0;
  out1 = 0;
  out2 = 0;
  inc = 0;
  gain = 0;
  table = SINE;
  readonly env = new Adsr();
}

class Voice {
  readonly ops = [new Operator(), new Operator(), new Operator(), new Operator()];
  readonly filter = new Svf();
  readonly fenv = new Adsr();
  note = 60;
  id = -1;
  velocity = 100;
  gate = false;
  age = 0;
  pitch = 60;
  target = 60;
  /** Muestras desde el último noteOn (pitch envelope). */
  t = 0;

  get active(): boolean {
    return (
      this.ops[0]!.env.active ||
      this.ops[1]!.env.active ||
      this.ops[2]!.env.active ||
      this.ops[3]!.env.active
    );
  }

  get releasing(): boolean {
    return !this.gate;
  }
}

export class Fm4Synth {
  readonly sampleRate: number;
  private readonly voices: Voice[] = Array.from({ length: MAX_VOICES }, () => new Voice());
  private readonly p: Float64Array;
  private readonly lfo = new Lfo();
  private readonly outs = new Float64Array(4);
  private readonly opLevels = new Float32Array(4);
  private age = 0;
  private lastPitch = 60;
  private bpm = 120;
  private lfoValue = 0;
  private control = 0;
  /** Notas mantenidas en modo mono (última tiene prioridad). */
  private readonly monoStack: { id: number; note: number; velocity: number }[] = [];

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate;
    this.p = new Float64Array(FM4_PARAMS.map((s) => s.default));
    this.applyEnvelopes();
  }

  setParams(values: ArrayLike<number>): void {
    for (let i = 0; i < this.p.length && i < values.length; i++) this.p[i] = values[i]!;
    this.applyEnvelopes();
  }

  setBpm(bpm: number): void {
    this.bpm = bpm;
  }

  get activeVoices(): number {
    let n = 0;
    for (const v of this.voices) if (v.active) n++;
    return n;
  }

  /** Nivel de cada operador (0–1) para el display. */
  levels(): Float32Array {
    this.opLevels.fill(0);
    for (const v of this.voices) {
      if (!v.active) continue;
      for (let o = 0; o < 4; o++) {
        const op = v.ops[o]!;
        this.opLevels[o] = Math.max(this.opLevels[o]!, op.env.value * Math.sqrt(op.gain));
      }
    }
    return this.opLevels;
  }

  private applyEnvelopes(): void {
    const p = this.p;
    const sr = this.sampleRate;
    for (const v of this.voices) {
      for (let o = 0; o < 4; o++) {
        const b = o * 12;
        v.ops[o]!.env.set(
          p[b + 4]! / 1000,
          p[b + 5]! / 1000,
          p[b + 6]! / 100,
          p[b + 7]! / 1000,
          sr,
        );
      }
      v.fenv.set(
        p[I.fAttack!]! / 1000,
        p[I.fDecay!]! / 1000,
        p[I.fSustain!]! / 100,
        p[I.fRelease!]! / 1000,
        sr,
      );
    }
  }

  noteOn(note: number, velocity: number, id: number): void {
    const limit = Math.round(this.p[I.voices!]!);
    if (limit <= 1) return this.monoOn(note, velocity, id);
    let voice: Voice | null = null;
    for (let i = 0; i < limit; i++) if (!this.voices[i]!.active) voice = voice ?? this.voices[i]!;
    if (!voice) voice = this.steal(limit);
    this.start(voice, note, velocity, id, !voice.active);
  }

  noteOff(id: number): void {
    if (Math.round(this.p[I.voices!]!) <= 1) return this.monoOff(id);
    for (const v of this.voices) if (v.id === id && v.gate) this.release(v);
  }

  allNotesOff(): void {
    this.monoStack.length = 0;
    for (const v of this.voices) if (v.gate) this.release(v);
  }

  kill(): void {
    this.monoStack.length = 0;
    for (const v of this.voices) {
      v.gate = false;
      for (const op of v.ops) op.env.kill();
      v.fenv.kill();
    }
  }

  private steal(limit: number): Voice {
    let best: Voice | null = null;
    for (let i = 0; i < limit; i++) {
      const v = this.voices[i]!;
      // Primero la liberada más vieja; si no hay, la más vieja.
      if (
        !best ||
        (v.releasing && !best.releasing) ||
        (v.releasing === best.releasing && v.age < best.age)
      )
        best = v;
    }
    return best!;
  }

  private start(v: Voice, note: number, velocity: number, id: number, fresh: boolean): void {
    v.note = note;
    v.target = note;
    v.pitch = this.p[I.glide!]! > 2 ? this.lastPitch : note;
    v.id = id;
    v.velocity = velocity;
    v.gate = true;
    v.age = ++this.age;
    v.t = 0;
    if (fresh) {
      for (const op of v.ops) {
        op.phase = 0;
        op.out1 = op.out2 = 0;
      }
      v.filter.reset();
    }
    for (const op of v.ops) op.env.gate();
    v.fenv.gate();
    this.lastPitch = note;
  }

  private release(v: Voice): void {
    v.gate = false;
    for (const op of v.ops) op.env.release();
    v.fenv.release();
  }

  private monoOn(note: number, velocity: number, id: number): void {
    const v = this.voices[0]!;
    this.monoStack.push({ id, note, velocity });
    if (v.gate) {
      // Legato: cambia la altura (con glide) sin redisparar las envolventes.
      v.target = note;
      v.id = id;
      if (this.p[I.glide!]! <= 2) v.pitch = note;
      this.lastPitch = note;
      return;
    }
    this.start(v, note, velocity, id, !v.active);
  }

  private monoOff(id: number): void {
    const i = this.monoStack.findIndex((n) => n.id === id);
    if (i < 0) return;
    this.monoStack.splice(i, 1);
    const v = this.voices[0]!;
    if (v.id !== id) return;
    const prev = this.monoStack[this.monoStack.length - 1];
    if (prev) {
      v.target = prev.note;
      v.id = prev.id;
      if (this.p[I.glide!]! <= 2) v.pitch = prev.note;
    } else this.release(v);
  }

  /** Suma la salida en `out[start..end)`. */
  render(out: Float32Array, start: number, end: number): void {
    const p = this.p;
    const sr = this.sampleRate;
    const algo = ALGORITHMS[Math.round(p[I.algorithm!]!) - 1] ?? ALGORITHMS[0]!;
    const carriers = algo.carriers;
    const carrierNorm = 1 / Math.sqrt(carriers.length);
    const transpose = p[I.transpose!]!;
    const glideCoef = Math.exp(-1 / Math.max(1, (p[I.glide!]! / 1000) * sr * 0.25));
    const pitchEnv = p[I.pitchEnv!]!;
    const pitchDecay = Math.max(1, (p[I.pitchDecay!]! / 1000) * sr);
    const filterType = Math.round(p[I.filterType!]!);
    const cutoff = p[I.cutoff!]!;
    const reso = p[I.reso!]! / 100;
    const envAmt = p[I.envAmt!]! / 100;
    const keyTrack = p[I.keyTrack!]! / 100;
    const lfoWave = Math.round(p[I.lfoWave!]!);
    const lfoHz = lfoRate(p[I.lfoRate!]!, p[I.lfoSync!]!, this.bpm);
    const lfoDest = Math.round(p[I.lfoDest!]!);
    const lfoAmt = p[I.lfoAmount!]! / 100;
    const volume = dbToGain(p[I.volume!]!) * OUTPUT_GAIN;
    const filterOn = !(
      filterType <= 1 &&
      cutoff >= 19500 &&
      envAmt === 0 &&
      !(lfoDest === 1 && lfoAmt > 0)
    );
    const outs = this.outs;

    for (let n = start; n < end; n++) {
      const ctl = this.control === 0;
      if (ctl) this.lfoValue = this.lfo.next(lfoWave, lfoHz * CONTROL_RATE, sr);
      this.control = (this.control + 1) % CONTROL_RATE;
      const lfo = this.lfoValue;
      let sum = 0;

      for (let vi = 0; vi < MAX_VOICES; vi++) {
        const v = this.voices[vi]!;
        if (!v.active) continue;
        if (ctl)
          this.controlVoice(
            v,
            transpose,
            pitchEnv,
            pitchDecay,
            glideCoef,
            lfo,
            lfoDest,
            lfoAmt,
            cutoff,
            reso,
            envAmt,
            keyTrack,
            filterOn,
          );
        v.t++;
        for (let o = 3; o >= 0; o--) {
          const op = v.ops[o]!;
          const mods = algo.mods[o]!;
          let m = 0;
          for (let k = 0; k < mods.length; k++) m += outs[mods[k]!]!;
          const fb = p[o * 12 + 11]! / 100;
          const fbm = fb > 0 ? (op.out1 + op.out2) * 0.5 * fb * FB_SCALE : 0;
          const x = readTable(op.table, op.phase + m * MOD_SCALE + fbm);
          const s = x * op.env.next() * op.gain;
          op.out2 = op.out1;
          op.out1 = s;
          outs[o] = s;
          op.phase += op.inc;
          if (op.phase >= 1) op.phase -= 1;
        }
        let s = 0;
        for (let k = 0; k < carriers.length; k++) s += outs[carriers[k]!]!;
        s *= carrierNorm;
        v.fenv.next();
        if (filterOn) s = v.filter.process(s, filterType);
        if (lfoDest === 2 && lfoAmt > 0) s *= 1 - lfoAmt * (0.5 - 0.5 * lfo);
        sum += s;
      }
      out[n]! += sum * volume;
    }
  }

  private controlVoice(
    v: Voice,
    transpose: number,
    pitchEnv: number,
    pitchDecay: number,
    glideCoef: number,
    lfo: number,
    lfoDest: number,
    lfoAmt: number,
    cutoff: number,
    reso: number,
    envAmt: number,
    keyTrack: number,
    filterOn: boolean,
  ): void {
    const p = this.p;
    const sr = this.sampleRate;
    // Glide por bloque de control (equivalente a CONTROL_RATE muestras).
    const g = glideCoef ** CONTROL_RATE;
    v.pitch = v.target + (v.pitch - v.target) * g;
    let semis = v.pitch + transpose;
    if (pitchEnv !== 0) semis += pitchEnv * Math.exp(-v.t / pitchDecay);
    if (lfoDest === 0 && lfoAmt > 0) semis += lfo * lfoAmt * 2;
    const f0 = 440 * 2 ** ((semis - 69) / 12);
    const vel = velCurve(v.velocity);
    for (let o = 0; o < 4; o++) {
      const b = o * 12;
      const op = v.ops[o]!;
      const fixed = p[b + 8]! >= 0.5;
      const ratio = (COARSE_VALUES[Math.round(p[b + 1]!)] ?? 1) * (1 + p[b + 2]!);
      const f = fixed ? p[b + 9]! : f0 * ratio;
      op.inc = f / sr;
      op.table = tableFor(Math.round(p[b]!), f, sr);
      const sens = p[b + 10]! / 100;
      let gain = opGain(p[b + 3]!) * (1 - sens + sens * vel);
      if (o === 3 && lfoDest === 3 && lfoAmt > 0) gain *= Math.max(0, 1 + lfo * lfoAmt);
      op.gain = gain;
    }
    if (filterOn) {
      let fc = cutoff * 2 ** (envAmt * 6 * v.fenv.value);
      if (keyTrack > 0) fc *= 2 ** (((v.pitch - 60) / 12) * keyTrack);
      if (lfoDest === 1 && lfoAmt > 0) fc *= 2 ** (lfo * lfoAmt * 3);
      v.filter.set(fc, reso, sr);
    }
  }
}
