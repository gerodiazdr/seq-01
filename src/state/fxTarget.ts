/**
 * Qué parte de la cadena editan los encoders cuando se elige en la pestaña FX:
 * un insert (sonido, grupo o master), un envío (A reverb, B delay) o el nivel del
 * grupo o del master.
 */
import type { Draft } from 'immer';
import {
  defaultFxParams,
  FX_DEFS,
  FX_TYPES,
  isFxType,
  resolveFxParams,
  type FxType,
} from '../audio/fx/defs';
import type { ParamSpec } from '../audio/params';
import { update } from './project';
import { EMPTY_FX, type FxSlot, type Project } from './projectModel';
import { currentSelection } from './selection';

export type FxTarget =
  | { scope: 'sound' | 'group' | 'master'; slot: number }
  | { scope: 'sendA' }
  | { scope: 'sendB' }
  | { scope: 'groupMix' }
  | { scope: 'masterMix' };

const SCOPE_LABEL = { sound: 'FX', group: 'GRUPO FX', master: 'MASTER FX' } as const;
const FX_OPTIONS = ['vacío', ...FX_TYPES] as const;

export function targetKey(t: FxTarget): string {
  return 'slot' in t ? `${t.scope}:${t.slot}` : t.scope;
}

export function targetSlot(p: Project, gi: number, si: number, t: FxTarget): FxSlot | undefined {
  switch (t.scope) {
    case 'sound':
      return p.groups[gi]?.sounds[si]?.inserts[t.slot];
    case 'group':
      return p.groups[gi]?.inserts[t.slot];
    case 'master':
      return p.master.inserts[t.slot];
    case 'sendA':
      return p.master.sendA;
    case 'sendB':
      return p.master.sendB;
    default:
      return undefined;
  }
}

const mixParam = (
  id: string,
  label: string,
  min: number,
  max: number,
  def: number,
  unit: ParamSpec['unit'],
  page: string,
): ParamSpec => ({
  id,
  label,
  min,
  max,
  default: def,
  curve: 'lin',
  unit,
  page,
  ...(id === 'pan' ? { step: 1, bipolar: true } : {}),
});

/** Parámetros de un objetivo: fx y bypass (en inserts) y el schema del efecto. */
export function targetParams(p: Project, gi: number, si: number, t: FxTarget): ParamSpec[] {
  if (t.scope === 'groupMix') {
    return [
      mixParam('level', 'level', -60, 6, 0, 'dB', 'GRUPO'),
      mixParam('pan', 'pan', -50, 50, 0, 'pan', 'GRUPO'),
    ];
  }
  if (t.scope === 'masterMix') {
    return [
      mixParam('level', 'level', -60, 6, 0, 'dB', 'MASTER'),
      mixParam('ceiling', 'ceiling', -12, 0, -1, 'dB', 'MASTER'),
    ];
  }
  const slot = targetSlot(p, gi, si, t);
  const type = slot && isFxType(slot.type) ? slot.type : null;
  if (t.scope === 'sendA' || t.scope === 'sendB') {
    const page = t.scope === 'sendA' ? 'SEND A · REV' : 'SEND B · DLY';
    return FX_DEFS[t.scope === 'sendA' ? 'reverb' : 'delay'].params.map((s) => ({ ...s, page }));
  }
  const page = `${SCOPE_LABEL[t.scope]} ${t.slot + 1}${type ? ` · ${type.toUpperCase()}` : ''}`;
  const head: ParamSpec[] = [
    {
      id: 'fx',
      label: 'fx',
      min: 0,
      max: FX_OPTIONS.length - 1,
      default: 0,
      step: 1,
      curve: 'lin',
      unit: '',
      options: FX_OPTIONS,
      page,
    },
  ];
  if (!type) return head;
  head.push({
    id: 'bypass',
    label: 'bypass',
    min: 0,
    max: 1,
    default: 0,
    step: 1,
    curve: 'lin',
    unit: '',
    options: ['off', 'on'],
    page,
  });
  return [...head, ...FX_DEFS[type].params.map((s) => ({ ...s, page }))];
}

export function readTargetParam(
  p: Project,
  gi: number,
  si: number,
  t: FxTarget,
  id: string,
): number {
  if (t.scope === 'groupMix')
    return id === 'pan' ? (p.groups[gi]?.pan ?? 0) : (p.groups[gi]?.level ?? 0);
  if (t.scope === 'masterMix') return id === 'ceiling' ? (p.master.ceiling ?? -1) : p.master.level;
  const slot = targetSlot(p, gi, si, t);
  const type = slot && isFxType(slot.type) ? slot.type : null;
  if (id === 'fx') return type ? FX_TYPES.indexOf(type) + 1 : 0;
  if (id === 'bypass') return slot?.bypass ? 1 : 0;
  if (!type) return 0;
  return resolveFxParams(FX_DEFS[type], slot!.params)[id] ?? 0;
}

function slots(
  d: Draft<Project>,
  gi: number,
  si: number,
  scope: 'sound' | 'group' | 'master',
): Draft<FxSlot>[] | null {
  const arr =
    scope === 'sound'
      ? d.groups[gi]?.sounds[si]?.inserts
      : scope === 'group'
        ? d.groups[gi]?.inserts
        : d.master.inserts;
  if (!arr) return null;
  while (arr.length < 3) arr.push({ ...EMPTY_FX, params: {} });
  return arr;
}

export function writeTargetParam(t: FxTarget, id: string, value: number): void {
  const { gi, si } = currentSelection();
  update((d) => {
    if (t.scope === 'groupMix') {
      const g = d.groups[gi];
      if (g) g[id === 'pan' ? 'pan' : 'level'] = Math.round(value * 10) / 10;
      return;
    }
    if (t.scope === 'masterMix') {
      if (id === 'ceiling') d.master.ceiling = value;
      else d.master.level = value;
      return;
    }
    if (t.scope === 'sendA' || t.scope === 'sendB') {
      d.master[t.scope].params[id] = value;
      return;
    }
    const arr = slots(d, gi, si, t.scope);
    const slot = arr?.[t.slot];
    if (!arr || !slot) return;
    if (id === 'fx') {
      const type = FX_TYPES[Math.round(value) - 1];
      arr[t.slot] = type
        ? { type, bypass: false, params: defaultFxParams(type) }
        : { ...EMPTY_FX, params: {} };
    } else if (id === 'bypass') slot.bypass = value >= 0.5;
    else slot.params[id] = value;
  });
}

const hz = (f: number) => (f >= 1000 ? `${(f / 1000).toFixed(1)}k` : `${Math.round(f)}`);

/** Etiqueta corta de un slot para la cadena (`filter · lp 2.4k`, `vacío`). */
export function slotSummary(slot: FxSlot | undefined): string {
  if (!slot || !isFxType(slot.type)) return 'vacío';
  const def = FX_DEFS[slot.type];
  const q = resolveFxParams(def, slot.params);
  const option = (id: string) => def.params.find((s) => s.id === id)?.options?.[Math.round(q[id]!)];
  const detail = (type: FxType): string => {
    switch (type) {
      case 'filter':
        return `${option('type')} ${hz(q.cutoff!)}`;
      case 'drive':
        return `${option('mode')} ${Math.round(q.amount!)}%`;
      case 'crusher':
        return `${Math.round(q.bits!)} bits`;
      case 'delay':
        return `${option('time')}`;
      case 'reverb':
        return `${(q.decay! / 1000).toFixed(1)} s`;
      case 'chorus':
        return `${q.rate!.toFixed(2)} Hz`;
      case 'eq3':
        return hz(q.midFreq!);
      case 'comp':
        return `${q.ratio!.toFixed(1)}:1`;
    }
  };
  return `${slot.type} · ${slot.bypass ? 'bypass' : detail(slot.type)}`;
}
