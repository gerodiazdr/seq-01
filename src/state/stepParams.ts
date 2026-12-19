/** Parámetros de un paso seleccionado (página PASO de los encoders). */
import { noteName, type ParamSpec } from '../audio/params';
import { nudgeOf, cellCount } from '../sequencer/ops';
import { CONDITION_OPTIONS } from '../sequencer/conditions';
import { CONDITIONS, type NoteEvent, type Pattern } from './projectModel';
import type { StepProp } from './sequencerActions';

const signedPct = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v))}%`;

export type StepParam = ParamSpec & { id: StepProp };

export function stepParams(stepTicks: number): StepParam[] {
  const page = 'PASO';
  return [
    {
      id: 'velocity',
      label: 'velocity',
      min: 1,
      max: 127,
      default: 100,
      curve: 'lin',
      unit: '',
      step: 1,
      page,
    },
    {
      id: 'probability',
      label: 'probability',
      min: 0,
      max: 100,
      default: 100,
      curve: 'lin',
      unit: '%',
      step: 1,
      page,
    },
    {
      id: 'ratchet',
      label: 'ratchet',
      min: 1,
      max: 4,
      default: 1,
      curve: 'lin',
      unit: '',
      step: 1,
      page,
      format: (v) => `×${Math.round(v)}`,
    },
    {
      id: 'nudge',
      label: 'nudge',
      min: -50,
      max: 49,
      default: 0,
      curve: 'lin',
      unit: '%',
      step: 1,
      page,
      bipolar: true,
      format: signedPct,
    },
    {
      id: 'note',
      label: 'note',
      min: 0,
      max: 127,
      default: 60,
      curve: 'lin',
      unit: '',
      step: 1,
      page,
      format: noteName,
    },
    {
      id: 'length',
      label: 'length',
      min: 1,
      max: 64,
      default: 1,
      curve: 'lin',
      unit: '',
      step: 1,
      page,
      format: (v) => lengthLabel(Math.round(v) * stepTicks),
    },
    {
      id: 'cond',
      label: 'cond',
      min: 0,
      max: CONDITIONS.length - 1,
      default: 0,
      curve: 'lin',
      unit: '',
      step: 1,
      page,
      options: CONDITION_OPTIONS,
    },
  ];
}

/** Largo en ticks como fracción de compás (24 → 1/16, 96 → 1/4, 72 → 3/16). */
export function lengthLabel(ticks: number): string {
  const bar = 384;
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const g = gcd(ticks, bar);
  const num = ticks / g;
  const den = bar / g;
  return den === 1 ? `${num} comp.` : `${num}/${den}`;
}

export function readStepProp(
  e: NoteEvent,
  p: StepParam,
  pattern: Pattern,
  stepTicks: number,
): number {
  switch (p.id) {
    case 'nudge':
      return nudgeOf(e, stepTicks, cellCount(pattern, stepTicks));
    case 'length':
      return Math.max(1, Math.round(e.lengthTicks / stepTicks));
    case 'cond':
      return Math.max(0, CONDITIONS.indexOf(e.cond ?? 'always'));
    default:
      return e[p.id];
  }
}
