import type { ParamSpec } from '../../params';

type Extra = Partial<Omit<ParamSpec, 'id' | 'min' | 'max' | 'default' | 'unit'>>;

/** Atajo para declarar parámetros de drums (página MAIN, label = id). */
export function param(
  id: string,
  min: number,
  max: number,
  def: number,
  unit: ParamSpec['unit'],
  extra: Extra = {},
): ParamSpec {
  return { id, label: id, min, max, default: def, unit, curve: 'lin', page: 'MAIN', ...extra };
}

export const EXP = { curve: 'exp' } as const;

/** Afinación relativa en semitonos (fuentes metálicas, percusión aguda, FX). */
export const tuneSemis = (range = 12) => param('tune', -range, range, 0, 'st', { step: 0.1 });
