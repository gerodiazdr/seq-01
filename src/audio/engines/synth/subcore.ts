/**
 * Núcleo de SUBTRACT: virtual analógico de 2 osciladores con anti-aliasing polyBLEP
 * (saw, square con PWM, tri, sine), sub una octava abajo, ruido, LP24 con drive,
 * accent (velocity ≥ 110 abre más el filtro) y slide (legato con glide en mono).
 * Usa la misma infraestructura de voces que FM4. `render` no aloca memoria.
 */
import { SUB_INDEX as I, SUBTRACT_PARAMS } from '../subtract/params';
import { Adsr } from './dsp/envelope';
import { Lfo, lfoRate } from './dsp/lfo';
import { Svf } from './dsp/svf';
import { MAX_VOICES, PolySynth, VoiceBase } from './polysynth';

const CONTROL_RATE = 16;
const OUTPUT_GAIN = 0.3;
const ACCENT_VELOCITY = 110;
const dbToGain = (db: number) => 10 ** (db / 20);

/** Corrección polyBLEP para una discontinuidad en fase 0 (t en ciclos, dt = incremento). */
function blep(t: number, dt: number): number {
  if (t < dt) {
    const x = t / dt;
    return x + x - x * x - 1;
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
}

/** Una muestra del oscilador: 0 saw, 1 square (con `pw`), 2 tri, 3 sine. */
export function oscSample(wave: number, phase: number, dt: number, pw: number): number {
  switch (wave) {
    case 0:
      return 2 * phase - 1 - blep(phase, dt);
    case 1: {
      let v = phase < pw ? 1 : -1;
      v += blep(phase, dt);
      const t2 = phase - pw + (phase < pw ? 1 : 0);
      v -= blep(t2, dt);
      return v;
    }
    case 2:
      return 1 - 4 * Math.abs(phase - 0.5);
    default:
      return Math.sin(phase * 2 * Math.PI);
  }
}

class Voice extends VoiceBase {
  phase1 = 0;
  phase2 = 0;
  phaseSub = 0;
  inc1 = 0;
  inc2 = 0;
  readonly filter = new Svf();
  readonly fenv = new Adsr();
  readonly aenv = new Adsr();

  get active(): boolean {
    return this.aenv.active;
  }
}

export class SubtractSynth extends PolySynth<Voice> {
  readonly sampleRate: number;
  protected readonly voices: Voice[] = Array.from({ length: MAX_VOICES }, () => new Voice());
  private readonly p: Float64Array;
  private readonly lfo = new Lfo();
  private bpm = 120;
  private lfoValue = 0;
  private control = 0;
  private noise = 12345;
  private readonly lvl = new Float32Array(4);

  constructor(sampleRate: number) {
    super();
    this.sampleRate = sampleRate;
    this.p = new Float64Array(SUBTRACT_PARAMS.map((s) => s.default));
    this.applyEnvelopes();
  }

  setParams(values: ArrayLike<number>): void {
    for (let i = 0; i < this.p.length && i < values.length; i++) this.p[i] = values[i]!;
    this.applyEnvelopes();
  }

  setBpm(bpm: number): void {
    this.bpm = bpm;
  }

  /** Para el display: [filtro, amp, 0, 0] de la voz más fuerte. */
  levels(): Float32Array {
    this.lvl.fill(0);
    for (const v of this.voices) {
      if (!v.active) continue;
      this.lvl[0] = Math.max(this.lvl[0]!, v.fenv.value);
      this.lvl[1] = Math.max(this.lvl[1]!, v.aenv.value);
    }
    return this.lvl;
  }

  private applyEnvelopes(): void {
    const p = this.p;
    const sr = this.sampleRate;
    for (const v of this.voices) {
      v.fenv.set(
        p[I.fAttack!]! / 1000,
        p[I.fDecay!]! / 1000,
        p[I.fSustain!]! / 100,
        p[I.fRelease!]! / 1000,
        sr,
      );
      v.aenv.set(
        p[I.aAttack!]! / 1000,
        p[I.aDecay!]! / 1000,
        p[I.aSustain!]! / 100,
        p[I.aRelease!]! / 1000,
        sr,
      );
    }
  }

  protected voiceLimit(): number {
    return Math.round(this.p[I.voices!]!);
  }

  protected glideMs(): number {
    return this.p[I.glide!]!;
  }

  /** Acid: en mono, el glide solo se aplica a las notas ligadas (slide). */
  protected glideOnlyLegato(): boolean {
    return true;
  }

  protected onStart(v: Voice, fresh: boolean): void {
    if (fresh) {
      v.phase1 = v.phase2 = v.phaseSub = 0;
      v.filter.reset();
    }
    v.fenv.gate();
    v.aenv.gate();
  }

  protected onRelease(v: Voice): void {
    v.fenv.release();
    v.aenv.release();
  }

  protected onKill(v: Voice): void {
    v.fenv.kill();
    v.aenv.kill();
  }

  render(out: Float32Array, start: number, end: number): void {
    const p = this.p;
    const sr = this.sampleRate;
    const wave1 = Math.round(p[I.wave1!]!);
    const wave2 = Math.round(p[I.wave2!]!);
    const pwBase = p[I.pw!]! / 100;
    const ratio2 = 2 ** ((p[I.semi2!]! + p[I.fine2!]! / 100) / 12);
    const mix = p[I.mix!]! / 100;
    const subLevel = p[I.sub!]! / 100;
    const noiseLevel = p[I.noise!]! / 100;
    const cutoff = p[I.cutoff!]!;
    const reso = (p[I.reso!]! / 100) * 0.97;
    const drive = p[I.drive!]! / 100;
    const driveGain = 1 + drive * 5;
    const driveNorm = 1 / Math.tanh(driveGain);
    const envAmt = p[I.envAmt!]! / 100;
    const accent = p[I.accent!]! / 100;
    const keyTrack = p[I.keyTrack!]! / 100;
    const transpose = p[I.transpose!]!;
    const glideCoef = Math.exp(-1 / Math.max(1, (p[I.glide!]! / 1000) * sr * 0.25));
    const lfoWave = Math.round(p[I.lfoWave!]!);
    const lfoHz = lfoRate(p[I.lfoRate!]!, p[I.lfoSync!]!, this.bpm);
    const lfoDest = Math.round(p[I.lfoDest!]!);
    const lfoAmt = p[I.lfoAmount!]! / 100;
    const volume = dbToGain(p[I.volume!]!) * OUTPUT_GAIN;

    for (let n = start; n < end; n++) {
      const ctl = this.control === 0;
      if (ctl) this.lfoValue = this.lfo.next(lfoWave, lfoHz * CONTROL_RATE, sr);
      this.control = (this.control + 1) % CONTROL_RATE;
      const lfo = this.lfoValue;
      const pw =
        lfoDest === 3 && lfoAmt > 0
          ? Math.min(0.95, Math.max(0.05, pwBase + lfo * lfoAmt * 0.4))
          : pwBase;
      let sum = 0;

      for (let vi = 0; vi < MAX_VOICES; vi++) {
        const v = this.voices[vi]!;
        if (!v.active) continue;
        if (ctl) {
          v.pitch = v.target + (v.pitch - v.target) * glideCoef ** CONTROL_RATE;
          let semis = v.pitch + transpose;
          if (lfoDest === 0 && lfoAmt > 0) semis += lfo * lfoAmt * 2;
          const f = 440 * 2 ** ((semis - 69) / 12);
          v.inc1 = f / sr;
          v.inc2 = (f * ratio2) / sr;
          const acc = v.velocity >= ACCENT_VELOCITY ? 1 + accent * 1.5 : 1;
          let fc = cutoff * 2 ** (envAmt * acc * 6 * v.fenv.value);
          if (keyTrack > 0) fc *= 2 ** (((v.pitch - 60) / 12) * keyTrack);
          if (lfoDest === 1 && lfoAmt > 0) fc *= 2 ** (lfo * lfoAmt * 3);
          v.filter.set(fc, reso, sr);
        }
        v.t++;
        const o1 = oscSample(wave1, v.phase1, v.inc1, pw);
        const o2 = oscSample(wave2, v.phase2, v.inc2, pw);
        let s = o1 * (1 - mix) + o2 * mix;
        if (subLevel > 0) s += (v.phaseSub < 0.5 ? 1 : -1) * subLevel * 0.7;
        if (noiseLevel > 0) {
          this.noise = (this.noise * 1664525 + 1013904223) >>> 0;
          s += ((this.noise / 4294967296) * 2 - 1) * noiseLevel * 0.5;
        }
        v.phase1 += v.inc1;
        if (v.phase1 >= 1) v.phase1 -= 1;
        v.phase2 += v.inc2;
        if (v.phase2 >= 1) v.phase2 -= 1;
        v.phaseSub += v.inc1 * 0.5;
        if (v.phaseSub >= 1) v.phaseSub -= 1;
        if (drive > 0) s = Math.tanh(s * driveGain) * driveNorm;
        v.fenv.next();
        s = v.filter.process(s, 1);
        let amp = v.aenv.next();
        if (v.velocity >= ACCENT_VELOCITY) amp *= 1 + accent * 0.4;
        amp *= 0.35 + 0.65 * (v.velocity / 127);
        if (lfoDest === 2 && lfoAmt > 0) amp *= 1 - lfoAmt * (0.5 - 0.5 * lfo);
        sum += s * amp;
      }
      out[n]! += sum * volume;
    }
  }
}
