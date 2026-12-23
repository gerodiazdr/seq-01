/**
 * Schema de LADDER (spec §5.4). El orden de la lista es el orden en que los valores viajan
 * al worklet. Páginas: OSC, MIX, FILTER, F-EG, A-EG, VOZ, LFO, MOD; la MAIN se arma con
 * ids (la propia del sonido o la de fábrica del engine).
 */
import type { ParamSpec } from '../../params';
import { LFO_SYNC } from '../synth/dsp/lfo';

export const LADDER_SHAPES = ['sine', 'tri', 'saw', 'square', 'pulse'] as const;
const SHORT_SHAPES = ['sin', 'tri', 'saw', 'sqr', 'pls'] as const;
export const LADDER_SLOPES = ['6 dB', '12 dB', '18 dB', '24 dB'] as const;
export const LADDER_LFO_WAVES = ['tri', 'square', 'saw', 'ramp', 's&h'] as const;
export const MOD_SOURCES = ['off', 'lfo 1', 'lfo 2', 'f-eg', 'a-eg', 'vel', 'note'] as const;
export const MOD_DESTS = [
  'pitch',
  'pitch 2',
  'wave 1',
  'wave 2',
  'cutoff',
  'reso',
  'drive',
  'feedback',
  'noise',
  'lfo 1 rate',
  'amp',
] as const;

const p = (
  spec: Omit<ParamSpec, 'curve' | 'unit'> & Partial<Pick<ParamSpec, 'curve' | 'unit'>>,
): ParamSpec => ({ curve: 'lin', unit: '', ...spec });

const pct = (id: string, label: string, def: number, page: string) =>
  p({ id, label, min: 0, max: 100, default: def, unit: '%', page });

const choice = (id: string, label: string, options: readonly string[], def: number, page: string) =>
  p({ id, label, min: 0, max: options.length - 1, default: def, step: 1, options, page });

/** Forma continua: el nombre en los puntos enteros y `saw>sqr` entre dos. */
export function formatShape(v: number): string {
  const i = Math.round(v);
  if (Math.abs(v - i) < 0.04) return LADDER_SHAPES[i] ?? 'saw';
  const a = Math.floor(v);
  return `${SHORT_SHAPES[a]}>${SHORT_SHAPES[Math.min(4, a + 1)]}`;
}

const signedInt = (v: number) => {
  const n = Math.round(v);
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
};

/** Tiempo de una etapa con un "off" abajo de todo (el delay y el glide arrancan apagados). */
const msOrOff = (v: number) =>
  v <= 1.05 ? 'off' : v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`;

const eg = (pre: 'f' | 'a', page: string, sustain: number, release: number) => [
  p({
    id: `${pre}Delay`,
    label: `${pre} delay`,
    min: 1,
    max: 4000,
    default: 1,
    curve: 'exp',
    unit: 'ms',
    page,
    format: msOrOff,
  }),
  p({
    id: `${pre}Attack`,
    label: `${pre} attack`,
    min: 1,
    max: 8000,
    default: 2,
    curve: 'exp',
    unit: 'ms',
    page,
  }),
  p({
    id: `${pre}Decay`,
    label: `${pre} decay`,
    min: 1,
    max: 8000,
    default: 400,
    curve: 'exp',
    unit: 'ms',
    page,
  }),
  pct(`${pre}Sustain`, `${pre} sustain`, sustain, page),
  p({
    id: `${pre}Release`,
    label: `${pre} release`,
    min: 1,
    max: 10000,
    default: release,
    curve: 'exp',
    unit: 'ms',
    page,
  }),
  choice(`${pre}Loop`, `${pre} loop`, ['off', 'on'], 0, page),
  pct(`${pre}Vel`, `${pre} vel`, 0, page),
];

const lfo = (n: 1 | 2, rate: number) => [
  choice(`lfo${n}Wave`, `lfo ${n}`, LADDER_LFO_WAVES, 0, 'LFO'),
  p({
    id: `lfo${n}Rate`,
    label: `rate ${n}`,
    min: 0.05,
    max: 40,
    default: rate,
    curve: 'exp',
    unit: 'Hz',
    page: 'LFO',
  }),
  choice(`lfo${n}Sync`, `sync ${n}`, LFO_SYNC, 0, 'LFO'),
  choice(`lfo${n}Reset`, `reset ${n}`, ['free', 'key'], 0, 'LFO'),
];

const mod = (n: 1 | 2) => [
  choice(`mod${n}Src`, `src ${n}`, MOD_SOURCES, 0, 'MOD'),
  choice(`mod${n}Dst`, `dst ${n}`, MOD_DESTS, 4, 'MOD'),
  p({
    id: `mod${n}Amt`,
    label: `amt ${n}`,
    min: -100,
    max: 100,
    default: 0,
    unit: '%',
    page: 'MOD',
    bipolar: true,
  }),
];

export const LADDER_PARAMS: readonly ParamSpec[] = [
  // OSC
  p({ id: 'wave1', label: 'wave 1', min: 0, max: 4, default: 2, page: 'OSC', format: formatShape }),
  p({
    id: 'oct1',
    label: 'oct 1',
    min: -2,
    max: 2,
    default: 0,
    step: 1,
    page: 'OSC',
    bipolar: true,
    format: signedInt,
  }),
  p({ id: 'wave2', label: 'wave 2', min: 0, max: 4, default: 2, page: 'OSC', format: formatShape }),
  p({
    id: 'oct2',
    label: 'oct 2',
    min: -2,
    max: 2,
    default: 0,
    step: 1,
    page: 'OSC',
    bipolar: true,
    format: signedInt,
  }),
  p({
    id: 'semi2',
    label: 'semi 2',
    min: -12,
    max: 12,
    default: 0,
    step: 1,
    unit: 'st',
    page: 'OSC',
    bipolar: true,
  }),
  p({
    id: 'fine2',
    label: 'fine 2',
    min: -50,
    max: 50,
    default: 0,
    step: 1,
    unit: 'ct',
    page: 'OSC',
    bipolar: true,
  }),
  choice('sync', 'sync', ['off', 'on'], 0, 'OSC'),
  pct('drift', 'drift', 10, 'OSC'),
  // MIX
  pct('osc1Level', 'osc 1', 80, 'MIX'),
  pct('osc2Level', 'osc 2', 0, 'MIX'),
  pct('subLevel', 'sub', 0, 'MIX'),
  choice('subOct', 'sub oct', ['−1', '−2'], 0, 'MIX'),
  pct('noise', 'noise', 0, 'MIX'),
  pct('feedback', 'feedback', 0, 'MIX'),
  // FILTER
  choice('slope', 'slope', LADDER_SLOPES, 3, 'FILTER'),
  p({
    id: 'cutoff',
    label: 'cutoff',
    min: 20,
    max: 20000,
    default: 2000,
    curve: 'exp',
    unit: 'Hz',
    page: 'FILTER',
  }),
  pct('reso', 'reso', 10, 'FILTER'),
  pct('drive', 'drive', 0, 'FILTER'),
  p({
    id: 'envAmt',
    label: 'env amt',
    min: -100,
    max: 100,
    default: 0,
    unit: '%',
    page: 'FILTER',
    bipolar: true,
  }),
  pct('keyTrack', 'key track', 50, 'FILTER'),
  pct('velAmt', 'vel amt', 0, 'FILTER'),
  // F-EG y A-EG
  ...eg('f', 'F-EG', 0, 300),
  ...eg('a', 'A-EG', 100, 200),
  // VOZ
  choice('voices', 'voices', ['mono', 'duo'], 0, 'VOZ'),
  p({
    id: 'glide',
    label: 'glide',
    min: 1,
    max: 2000,
    default: 1,
    curve: 'exp',
    unit: 'ms',
    page: 'VOZ',
    format: msOrOff,
  }),
  choice('glideMode', 'glide on', ['legato', 'always'], 0, 'VOZ'),
  choice('priority', 'priority', ['last', 'low', 'high'], 0, 'VOZ'),
  p({ id: 'volume', label: 'volume', min: -30, max: 6, default: -6, unit: 'dB', page: 'VOZ' }),
  // LFO
  ...lfo(1, 5),
  ...lfo(2, 0.5),
  // MOD
  ...mod(1),
  ...mod(2),
  pct('vibrato', 'vibrato', 0, 'MOD'),
];

export const LADDER_INDEX: Readonly<Record<string, number>> = Object.fromEntries(
  LADDER_PARAMS.map((s, i) => [s.id, i]),
);

/** La MAIN de fábrica de LADDER (para un sonido sin MAIN propia, por ejemplo después de Init). */
export const LADDER_MAIN: readonly string[] = [
  'cutoff',
  'reso',
  'envAmt',
  'drive',
  'wave1',
  'osc2Level',
  'feedback',
  'aDecay',
];

export function ladderValues(params: Partial<Record<string, number>>): number[] {
  return LADDER_PARAMS.map((s) => {
    const v = params[s.id];
    return v === undefined || !Number.isFinite(v) ? s.default : Math.min(s.max, Math.max(s.min, v));
  });
}
