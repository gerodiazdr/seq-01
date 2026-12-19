/**
 * Tira fija de cada sonido (spec §6.1): un filtro de un solo knob y drive.
 *
 * El filtro son dos biquads en serie, un lowpass y un highpass, y solo se mueven sus
 * cutoffs: el que está "apagado" queda en 20 kHz o 20 Hz (nunca se cambia el `type` en
 * vivo, que clickea; punto de falla 27). El WaveShaper del drive se crea recién cuando
 * drive > 0 y entra y sale con crossfade (punto de falla 28).
 */
import { driveCurve } from './engines/drums/shapers';
import { smoothSet } from './smoothing';
import type { Strip } from '../state/projectModel';

const LP_OPEN = 20000;
const LP_CLOSED = 80;
const HP_OPEN = 20;
const HP_CLOSED = 10000;
const Q_FLAT = Math.SQRT1_2;
const XFADE = 0.01;

/** Cutoffs y Q de los dos filtros para un valor del knob (−1 lowpass … 0 nada … +1 highpass). */
export function stripFilter(
  filter: number,
  reso: number,
): { lp: number; hp: number; lpQ: number; hpQ: number } {
  const f = Math.max(-1, Math.min(1, filter));
  const q = Q_FLAT + (Math.max(0, Math.min(100, reso)) / 100) * 11;
  if (f < 0) return { lp: LP_OPEN * (LP_CLOSED / LP_OPEN) ** -f, hp: HP_OPEN, lpQ: q, hpQ: Q_FLAT };
  if (f > 0) return { lp: LP_OPEN, hp: HP_OPEN * (HP_CLOSED / HP_OPEN) ** f, lpQ: Q_FLAT, hpQ: q };
  return { lp: LP_OPEN, hp: HP_OPEN, lpQ: Q_FLAT, hpQ: Q_FLAT };
}

export class ToneStrip {
  readonly input: BiquadFilterNode;
  readonly output: GainNode;
  private readonly ctx: BaseAudioContext;
  private readonly lp: BiquadFilterNode;
  private readonly hp: BiquadFilterNode;
  private readonly dry: GainNode;
  private readonly wet: GainNode;
  private shaper: WaveShaperNode | null = null;
  private drive = 0;
  private fresh = true;
  private removeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    this.lp = ctx.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.hp = ctx.createBiquadFilter();
    this.hp.type = 'highpass';
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    this.wet.gain.value = 0;
    this.output = ctx.createGain();
    this.input = this.lp;
    this.lp.connect(this.hp).connect(this.dry).connect(this.output);
    this.wet.connect(this.output);
    this.set({ filter: 0, reso: 0, drive: 0 });
  }

  set(s: Strip): void {
    const f = stripFilter(s.filter, s.reso);
    const nyq = this.ctx.sampleRate * 0.45;
    const ap = (p: AudioParam, v: number) =>
      this.fresh ? (p.value = v) : smoothSet(p, v, this.ctx);
    ap(this.lp.frequency, Math.min(f.lp, nyq));
    ap(this.hp.frequency, Math.min(f.hp, nyq));
    ap(this.lp.Q, f.lpQ);
    ap(this.hp.Q, f.hpQ);
    this.setDrive(Math.max(0, Math.min(100, s.drive)));
    this.fresh = false;
  }

  private setDrive(drive: number): void {
    if (drive === this.drive && !this.fresh) return;
    const t = this.ctx.currentTime;
    if (drive > 0) {
      clearTimeout(this.removeTimer);
      if (!this.shaper) {
        this.shaper = this.ctx.createWaveShaper();
        this.shaper.oversample = '2x';
        this.hp.connect(this.shaper).connect(this.wet);
      }
      this.shaper.curve = driveCurve(drive / 100);
      // Compensa un poco el volumen que agrega la saturación.
      this.crossfade(t, 0, 1 / (1 + (drive / 100) * 0.6));
    } else if (this.shaper) {
      this.crossfade(t, 1, 0);
      const shaper = this.shaper;
      const remove = () => {
        shaper.disconnect();
        if (this.shaper === shaper) this.shaper = null;
      };
      // Offline los timers no siguen al render: el shaper queda conectado, en silencio.
      if (typeof OfflineAudioContext === 'undefined' || !(this.ctx instanceof OfflineAudioContext))
        this.removeTimer = setTimeout(remove, (XFADE * 4 + 0.05) * 1000);
    }
    this.drive = drive;
  }

  private crossfade(t: number, dry: number, wet: number): void {
    for (const [g, v] of [
      [this.dry.gain, dry],
      [this.wet.gain, wet],
    ] as const) {
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.setTargetAtTime(v, t, XFADE / 3);
    }
  }

  dispose(): void {
    clearTimeout(this.removeTimer);
    for (const n of [this.lp, this.hp, this.dry, this.wet, this.output, this.shaper])
      n?.disconnect();
  }
}
