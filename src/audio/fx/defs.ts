/** Efectos de inserts y sends (spec §6). Cada uno declara su schema. */
import { crushCurve, driveCurve } from '../engines/drums/shapers';
import { makeReverb } from './reverb';
import { dryWet, fxParam, smooth, type FxDef, type FxParams, type FxUnit } from './types';

const EXP = { curve: 'exp' } as const;

// ── Curvas del drive ─────────────────────────────────────────────────────────

const N = 2048;
const hardCache = new Map<number, Float32Array<ArrayBuffer>>();
const foldCache = new Map<number, Float32Array<ArrayBuffer>>();

function hardCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = Math.round(amount * 100);
  let c = hardCache.get(k);
  if (c) return c;
  c = new Float32Array(N);
  const g = 1 + (k / 100) * 9;
  for (let i = 0; i < N; i++) c[i] = Math.max(-1, Math.min(1, ((i / (N - 1)) * 2 - 1) * g));
  hardCache.set(k, c);
  return c;
}

function foldCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = Math.round(amount * 100);
  let c = foldCache.get(k);
  if (c) return c;
  c = new Float32Array(N);
  const g = 1 + (k / 100) * 4;
  for (let i = 0; i < N; i++) c[i] = Math.sin(((i / (N - 1)) * 2 - 1) * g * (Math.PI / 2));
  foldCache.set(k, c);
  return c;
}

export function driveShape(mode: number, amount: number): Float32Array<ArrayBuffer> {
  return mode === 1 ? hardCurve(amount) : mode === 2 ? foldCurve(amount) : driveCurve(amount);
}

// ── Filter ───────────────────────────────────────────────────────────────────

const FILTER_TYPES = ['lp', 'hp', 'bp', 'notch'] as const;
const BIQUAD: BiquadFilterType[] = ['lowpass', 'highpass', 'bandpass', 'notch'];

export const filterFx: FxDef = {
  type: 'filter',
  label: 'filter',
  params: [
    fxParam('type', 0, 3, 0, '', { step: 1, options: FILTER_TYPES }),
    fxParam('cutoff', 20, 20000, 2400, 'Hz', EXP),
    fxParam('reso', 0, 100, 20, '%'),
    fxParam('drive', 0, 100, 0, '%'),
  ],
  create(ctx, p) {
    const shaper = ctx.createWaveShaper();
    shaper.oversample = '2x';
    const f = ctx.createBiquadFilter();
    shaper.connect(f);
    const unit: FxUnit = {
      input: shaper,
      output: f,
      set(q) {
        f.type = BIQUAD[Math.round(q.type!)] ?? 'lowpass';
        smooth(f.frequency, Math.min(q.cutoff!, ctx.sampleRate * 0.45), ctx);
        smooth(f.Q, 0.5 + (q.reso! / 100) * 17, ctx);
        shaper.curve = q.drive! > 0 ? driveCurve(q.drive! / 100) : null;
      },
      dispose: () => [shaper, f].forEach((n) => n.disconnect()),
    };
    unit.set(p, { bpm: 120, worklets: false });
    return unit;
  },
};

// ── Drive ────────────────────────────────────────────────────────────────────

export const DRIVE_MODES = ['soft', 'hard', 'fold'] as const;

export const driveFx: FxDef = {
  type: 'drive',
  label: 'drive',
  params: [
    fxParam('mode', 0, 2, 0, '', { step: 1, options: DRIVE_MODES }),
    fxParam('amount', 0, 100, 40, '%'),
    fxParam('tone', 500, 20000, 12000, 'Hz', EXP),
    fxParam('mix', 0, 100, 100, '%'),
  ],
  create(ctx, p) {
    const dw = dryWet(ctx);
    const shaper = ctx.createWaveShaper();
    shaper.oversample = '4x';
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    const trim = ctx.createGain();
    dw.input.connect(shaper).connect(tone).connect(trim).connect(dw.wet);
    const unit: FxUnit = {
      input: dw.input,
      output: dw.output,
      set(q) {
        shaper.curve = driveShape(Math.round(q.mode!), q.amount! / 100);
        smooth(tone.frequency, q.tone!, ctx);
        // Compensa un poco el volumen que agrega la saturación.
        smooth(trim.gain, 1 / (1 + (q.amount! / 100) * 0.6), ctx);
        dw.setMix(q.mix! / 100);
      },
      dispose: () => [...dw.nodes, shaper, tone, trim].forEach((n) => n.disconnect()),
    };
    unit.set(p, { bpm: 120, worklets: false });
    return unit;
  },
};

// ── Crusher (worklet; sin worklet, escalera de bits con WaveShaper) ──────────

export const crusherFx: FxDef = {
  type: 'crusher',
  label: 'crusher',
  params: [
    fxParam('bits', 1, 16, 8, '', { step: 1 }),
    fxParam('rate', 500, 48000, 12000, 'Hz', EXP),
    fxParam('mix', 0, 100, 100, '%'),
  ],
  create(ctx, p, c) {
    const dw = dryWet(ctx);
    let node: AudioNode;
    let setP: (q: FxParams) => void;
    if (c.worklets) {
      const w = new AudioWorkletNode(ctx, 'seq-o1-crusher', { outputChannelCount: [2] });
      node = w;
      setP = (q) => {
        smooth(w.parameters.get('bits')!, q.bits!, ctx);
        smooth(w.parameters.get('rate')!, q.rate!, ctx);
      };
    } else {
      const s = ctx.createWaveShaper();
      node = s;
      setP = (q) => void (s.curve = crushCurve(q.bits!));
    }
    dw.input.connect(node).connect(dw.wet);
    const unit: FxUnit = {
      input: dw.input,
      output: dw.output,
      set(q) {
        setP(q);
        dw.setMix(q.mix! / 100);
      },
      dispose: () => [...dw.nodes, node].forEach((n) => n.disconnect()),
    };
    unit.set(p, c);
    return unit;
  },
};

// ── Delay ────────────────────────────────────────────────────────────────────

export const DELAY_TIMES = [
  '1/16',
  '1/16.',
  '1/16T',
  '1/8',
  '1/8.',
  '1/8T',
  '1/4',
  '1/4.',
  '1/4T',
  '1/2',
] as const;
const DELAY_BEATS = [0.25, 0.375, 1 / 6, 0.5, 0.75, 1 / 3, 1, 1.5, 2 / 3, 2];

export function delaySeconds(index: number, bpm: number): number {
  return (DELAY_BEATS[Math.round(index)] ?? 0.5) * (60 / bpm);
}

export const delayFx: FxDef = {
  type: 'delay',
  label: 'delay',
  params: [
    fxParam('time', 0, DELAY_TIMES.length - 1, 4, '', { step: 1, options: DELAY_TIMES }),
    fxParam('feedback', 0, 95, 40, '%'),
    fxParam('tone', 500, 15000, 4000, 'Hz', EXP),
    fxParam('pingpong', 0, 1, 1, '', { step: 1, options: ['off', 'on'] }),
    fxParam('mix', 0, 100, 30, '%'),
  ],
  create(ctx, p, c) {
    const dw = dryWet(ctx);
    const mono = ctx.createGain();
    mono.channelCount = 1;
    mono.channelCountMode = 'explicit';
    const dL = ctx.createDelay(4);
    const dR = ctx.createDelay(4);
    const toneL = ctx.createBiquadFilter();
    const toneR = ctx.createBiquadFilter();
    toneL.type = toneR.type = 'lowpass';
    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    const toSelf = ctx.createGain();
    const toOther = ctx.createGain();
    const merger = ctx.createChannelMerger(2);
    const rToL = ctx.createGain();
    const lToR = ctx.createGain();
    // L: entrada → dL → tone → fb; el feedback vuelve a dL (normal) o pasa a dR (ping-pong).
    // Los ciclos siempre pasan por un DelayNode (punto de falla 6).
    dw.input.connect(mono).connect(dL);
    dL.connect(toneL).connect(fbL);
    fbL.connect(toSelf).connect(dL);
    fbL.connect(toOther).connect(dR);
    dR.connect(toneR).connect(fbR).connect(dL);
    dL.connect(merger, 0, 0);
    dL.connect(lToR).connect(merger, 0, 1);
    dR.connect(merger, 0, 1);
    dR.connect(rToL).connect(merger, 0, 0);
    merger.connect(dw.wet);
    const nodes: AudioNode[] = [
      ...dw.nodes,
      mono,
      dL,
      dR,
      toneL,
      toneR,
      fbL,
      fbR,
      toSelf,
      toOther,
      merger,
      rToL,
      lToR,
    ];
    const unit: FxUnit = {
      input: dw.input,
      output: dw.output,
      set(q, cx) {
        const t = delaySeconds(q.time!, cx.bpm);
        smooth(dL.delayTime, t, ctx);
        smooth(dR.delayTime, t, ctx);
        smooth(toneL.frequency, q.tone!, ctx);
        smooth(toneR.frequency, q.tone!, ctx);
        const fb = q.feedback! / 100;
        const pp = q.pingpong! >= 0.5;
        smooth(fbL.gain, fb, ctx);
        smooth(fbR.gain, pp ? fb : 0, ctx);
        smooth(toSelf.gain, pp ? 0 : 1, ctx);
        smooth(toOther.gain, pp ? 1 : 0, ctx);
        smooth(lToR.gain, pp ? 0 : 1, ctx);
        smooth(rToL.gain, 0, ctx);
        dw.setMix(q.mix! / 100);
      },
      dispose: () => nodes.forEach((n) => n.disconnect()),
    };
    unit.set(p, c);
    return unit;
  },
};

// ── Reverb ───────────────────────────────────────────────────────────────────

export const reverbFx: FxDef = {
  type: 'reverb',
  label: 'reverb',
  params: [
    fxParam('size', 0, 100, 60, '%'),
    fxParam('decay', 200, 8000, 2400, 'ms', EXP),
    fxParam('damp', 0, 100, 40, '%'),
    fxParam('predelay', 0, 200, 18, 'ms'),
    fxParam('mix', 0, 100, 30, '%'),
  ],
  create: (ctx, p) => makeReverb(ctx, p),
};

// ── Chorus ───────────────────────────────────────────────────────────────────

export const chorusFx: FxDef = {
  type: 'chorus',
  label: 'chorus',
  params: [
    fxParam('rate', 0.05, 8, 0.8, 'Hz', EXP),
    fxParam('depth', 0, 100, 40, '%'),
    fxParam('mix', 0, 100, 50, '%'),
  ],
  create(ctx, p) {
    const dw = dryWet(ctx);
    const merger = ctx.createChannelMerger(2);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    const nodes: AudioNode[] = [...dw.nodes, merger, lfo];
    const depths: GainNode[] = [];
    for (let ch = 0; ch < 2; ch++) {
      const d = ctx.createDelay(0.05);
      d.delayTime.value = 0.012;
      const depth = ctx.createGain();
      // La voz derecha va en contrafase.
      const sign = ctx.createGain();
      sign.gain.value = ch === 0 ? 1 : -1;
      lfo.connect(sign).connect(depth).connect(d.delayTime);
      dw.input.connect(d).connect(merger, 0, ch);
      depths.push(depth);
      nodes.push(d, depth, sign);
    }
    merger.connect(dw.wet);
    lfo.start();
    const unit: FxUnit = {
      input: dw.input,
      output: dw.output,
      set(q) {
        smooth(lfo.frequency, q.rate!, ctx);
        for (const d of depths) smooth(d.gain, (q.depth! / 100) * 0.006, ctx);
        dw.setMix(q.mix! / 100);
      },
      dispose: () => {
        lfo.stop();
        nodes.forEach((n) => n.disconnect());
      },
    };
    unit.set(p, { bpm: 120, worklets: false });
    return unit;
  },
};

// ── EQ3 ──────────────────────────────────────────────────────────────────────

export const eq3Fx: FxDef = {
  type: 'eq3',
  label: 'eq3',
  params: [
    fxParam('low', -15, 15, 0, 'dB', { bipolar: true }),
    fxParam('mid', -15, 15, 0, 'dB', { bipolar: true }),
    fxParam('midFreq', 200, 8000, 1200, 'Hz', { ...EXP, label: 'mid freq' }),
    fxParam('high', -15, 15, 0, 'dB', { bipolar: true }),
  ],
  create(ctx, p) {
    const low = ctx.createBiquadFilter();
    const mid = ctx.createBiquadFilter();
    const high = ctx.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 200;
    mid.type = 'peaking';
    mid.Q.value = 0.9;
    high.type = 'highshelf';
    high.frequency.value = 5000;
    low.connect(mid).connect(high);
    const unit: FxUnit = {
      input: low,
      output: high,
      set(q) {
        smooth(low.gain, q.low!, ctx);
        smooth(mid.gain, q.mid!, ctx);
        smooth(mid.frequency, q.midFreq!, ctx);
        smooth(high.gain, q.high!, ctx);
      },
      dispose: () => [low, mid, high].forEach((n) => n.disconnect()),
    };
    unit.set(p, { bpm: 120, worklets: false });
    return unit;
  },
};

// ── Comp ─────────────────────────────────────────────────────────────────────

export const compFx: FxDef = {
  type: 'comp',
  label: 'comp',
  params: [
    fxParam('threshold', -60, 0, -18, 'dB'),
    fxParam('ratio', 1, 20, 4, 'x'),
    fxParam('attack', 0.1, 200, 10, 'ms', EXP),
    fxParam('release', 10, 2000, 200, 'ms', EXP),
    fxParam('makeup', 0, 24, 0, 'dB'),
  ],
  create(ctx, p) {
    const c = ctx.createDynamicsCompressor();
    c.knee.value = 6;
    const makeup = ctx.createGain();
    c.connect(makeup);
    const unit: FxUnit = {
      input: c,
      output: makeup,
      set(q) {
        smooth(c.threshold, q.threshold!, ctx);
        smooth(c.ratio, q.ratio!, ctx);
        smooth(c.attack, q.attack! / 1000, ctx);
        smooth(c.release, q.release! / 1000, ctx);
        smooth(makeup.gain, 10 ** (q.makeup! / 20), ctx);
      },
      dispose: () => [c, makeup].forEach((n) => n.disconnect()),
    };
    unit.set(p, { bpm: 120, worklets: false });
    return unit;
  },
};

export const FX_DEFS = {
  filter: filterFx,
  drive: driveFx,
  crusher: crusherFx,
  delay: delayFx,
  reverb: reverbFx,
  chorus: chorusFx,
  eq3: eq3Fx,
  comp: compFx,
} as const satisfies Record<string, FxDef>;

export type FxType = keyof typeof FX_DEFS;
export const FX_TYPES = Object.keys(FX_DEFS) as FxType[];

export function isFxType(t: string): t is FxType {
  return t in FX_DEFS;
}

export function resolveFxParams(
  def: FxDef,
  params: Partial<Record<string, number>> = {},
): FxParams {
  return Object.fromEntries(
    def.params.map((s) => {
      const v = params[s.id];
      return [
        s.id,
        v === undefined || !Number.isFinite(v) ? s.default : Math.min(s.max, Math.max(s.min, v)),
      ];
    }),
  );
}

export function defaultFxParams(type: FxType): Record<string, number> {
  return { ...resolveFxParams(FX_DEFS[type]) };
}
