/**
 * Schema de FM4 (spec §5.2). El orden de la lista es el orden en que los valores
 * viajan al worklet. Páginas: OSC A–D (cada una partida en dos), ALGO, FILTER, LFO.
 */
import type { ParamSpec } from '../../params';
import { LFO_SYNC, LFO_WAVES } from '../synth/dsp/lfo';
import { FILTER_TYPES } from '../synth/dsp/svf';
import { WAVE_OPTIONS } from '../synth/dsp/wavetables';

export const OPS = ['a', 'b', 'c', 'd'] as const;
export type Op = (typeof OPS)[number];

/** Coarse: 0,5 y 1–16 (el índice es el valor guardado). */
export const COARSE_VALUES = [0.5, ...Array.from({ length: 16 }, (_, i) => i + 1)];
export const LFO_DESTS = ['pitch', 'filter', 'amp', 'level D'] as const;

const p = (
  spec: Omit<ParamSpec, 'curve' | 'unit'> & Partial<Pick<ParamSpec, 'curve' | 'unit'>>,
): ParamSpec => ({
  curve: 'lin',
  unit: '',
  ...spec,
});
const ms = (id: string, label: string, min: number, max: number, def: number, page: string) =>
  p({ id, label, min, max, default: def, curve: 'exp', unit: 'ms', page });

function opParams(op: Op): ParamSpec[] {
  const page = `OSC ${op.toUpperCase()}`;
  const carrier = op === 'a';
  return [
    p({
      id: `${op}Wave`,
      label: 'wave',
      min: 0,
      max: WAVE_OPTIONS.length - 1,
      default: 0,
      step: 1,
      options: WAVE_OPTIONS,
      page,
    }),
    p({
      id: `${op}Coarse`,
      label: 'coarse',
      min: 0,
      max: 16,
      default: 1,
      step: 1,
      options: COARSE_VALUES.map(String),
      page,
    }),
    p({
      id: `${op}Fine`,
      label: 'fine',
      min: 0,
      max: 0.999,
      default: 0,
      page,
      format: (v) => v.toFixed(3),
    }),
    p({
      id: `${op}Level`,
      label: 'level',
      min: 0,
      max: 100,
      default: carrier ? 100 : 0,
      unit: '%',
      page,
    }),
    ms(`${op}Attack`, 'attack', 0.5, 5000, 2, page),
    ms(`${op}Decay`, 'decay', 1, 10000, 600, page),
    p({ id: `${op}Sustain`, label: 'sustain', min: 0, max: 100, default: 70, unit: '%', page }),
    ms(`${op}Release`, 'release', 1, 10000, 300, page),
    p({
      id: `${op}Fixed`,
      label: 'fixed',
      min: 0,
      max: 1,
      default: 0,
      step: 1,
      options: ['off', 'on'],
      page,
    }),
    p({
      id: `${op}Freq`,
      label: 'freq',
      min: 1,
      max: 20000,
      default: 440,
      curve: 'exp',
      unit: 'Hz',
      page,
    }),
    p({ id: `${op}VelSens`, label: 'vel sens', min: 0, max: 100, default: 50, unit: '%', page }),
    p({ id: `${op}Feedback`, label: 'feedback', min: 0, max: 100, default: 0, unit: '%', page }),
  ];
}

export const FM4_PARAMS: readonly ParamSpec[] = [
  ...OPS.flatMap(opParams),
  p({ id: 'algorithm', label: 'algo', min: 1, max: 11, default: 1, step: 1, page: 'ALGO' }),
  p({
    id: 'transpose',
    label: 'transpose',
    min: -24,
    max: 24,
    default: 0,
    step: 1,
    unit: 'st',
    page: 'ALGO',
  }),
  ms('glide', 'glide', 1, 2000, 1, 'ALGO'),
  p({
    id: 'voices',
    label: 'voices',
    min: 1,
    max: 8,
    default: 8,
    step: 1,
    page: 'ALGO',
    format: (v) => (v <= 1 ? 'mono' : String(v)),
  }),
  p({
    id: 'pitchEnv',
    label: 'p.env',
    min: -48,
    max: 48,
    default: 0,
    step: 1,
    unit: 'st',
    page: 'ALGO',
    bipolar: true,
  }),
  ms('pitchDecay', 'p.decay', 1, 2000, 80, 'ALGO'),
  p({ id: 'keyTrack', label: 'key trk', min: 0, max: 100, default: 0, unit: '%', page: 'ALGO' }),
  p({ id: 'volume', label: 'volume', min: -40, max: 6, default: 0, unit: 'dB', page: 'ALGO' }),
  p({
    id: 'filterType',
    label: 'type',
    min: 0,
    max: 3,
    default: 0,
    step: 1,
    options: FILTER_TYPES,
    page: 'FILTER',
  }),
  p({
    id: 'cutoff',
    label: 'cutoff',
    min: 20,
    max: 20000,
    default: 20000,
    curve: 'exp',
    unit: 'Hz',
    page: 'FILTER',
  }),
  p({ id: 'reso', label: 'reso', min: 0, max: 100, default: 0, unit: '%', page: 'FILTER' }),
  p({
    id: 'envAmt',
    label: 'env',
    min: -100,
    max: 100,
    default: 0,
    unit: '%',
    page: 'FILTER',
    bipolar: true,
  }),
  ms('fAttack', 'attack', 0.5, 5000, 2, 'FILTER'),
  ms('fDecay', 'decay', 1, 10000, 400, 'FILTER'),
  p({ id: 'fSustain', label: 'sustain', min: 0, max: 100, default: 0, unit: '%', page: 'FILTER' }),
  ms('fRelease', 'release', 1, 10000, 300, 'FILTER'),
  p({
    id: 'lfoWave',
    label: 'wave',
    min: 0,
    max: 3,
    default: 0,
    step: 1,
    options: LFO_WAVES,
    page: 'LFO',
  }),
  p({
    id: 'lfoRate',
    label: 'rate',
    min: 0.05,
    max: 40,
    default: 5,
    curve: 'exp',
    unit: 'Hz',
    page: 'LFO',
  }),
  p({
    id: 'lfoSync',
    label: 'sync',
    min: 0,
    max: LFO_SYNC.length - 1,
    default: 0,
    step: 1,
    options: LFO_SYNC,
    page: 'LFO',
  }),
  p({
    id: 'lfoDest',
    label: 'dest',
    min: 0,
    max: 3,
    default: 0,
    step: 1,
    options: LFO_DESTS,
    page: 'LFO',
  }),
  p({ id: 'lfoAmount', label: 'amount', min: 0, max: 100, default: 0, unit: '%', page: 'LFO' }),
];

export const FM4_INDEX: Readonly<Record<string, number>> = Object.fromEntries(
  FM4_PARAMS.map((s, i) => [s.id, i]),
);

/** Valores en el orden del schema (defaults donde falte). */
export function fm4Values(params: Partial<Record<string, number>>): number[] {
  return FM4_PARAMS.map((s) => {
    const v = params[s.id];
    return v === undefined || !Number.isFinite(v) ? s.default : Math.min(s.max, Math.max(s.min, v));
  });
}

/**
 * Algoritmos (spec §5.2): para cada operador, quiénes lo modulan, y cuáles van a la
 * salida. Índices 0–3 = A–D. Todas las flechas van de una letra mayor a una menor,
 * así que alcanza con calcular D, C, B, A en ese orden.
 */
export const ALGORITHMS: readonly {
  mods: readonly (readonly number[])[];
  carriers: readonly number[];
}[] = [
  { mods: [[1], [2], [3], []], carriers: [0] }, // 1: D→C→B→A
  { mods: [[1], [2, 3], [], []], carriers: [0] }, // 2: (C+D)→B→A
  { mods: [[1, 2], [], [3], []], carriers: [0] }, // 3: D→C→A, B→A
  { mods: [[1, 2], [3], [3], []], carriers: [0] }, // 4: D→C→A, D→B→A
  { mods: [[1], [], [3], []], carriers: [0, 2] }, // 5: B→A, D→C
  { mods: [[3], [3], [3], []], carriers: [0, 1, 2] }, // 6: D→A, D→B, D→C
  { mods: [[], [], [3], []], carriers: [0, 1, 2] }, // 7: D→C; A y B libres
  { mods: [[], [], [], []], carriers: [0, 1, 2, 3] }, // 8: aditivo
  { mods: [[], [2], [3], []], carriers: [0, 1] }, // 9: D→C→B; A libre
  { mods: [[1, 2, 3], [], [], []], carriers: [0] }, // 10: (B+C+D)→A
  { mods: [[2], [2], [3], []], carriers: [0, 1] }, // 11: D→C→A, C→B
];
