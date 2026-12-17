/**
 * Slot de insert: el efecto entra y sale con crossfade (bypass y cambio de tipo sin
 * clicks). Una cadena son 3 slots en serie.
 */
import type { FxSlot } from '../../state/projectModel';
import { FX_DEFS, isFxType, resolveFxParams, type FxType } from './defs';
import type { FxContext, FxUnit } from './types';

const FADE = 0.01;

export class FxSlotNode {
  readonly input: GainNode;
  readonly output: GainNode;
  private readonly ctx: BaseAudioContext;
  private readonly dry: GainNode;
  private unit: { type: FxType; fx: FxUnit; wet: GainNode } | null = null;
  private bypassed = false;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.dry = ctx.createGain();
    this.input.connect(this.dry).connect(this.output);
  }

  get type(): FxType | 'empty' {
    return this.unit?.type ?? 'empty';
  }

  apply(slot: FxSlot | undefined, c: FxContext): void {
    const type = slot && isFxType(slot.type) ? slot.type : null;
    const now = this.ctx.currentTime;
    if ((this.unit?.type ?? null) !== type) {
      const old = this.unit;
      this.unit = null;
      if (old) {
        old.wet.gain.setTargetAtTime(0, now, FADE / 3);
        const done = () => {
          old.fx.dispose();
          old.wet.disconnect();
        };
        if (this.ctx instanceof AudioContext) setTimeout(done, 80);
        else done();
      }
      if (type) {
        const def = FX_DEFS[type];
        const fx = def.create(this.ctx, resolveFxParams(def, slot!.params), c);
        const wet = this.ctx.createGain();
        wet.gain.value = 0;
        this.input.connect(fx.input);
        fx.output.connect(wet).connect(this.output);
        this.unit = { type, fx, wet };
      }
    }
    if (this.unit && slot)
      this.unit.fx.set(resolveFxParams(FX_DEFS[this.unit.type], slot.params), c);
    this.bypassed = !!slot?.bypass;
    const on = !!this.unit && !this.bypassed;
    this.dry.gain.setTargetAtTime(on ? 0 : 1, now, FADE / 3);
    this.unit?.wet.gain.setTargetAtTime(on ? 1 : 0, now, FADE / 3);
  }

  dispose(): void {
    this.unit?.fx.dispose();
    this.unit?.wet.disconnect();
    this.input.disconnect();
    this.dry.disconnect();
    this.output.disconnect();
  }
}

export const INSERT_SLOTS = 3;

export class InsertChain {
  readonly input: GainNode;
  readonly output: GainNode;
  private readonly slots: FxSlotNode[];

  constructor(ctx: BaseAudioContext) {
    this.slots = Array.from({ length: INSERT_SLOTS }, () => new FxSlotNode(ctx));
    this.input = this.slots[0]!.input;
    this.output = this.slots[INSERT_SLOTS - 1]!.output;
    for (let i = 0; i < INSERT_SLOTS - 1; i++)
      this.slots[i]!.output.connect(this.slots[i + 1]!.input);
  }

  apply(slots: readonly FxSlot[], c: FxContext): void {
    this.slots.forEach((s, i) => s.apply(slots[i], c));
  }

  dispose(): void {
    for (const s of this.slots) s.dispose();
  }
}

export const hasInserts = (slots: readonly FxSlot[] | undefined): boolean =>
  !!slots?.some((s) => isFxType(s.type));
