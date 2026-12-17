/** Schema del SAMPLER (spec §5.4). Páginas: MAIN (región, afinación, modo, filtro) y ENV. */
import type { ParamSpec } from '../../params';

export const SAMPLER_MODES = ['one-shot', 'gate', 'loop'] as const;

const p = (
  spec: Omit<ParamSpec, 'curve' | 'unit'> & Partial<Pick<ParamSpec, 'curve' | 'unit'>>,
): ParamSpec => ({
  curve: 'lin',
  unit: '',
  ...spec,
});

export const SAMPLER_PARAMS: readonly ParamSpec[] = [
  p({ id: 'start', label: 'start', min: 0, max: 100, default: 0, unit: '%', page: 'MAIN' }),
  p({ id: 'end', label: 'end', min: 0, max: 100, default: 100, unit: '%', page: 'MAIN' }),
  p({
    id: 'tune',
    label: 'tune',
    min: -24,
    max: 24,
    default: 0,
    step: 1,
    unit: 'st',
    page: 'MAIN',
    bipolar: true,
  }),
  p({
    id: 'fine',
    label: 'fine',
    min: -100,
    max: 100,
    default: 0,
    step: 1,
    unit: 'ct',
    page: 'MAIN',
    bipolar: true,
  }),
  p({
    id: 'reverse',
    label: 'reverse',
    min: 0,
    max: 1,
    default: 0,
    step: 1,
    options: ['off', 'on'],
    page: 'MAIN',
  }),
  p({
    id: 'mode',
    label: 'mode',
    min: 0,
    max: 2,
    default: 0,
    step: 1,
    options: SAMPLER_MODES,
    page: 'MAIN',
  }),
  p({
    id: 'cutoff',
    label: 'cutoff',
    min: 20,
    max: 20000,
    default: 20000,
    curve: 'exp',
    unit: 'Hz',
    page: 'MAIN',
  }),
  p({ id: 'reso', label: 'reso', min: 0, max: 100, default: 0, unit: '%', page: 'MAIN' }),
  p({
    id: 'attack',
    label: 'attack',
    min: 0.5,
    max: 5000,
    default: 1,
    curve: 'exp',
    unit: 'ms',
    page: 'ENV',
  }),
  p({
    id: 'decay',
    label: 'decay',
    min: 1,
    max: 10000,
    default: 300,
    curve: 'exp',
    unit: 'ms',
    page: 'ENV',
  }),
  p({ id: 'sustain', label: 'sustain', min: 0, max: 100, default: 100, unit: '%', page: 'ENV' }),
  p({
    id: 'release',
    label: 'release',
    min: 1,
    max: 10000,
    default: 80,
    curve: 'exp',
    unit: 'ms',
    page: 'ENV',
  }),
];

export function samplerDefaults(): Record<string, number> {
  return Object.fromEntries(SAMPLER_PARAMS.map((s) => [s.id, s.default]));
}

export function resolveSamplerParams(
  params: Partial<Record<string, number>>,
): Record<string, number> {
  return Object.fromEntries(
    SAMPLER_PARAMS.map((s) => {
      const v = params[s.id];
      return [
        s.id,
        v === undefined || !Number.isFinite(v) ? s.default : Math.min(s.max, Math.max(s.min, v)),
      ];
    }),
  );
}
