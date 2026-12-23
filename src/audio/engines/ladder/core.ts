/**
 * Núcleo de LADDER (spec §5.4): una sola voz analógica, mono (prioridad última, grave o
 * aguda) o duo (parafónico: una nota por oscilador, la más grave en el 1; una tercera
 * roba la más vieja). La voz corre a 2× (osciladores, mixer, filtro, VCA y el lazo de
 * feedback) y baja a 1× con un FIR de media banda. `render` no reserva memoria: las notas
 * mantenidas viven en un pool fijo (punto de falla 7).
 */
import { lfoRate } from '../synth/dsp/lfo';
import {
  AdaaTanh,
  BlepOsc,
  DcBlocker,
  Halfband,
  LadderFilter,
  LadderLfo,
  LoopEnvelope,
  SubOsc,
} from './dsp';
import { LADDER_INDEX as I, LADDER_PARAMS } from './params';

/** Ganancia de salida (los presets quedan cerca de −6 dBFS con volume en −6 dB). */
const OUTPUT_GAIN = 0.55;
/** Tope de la realimentación: con el lazo saturado su ganancia nunca llega a 1 (punto 39). */
const FB_MAX = 0.9;
const MAX_HELD = 16;
const dbToGain = (db: number) => 10 ** (db / 20);

type Held = { note: number; vel: number; id: number; order: number };

/** Destinos de MOD (mismo orden que `MOD_DESTS`). */
const D_PITCH = 0;
const D_PITCH2 = 1;
const D_WAVE1 = 2;
const D_WAVE2 = 3;
const D_CUTOFF = 4;
const D_RESO = 5;
const D_DRIVE = 6;
const D_FEEDBACK = 7;
const D_NOISE = 8;
const D_LFO1RATE = 9;
const D_AMP = 10;

export class LadderSynth {
  readonly sampleRate: number;
  private readonly p: Float64Array;
  private readonly osc1 = new BlepOsc();
  private readonly osc2 = new BlepOsc();
  private readonly sub = new SubOsc();
  private readonly filter = new LadderFilter();
  private readonly fenv = new LoopEnvelope();
  private readonly aenv = new LoopEnvelope();
  private readonly lfo1 = new LadderLfo(1013);
  private readonly lfo2 = new LadderLfo(7919);
  private readonly fbDc = new DcBlocker();
  private readonly outDc = new DcBlocker();
  private readonly halfband = new Halfband();
  private readonly driveSat = new AdaaTanh();
  private readonly held: Held[] = Array.from({ length: MAX_HELD }, () => ({
    note: 60,
    vel: 100,
    id: -1,
    order: 0,
  }));
  private heldCount = 0;
  private order = 0;
  private bpm = 120;
  /** Altura actual (con glide) y buscada de cada oscilador, en semitonos. */
  private pitch1 = 60;
  private pitch2 = 60;
  private target1 = 60;
  private target2 = 60;
  private velocity = 100;
  private fbSignal = 0;
  private noiseSeed = 0x2545f491;
  private driftSeed = 0x9e3779b9;
  private drift1 = 0;
  private drift2 = 0;
  private driftTarget1 = 0;
  private driftTarget2 = 0;
  private driftCount = 0;
  private readonly mods = new Float64Array(11);
  private readonly lvl = new Float32Array(4);
  private lastCutoff = 2000;
  /** Modulación del rate del LFO 1 (de la muestra anterior: el LFO puede modularse a sí mismo). */
  private lfoRateMod = 0;

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate;
    this.p = new Float64Array(LADDER_PARAMS.map((s) => s.default));
    this.fbDc.set(10, sampleRate * 2);
    this.outDc.set(5, sampleRate);
    this.applyEnvelopes();
  }

  get activeVoices(): number {
    return this.aenv.active ? 1 : 0;
  }

  /** Notas buscadas de los dos osciladores (el display muestra el duo; los tests, el reparto). */
  get oscNotes(): readonly [number, number] {
    return [this.target1, this.target2];
  }

  setParams(values: ArrayLike<number>): void {
    for (let i = 0; i < this.p.length && i < values.length; i++) this.p[i] = values[i]!;
    this.applyEnvelopes();
  }

  setBpm(bpm: number): void {
    this.bpm = bpm;
  }

  /** Para el display: [F-EG, A-EG, corte (0–1, log), notas mantenidas]. */
  levels(): Float32Array {
    this.lvl[0] = this.fenv.value;
    this.lvl[1] = this.aenv.value;
    this.lvl[2] = Math.log(this.lastCutoff / 20) / Math.log(1000);
    this.lvl[3] = this.heldCount;
    return this.lvl;
  }

  private applyEnvelopes(): void {
    const p = this.p;
    const sr = this.sampleRate;
    this.fenv.set(
      p[I.fDelay!]! / 1000,
      p[I.fAttack!]! / 1000,
      p[I.fDecay!]! / 1000,
      p[I.fSustain!]! / 100,
      p[I.fRelease!]! / 1000,
      p[I.fLoop!]! >= 0.5,
      sr,
    );
    this.aenv.set(
      p[I.aDelay!]! / 1000,
      p[I.aAttack!]! / 1000,
      p[I.aDecay!]! / 1000,
      p[I.aSustain!]! / 100,
      p[I.aRelease!]! / 1000,
      p[I.aLoop!]! >= 0.5,
      sr,
    );
  }

  // ── Notas ──────────────────────────────────────────────────────────────────

  noteOn(note: number, velocity: number, id: number): void {
    const fresh = this.heldCount === 0;
    if (this.heldCount === MAX_HELD) this.removeAt(0);
    const h = this.held[this.heldCount++]!;
    h.note = note;
    h.vel = velocity;
    h.id = id;
    h.order = ++this.order;
    this.velocity = velocity;
    this.assign(fresh);
    if (fresh) {
      this.fenv.gate();
      this.aenv.gate();
      if (this.p[I.lfo1Reset!]! >= 0.5) this.lfo1.reset();
      if (this.p[I.lfo2Reset!]! >= 0.5) this.lfo2.reset();
    }
  }

  noteOff(id: number): void {
    for (let i = 0; i < this.heldCount; i++) {
      if (this.held[i]!.id !== id) continue;
      this.removeAt(i);
      if (this.heldCount === 0) {
        this.fenv.release();
        this.aenv.release();
      } else this.assign(false);
      return;
    }
  }

  allNotesOff(): void {
    this.heldCount = 0;
    this.fenv.release();
    this.aenv.release();
  }

  kill(): void {
    this.heldCount = 0;
    this.fenv.kill();
    this.aenv.kill();
    this.filter.reset();
    this.fbSignal = 0;
  }

  private removeAt(i: number): void {
    const gone = this.held[i]!;
    for (let j = i; j < this.heldCount - 1; j++) this.held[j] = this.held[j + 1]!;
    this.held[this.heldCount - 1] = gone;
    this.heldCount--;
  }

  /** Índice de la nota que manda en mono según la prioridad. */
  private monoPick(): number {
    const pr = Math.round(this.p[I.priority!]!);
    let best = this.heldCount - 1;
    for (let i = 0; i < this.heldCount; i++) {
      const n = this.held[i]!.note;
      const b = this.held[best]!.note;
      if (pr === 1 && n < b) best = i;
      else if (pr === 2 && n > b) best = i;
    }
    return best;
  }

  /**
   * Notas de los osciladores. Mono: los dos en la nota que manda. Duo: las dos más
   * recientes, la más grave en el 1 (D-163); con una sola, los dos en ella. `fresh`: la
   * nota llegó sin otra apretada (en legato, ahí la altura salta).
   */
  private assign(fresh: boolean): void {
    let n1: number;
    let n2: number;
    if (Math.round(this.p[I.voices!]!) === 1 && this.heldCount >= 2) {
      const a = this.held[this.heldCount - 1]!.note;
      const b = this.held[this.heldCount - 2]!.note;
      n1 = Math.min(a, b);
      n2 = Math.max(a, b);
    } else {
      // Mono, o duo con una sola nota: los dos osciladores en ella (el que ya la tenía
      // no se mueve; D-163).
      const i = Math.round(this.p[I.voices!]!) === 1 ? this.heldCount - 1 : this.monoPick();
      n1 = n2 = this.held[i]!.note;
    }
    const glideOn = this.p[I.glide!]! > 1.05;
    const always = Math.round(this.p[I.glideMode!]!) === 1;
    // Sin glide (o una nota nueva sin ligar en modo legato) la altura salta.
    const jump = !glideOn || (fresh && !always);
    this.target1 = n1;
    this.target2 = n2;
    if (jump) {
      this.pitch1 = n1;
      this.pitch2 = n2;
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  private noise(): number {
    this.noiseSeed = (this.noiseSeed * 1664525 + 1013904223) >>> 0;
    return (this.noiseSeed / 4294967296) * 2 - 1;
  }

  private driftRandom(): number {
    this.driftSeed = (this.driftSeed * 1103515245 + 12345) >>> 0;
    return (this.driftSeed / 4294967296) * 2 - 1;
  }

  render(out: Float32Array, start: number, end: number): void {
    const p = this.p;
    const sr = this.sampleRate;
    const fs2 = sr * 2;
    const wave1 = p[I.wave1!]!;
    const wave2 = p[I.wave2!]!;
    const oct1 = Math.round(p[I.oct1!]!);
    const oct2 = Math.round(p[I.oct2!]!);
    const offs2 = p[I.semi2!]! + p[I.fine2!]! / 100;
    const sync = p[I.sync!]! >= 0.5;
    const driftAmt = (p[I.drift!]! / 100) * 0.15; // hasta ±15 cents
    const l1 = p[I.osc1Level!]! / 100;
    const l2 = p[I.osc2Level!]! / 100;
    const ls = p[I.subLevel!]! / 100;
    const subDiv = Math.round(p[I.subOct!]!) + 1;
    const noiseBase = p[I.noise!]!;
    const fbBase = p[I.feedback!]!;
    const tap = Math.round(p[I.slope!]!);
    const cutoff = p[I.cutoff!]!;
    const resoBase = p[I.reso!]!;
    const driveBase = p[I.drive!]!;
    const envAmt = p[I.envAmt!]! / 100;
    const keyTrack = p[I.keyTrack!]! / 100;
    const velAmt = p[I.velAmt!]! / 100;
    const fVel = p[I.fVel!]! / 100;
    const aVel = p[I.aVel!]! / 100;
    const glideMs = p[I.glide!]!;
    const glideCoef = glideMs > 1.05 ? Math.exp(-1 / ((glideMs / 1000) * sr * 0.25)) : 0;
    const volume = dbToGain(p[I.volume!]!) * OUTPUT_GAIN;
    const lw1 = Math.round(p[I.lfo1Wave!]!);
    const lw2 = Math.round(p[I.lfo2Wave!]!);
    const hz1 = lfoRate(p[I.lfo1Rate!]!, p[I.lfo1Sync!]!, this.bpm);
    const hz2 = lfoRate(p[I.lfo2Rate!]!, p[I.lfo2Sync!]!, this.bpm);
    const src1 = Math.round(p[I.mod1Src!]!);
    const dst1 = Math.round(p[I.mod1Dst!]!);
    const amt1 = p[I.mod1Amt!]! / 100;
    const src2 = Math.round(p[I.mod2Src!]!);
    const dst2 = Math.round(p[I.mod2Dst!]!);
    const amt2 = p[I.mod2Amt!]! / 100;
    const vibrato = p[I.vibrato!]! / 100;
    const vel = this.velocity / 127;
    const m = this.mods;

    for (let n = start; n < end; n++) {
      // Deriva lenta: un destino nuevo cada ~0,3 s, alcanzado suave.
      if (--this.driftCount <= 0) {
        this.driftCount = Math.round(sr * 0.3);
        this.driftTarget1 = this.driftRandom();
        this.driftTarget2 = this.driftRandom();
      }
      this.drift1 += (this.driftTarget1 - this.drift1) * 0.0002;
      this.drift2 += (this.driftTarget2 - this.drift2) * 0.0002;

      m.fill(0);
      const fe = this.fenv.next();
      const ae = this.aenv.next();
      // El rate del LFO 1 puede venir modulado (con el valor de la muestra anterior).
      const lv1 = this.lfo1.next(lw1, hz1 * 2 ** (this.lfoRateMod * 3), sr);
      const lv2 = this.lfo2.next(lw2, hz2, sr);
      const heldNote = this.heldCount ? this.held[this.heldCount - 1]!.note : this.target1;
      if (src1) m[dst1]! += this.source(src1, lv1, lv2, fe, ae, vel, heldNote) * amt1;
      if (src2) m[dst2]! += this.source(src2, lv1, lv2, fe, ae, vel, heldNote) * amt2;
      this.lfoRateMod = m[D_LFO1RATE]!;

      this.pitch1 = this.target1 + (this.pitch1 - this.target1) * glideCoef;
      this.pitch2 = this.target2 + (this.pitch2 - this.target2) * glideCoef;
      const pitchMod = m[D_PITCH]! * 24 + lv1 * vibrato;
      const s1 = this.pitch1 + 12 * oct1 + this.drift1 * driftAmt + pitchMod;
      const s2 =
        this.pitch2 + 12 * oct2 + offs2 + this.drift2 * driftAmt + pitchMod + m[D_PITCH2]! * 24;
      const dt1 = Math.min(0.45, (440 * 2 ** ((s1 - 69) / 12)) / fs2);
      const dt2 = Math.min(0.45, (440 * 2 ** ((s2 - 69) / 12)) / fs2);
      const w1 = Math.min(4, Math.max(0, wave1 + m[D_WAVE1]! * 2));
      const w2 = Math.min(4, Math.max(0, wave2 + m[D_WAVE2]! * 2));

      const fEnv = fe * (1 - fVel * (1 - vel));
      let fc =
        cutoff *
        2 **
          (envAmt * fEnv * 6 +
            velAmt * vel * 3 +
            (keyTrack * (this.pitch1 - 60)) / 12 +
            m[D_CUTOFF]! * 6);
      fc = Math.min(fs2 * 0.45, Math.max(10, fc));
      this.lastCutoff = fc;
      const g = Math.tan((Math.PI * fc) / fs2);
      const k = Math.min(1, Math.max(0, (resoBase + m[D_RESO]! * 100) / 100)) * 4.4;
      const drive = Math.min(1, Math.max(0, (driveBase + m[D_DRIVE]! * 100) / 100));
      const driveGain = 1 + drive * 6;
      const driveNorm = 1 / Math.tanh(driveGain) ** 0.6;
      const fbAmt =
        (Math.min(1, Math.max(0, (fbBase + m[D_FEEDBACK]! * 100) / 100)) * FB_MAX) / (1 + 0.25 * k);
      const ln = Math.min(1, Math.max(0, (noiseBase + m[D_NOISE]! * 100) / 100)) * 0.6;
      const amp = ae * (1 - aVel * (1 - vel)) * Math.min(2, Math.max(0, 1 + m[D_AMP]!));

      let a0 = 0;
      for (let s = 0; s < 2; s++) {
        const o1 = this.osc1.step(w1, dt1);
        const wrapTau = this.osc1.wrapped ? this.osc1.wrapAt : -1;
        const o2 = this.osc2.step(w2, dt2, sync ? wrapTau : -1);
        const sb = this.sub.step(wrapTau, subDiv);
        // Un ruido mínimo (−120 dB) arranca la autooscilación, como en un analógico.
        let x = o1 * l1 + o2 * l2 + sb * ls + this.noise() * (ln + 1e-5) + this.fbSignal;
        x = this.driveSat.process(x * driveGain) * driveNorm;
        const y = this.filter.process(x, g, k, tap) * amp;
        this.fbSignal = Math.tanh(this.fbDc.process(y) * fbAmt * 2) * 0.5;
        if (s === 0) a0 = y;
        else out[n]! += this.outDc.process(this.halfband.process(a0, y)) * volume;
      }
    }
  }

  private source(
    src: number,
    lv1: number,
    lv2: number,
    fe: number,
    ae: number,
    vel: number,
    note: number,
  ): number {
    switch (src) {
      case 1:
        return lv1;
      case 2:
        return lv2;
      case 3:
        return fe;
      case 4:
        return ae;
      case 5:
        return vel;
      case 6:
        return (note - 60) / 60;
      default:
        return 0;
    }
  }
}
