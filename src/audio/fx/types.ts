import type { ParamSpec } from '../params';

export type FxParams = Readonly<Record<string, number>>;
export type FxContext = { bpm: number; worklets: boolean };

/** Un efecto armado: entra y sale estéreo; `set` aplica parámetros suavizados. */
export type FxUnit = {
  input: AudioNode;
  output: AudioNode;
  set: (p: FxParams, c: FxContext) => void;
  dispose: () => void;
};

export type FxDef = {
  type: string;
  label: string;
  params: readonly ParamSpec[];
  create: (ctx: BaseAudioContext, p: FxParams, c: FxContext) => FxUnit;
};

type Extra = Partial<Omit<ParamSpec, 'id' | 'min' | 'max' | 'default' | 'unit'>>;

/** Atajo para declarar parámetros de efectos (página FX, label = id). */
export function fxParam(
  id: string,
  min: number,
  max: number,
  def: number,
  unit: ParamSpec['unit'],
  extra: Extra = {},
): ParamSpec {
  return { id, label: id, min, max, default: def, unit, curve: 'lin', page: 'FX', ...extra };
}

/** Mezcla seco/húmedo sin clicks: in → (dry, efecto → wet) → out. */
export function dryWet(ctx: BaseAudioContext) {
  const input = ctx.createGain();
  const output = ctx.createGain();
  const dry = ctx.createGain();
  const wet = ctx.createGain();
  input.connect(dry).connect(output);
  wet.connect(output);
  return {
    input,
    output,
    wet,
    setMix(mix: number, at = ctx.currentTime) {
      const m = Math.min(1, Math.max(0, mix));
      dry.gain.setTargetAtTime(Math.cos((m * Math.PI) / 2), at, 0.01);
      wet.gain.setTargetAtTime(Math.sin((m * Math.PI) / 2), at, 0.01);
    },
    nodes: [input, output, dry, wet] as AudioNode[],
  };
}

export const smooth = (param: AudioParam, value: number, ctx: BaseAudioContext) =>
  param.setTargetAtTime(value, ctx.currentTime, 0.01);
