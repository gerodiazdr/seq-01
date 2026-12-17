/**
 * Schema de SUBTRACT (spec §5.3). El orden de la lista es el orden en que los valores
 * viajan al worklet. Páginas: OSC, FILTER, AMP, GLOBAL, LFO.
 */
import type { ParamSpec } from '../../params';
import { LFO_SYNC, LFO_WAVES } from '../synth/dsp/lfo';

export const OSC_WAVES = ['saw', 'square', 'tri', 'sine'] as const;
export const SUB_LFO_DESTS = ['pitch', 'filter', 'amp', 'pw'] as const;

const p = (
  spec: Omit<ParamSpec, 'curve' | 'unit'> & Partial<Pick<ParamSpec, 'curve' | 'unit'>>,
): ParamSpec => ({
  curve: 'lin',
  unit: '',
  ...spec,
});
const ms = (id: string, label: string, min: number, max: number, def: number, page: string) =>
  p({ id, label, min, max, default: def, curve: 'exp', unit: 'ms', page });

export const SUBTRACT_PARAMS: readonly ParamSpec[] = [
  p({
    id: 'wave1',
    label: 'osc 1',
    min: 0,
    max: 3,
    default: 0,
    step: 1,
    options: OSC_WAVES,
    page: 'OSC',
  }),
  p({
    id: 'wave2',
    label: 'osc 2',
    min: 0,
    max: 3,
    default: 0,
    step: 1,
    options: OSC_WAVES,
    page: 'OSC',
  }),
  p({ id: 'pw', label: 'pw', min: 5, max: 95, default: 50, unit: '%', page: 'OSC' }),
  p({
    id: 'semi2',
    label: 'semi 2',
    min: -24,
    max: 24,
    default: 0,
    step: 1,
    unit: 'st',
    page: 'OSC',
    bipolar: true,
  }),
  p({
    id: 'fine2',
    label: 'fine 2',
    min: -100,
    max: 100,
    default: 0,
    step: 1,
    unit: 'ct',
    page: 'OSC',
    bipolar: true,
  }),
  p({ id: 'mix', label: 'mix', min: 0, max: 100, default: 0, unit: '%', page: 'OSC' }),
  p({ id: 'sub', label: 'sub', min: 0, max: 100, default: 0, unit: '%', page: 'OSC' }),
  p({ id: 'noise', label: 'noise', min: 0, max: 100, default: 0, unit: '%', page: 'OSC' }),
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
  p({ id: 'reso', label: 'reso', min: 0, max: 100, default: 20, unit: '%', page: 'FILTER' }),
  p({ id: 'drive', label: 'drive', min: 0, max: 100, default: 0, unit: '%', page: 'FILTER' }),
  p({
    id: 'envAmt',
    label: 'env',
    min: -100,
    max: 100,
    default: 40,
    unit: '%',
    page: 'FILTER',
    bipolar: true,
  }),
  ms('fAttack', 'attack', 0.5, 5000, 2, 'FILTER'),
  ms('fDecay', 'decay', 1, 10000, 300, 'FILTER'),
  p({ id: 'fSustain', label: 'sustain', min: 0, max: 100, default: 20, unit: '%', page: 'FILTER' }),
  ms('fRelease', 'release', 1, 10000, 200, 'FILTER'),
  ms('aAttack', 'attack', 0.5, 5000, 2, 'AMP'),
  ms('aDecay', 'decay', 1, 10000, 400, 'AMP'),
  p({ id: 'aSustain', label: 'sustain', min: 0, max: 100, default: 80, unit: '%', page: 'AMP' }),
  ms('aRelease', 'release', 1, 10000, 150, 'AMP'),
  p({
    id: 'voices',
    label: 'voices',
    min: 1,
    max: 8,
    default: 8,
    step: 1,
    page: 'GLOBAL',
    format: (v) => (v <= 1 ? 'mono' : String(v)),
  }),
  ms('glide', 'glide', 1, 2000, 1, 'GLOBAL'),
  p({ id: 'accent', label: 'accent', min: 0, max: 100, default: 50, unit: '%', page: 'GLOBAL' }),
  p({ id: 'keyTrack', label: 'key trk', min: 0, max: 100, default: 0, unit: '%', page: 'GLOBAL' }),
  p({
    id: 'transpose',
    label: 'transpose',
    min: -24,
    max: 24,
    default: 0,
    step: 1,
    unit: 'st',
    page: 'GLOBAL',
  }),
  p({ id: 'volume', label: 'volume', min: -40, max: 6, default: 0, unit: 'dB', page: 'GLOBAL' }),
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
    default: 1,
    step: 1,
    options: SUB_LFO_DESTS,
    page: 'LFO',
  }),
  p({ id: 'lfoAmount', label: 'amount', min: 0, max: 100, default: 0, unit: '%', page: 'LFO' }),
];

export const SUB_INDEX: Readonly<Record<string, number>> = Object.fromEntries(
  SUBTRACT_PARAMS.map((s, i) => [s.id, i]),
);

export function subtractValues(params: Partial<Record<string, number>>): number[] {
  return SUBTRACT_PARAMS.map((s) => {
    const v = params[s.id];
    return v === undefined || !Number.isFinite(v) ? s.default : Math.min(s.max, Math.max(s.min, v));
  });
}
