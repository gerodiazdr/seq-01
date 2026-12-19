/**
 * Capa FX de los encoders (spec §6.5): qué parte de la cadena editan. Cada alcance
 * tiene sus páginas: sonido (TIRA, DUCK, INS 1–3), grupo (DUCK, INS 1–3) y master
 * (INS 1–3, SEND A, SEND B, LIMITER). La pestaña FX del browser elige las mismas páginas.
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
import { GROUP_IDS } from '../ui/palette';
import { update, useProject } from './project';
import {
  EMPTY_FX,
  GROUP_COUNT,
  SOUNDS_PER_GROUP,
  type Duck,
  type FxSlot,
  type Project,
} from './projectModel';
import { currentSelection } from './selection';
import { readParam, TIRA_PARAMS, writeParam } from './soundParams';
import { useUi } from './ui';

export type FxTarget =
  | { scope: 'sound' | 'group' | 'master'; slot: number }
  | { scope: 'strip' }
  /** Ducking del sonido elegido o de su grupo (spec §6.3). */
  | { scope: 'duck'; of: 'sound' | 'group' }
  | { scope: 'sendA' }
  | { scope: 'sendB' }
  | { scope: 'groupMix' }
  | { scope: 'masterMix' };

const FX_OPTIONS = ['vacío', ...FX_TYPES] as const;

export type FxScope = 'sound' | 'group' | 'master';
export const FX_SCOPES: readonly FxScope[] = ['sound', 'group', 'master'];
export const SCOPE_NAME: Record<FxScope, string> = {
  sound: 'sonido',
  group: 'grupo',
  master: 'master',
};

const ins = (scope: FxScope): FxTarget[] => [0, 1, 2].map((slot) => ({ scope, slot }));

/** Páginas de la capa FX de cada alcance, en orden. */
export function fxPages(scope: FxScope): FxTarget[] {
  if (scope === 'sound')
    return [{ scope: 'strip' }, { scope: 'duck', of: 'sound' }, ...ins('sound')];
  if (scope === 'group') return [{ scope: 'duck', of: 'group' }, ...ins('group')];
  return [...ins('master'), { scope: 'sendA' }, { scope: 'sendB' }, { scope: 'masterMix' }];
}

/** A qué alcance pertenece una página (el nivel del grupo, de la pestaña FX, va con el grupo). */
export function scopeOf(t: FxTarget): FxScope {
  if ('slot' in t) return t.scope;
  if (t.scope === 'duck') return t.of;
  if (t.scope === 'strip') return 'sound';
  if (t.scope === 'groupMix') return 'group';
  return 'master';
}

/** Nombre corto de la página: TIRA, DUCK, INS 2, SEND A, LIMITER… */
export function pageLabel(t: FxTarget): string {
  if ('slot' in t) return `INS ${t.slot + 1}`;
  return {
    strip: 'TIRA',
    duck: 'DUCK',
    sendA: 'SEND A',
    sendB: 'SEND B',
    groupMix: 'NIVEL',
    masterMix: 'LIMITER',
  }[t.scope];
}

export function targetKey(t: FxTarget): string {
  if ('slot' in t) return `${t.scope}:${t.slot}`;
  return t.scope === 'duck' ? `duck:${t.of}` : t.scope;
}

// ── Ducking ──────────────────────────────────────────────────────────────────

export const DUCK_DEFAULTS = { amount: -8, release: 160 } as const;

const isKick = (p: Project, g: number, s: number) => {
  const e = p.groups[g]?.sounds[s]?.engine;
  return e?.type === 'drum' && e.model.startsWith('kick');
};

/**
 * Fuente de un ducking nuevo: el primer kick del proyecto que no sea el destino (para un
 * grupo, uno de otro grupo: si no, el kick se bajaría a sí mismo), mejor si está sonando.
 */
export function defaultDuckSource(
  p: Project,
  gi: number,
  si: number | null,
): { group: number; sound: number } {
  const all: { group: number; sound: number }[] = [];
  for (let g = 0; g < GROUP_COUNT; g++)
    for (let s = 0; s < SOUNDS_PER_GROUP; s++)
      if (isKick(p, g, s)) all.push({ group: g, sound: s });
  const own = (k: { group: number; sound: number }) =>
    si === null ? k.group === gi : k.group === gi && k.sound === si;
  // Mejor uno que esté sonando (el grupo tiene un pattern puesto).
  const playing = (k: { group: number }) => p.currentPatterns[k.group] != null;
  return (
    all.find((k) => !own(k) && playing(k)) ??
    all.find((k) => !own(k)) ??
    all[0] ?? { group: gi === 0 ? 1 : 0, sound: 0 }
  );
}

/** El ducking de un destino (sonido elegido o su grupo). */
export function duckOf(p: Project, gi: number, si: number, of: 'sound' | 'group'): Duck | null {
  return (of === 'sound' ? p.groups[gi]?.sounds[si]?.duck : p.groups[gi]?.duck) ?? null;
}

/** Nombre de la fuente: `A 01 kick boom`. */
export function duckSourceLabel(p: Project, src: { group: number; sound: number }): string {
  const name = p.groups[src.group]?.sounds[src.sound]?.name || 'vacío';
  return `${GROUP_IDS[src.group] ?? '?'} ${String(src.sound + 1).padStart(2, '0')} ${name}`;
}

function duckParams(p: Project, gi: number, si: number, of: 'sound' | 'group'): ParamSpec[] {
  const src = duckOf(p, gi, si, of)?.source ?? defaultDuckSource(p, gi, of === 'sound' ? si : null);
  const page = 'DUCK';
  const base = { curve: 'lin', unit: '', page } as const;
  return [
    {
      ...base,
      id: 'on',
      label: 'duck',
      min: 0,
      max: 1,
      default: 0,
      step: 1,
      options: ['off', 'on'],
    },
    {
      ...base,
      id: 'group',
      label: 'group',
      min: 0,
      max: GROUP_COUNT - 1,
      default: 0,
      step: 1,
      options: GROUP_IDS,
    },
    {
      ...base,
      id: 'sound',
      label: 'sound',
      min: 0,
      max: SOUNDS_PER_GROUP - 1,
      default: 0,
      step: 1,
      format: (v) => {
        const name = p.groups[src.group]?.sounds[Math.round(v)]?.name || 'vacío';
        return `${Math.round(v) + 1} ${name.slice(0, 9)}`;
      },
    },
    {
      ...base,
      id: 'amount',
      label: 'amount',
      min: -24,
      max: 0,
      default: DUCK_DEFAULTS.amount,
      unit: 'dB',
    },
    {
      ...base,
      id: 'release',
      label: 'release',
      min: 20,
      max: 600,
      default: DUCK_DEFAULTS.release,
      curve: 'exp',
      unit: 'ms',
    },
  ];
}

function readDuckParam(p: Project, gi: number, si: number, of: 'sound' | 'group', id: string) {
  const duck = duckOf(p, gi, si, of);
  const src = duck?.source ?? defaultDuckSource(p, gi, of === 'sound' ? si : null);
  switch (id) {
    case 'on':
      return duck ? 1 : 0;
    case 'group':
      return src.group;
    case 'sound':
      return src.sound;
    case 'amount':
      return duck?.amount ?? DUCK_DEFAULTS.amount;
    case 'release':
      return duck?.release ?? DUCK_DEFAULTS.release;
    default:
      return 0;
  }
}

/** Lo último que tuvo un ducking apagado: al prenderlo de nuevo vuelve igual (no se guarda). */
const lastDuck = new Map<string, Duck>();

function writeDuckParam(
  d: Draft<Project>,
  gi: number,
  si: number,
  of: 'sound' | 'group',
  id: string,
  value: number,
): void {
  const owner = of === 'sound' ? d.groups[gi]?.sounds[si] : d.groups[gi];
  if (!owner) return;
  const key = `${of}:${owner.id}`;
  if (id === 'on' && value < 0.5) {
    if (owner.duck) lastDuck.set(key, { ...owner.duck, source: { ...owner.duck.source } });
    owner.duck = null;
    return;
  }
  // Cualquier otro encoder prende el ducking (con la fuente por defecto o la última).
  owner.duck ??= lastDuck.get(key) ?? {
    source: defaultDuckSource(d as Project, gi, of === 'sound' ? si : null),
    amount: DUCK_DEFAULTS.amount,
    release: DUCK_DEFAULTS.release,
  };
  const duck = owner.duck;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  if (id === 'group') duck.source.group = clamp(Math.round(value), 0, GROUP_COUNT - 1);
  else if (id === 'sound') duck.source.sound = clamp(Math.round(value), 0, SOUNDS_PER_GROUP - 1);
  else if (id === 'amount') duck.amount = clamp(Math.round(value * 10) / 10, -24, 0);
  else if (id === 'release') duck.release = clamp(Math.round(value), 20, 600);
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
  if (t.scope === 'strip') return [...TIRA_PARAMS];
  if (t.scope === 'duck') return duckParams(p, gi, si, t.of);
  if (t.scope === 'groupMix') {
    return [
      mixParam('level', 'level', -60, 6, 0, 'dB', 'GRUPO'),
      mixParam('pan', 'pan', -50, 50, 0, 'pan', 'GRUPO'),
    ];
  }
  if (t.scope === 'masterMix') {
    return [
      mixParam('level', 'level', -60, 6, 0, 'dB', 'LIMITER'),
      mixParam('ceiling', 'ceiling', -12, 0, -1, 'dB', 'LIMITER'),
    ];
  }
  const slot = targetSlot(p, gi, si, t);
  const type = slot && isFxType(slot.type) ? slot.type : null;
  if (t.scope === 'sendA' || t.scope === 'sendB') {
    const page = t.scope === 'sendA' ? 'SEND A · REVERB' : 'SEND B · DELAY';
    return FX_DEFS[t.scope === 'sendA' ? 'reverb' : 'delay'].params.map((s) => ({ ...s, page }));
  }
  const page = `INS ${t.slot + 1}${type ? ` · ${type.toUpperCase()}` : ''}`;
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
  if (t.scope === 'strip') {
    const sound = p.groups[gi]?.sounds[si];
    const spec = TIRA_PARAMS.find((x) => x.id === id);
    return sound && spec ? readParam(sound, spec) : 0;
  }
  if (t.scope === 'duck') return readDuckParam(p, gi, si, t.of, id);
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
    if (t.scope === 'strip') {
      const sound = d.groups[gi]?.sounds[si];
      const spec = TIRA_PARAMS.find((x) => x.id === id);
      if (sound && spec) writeParam(sound, spec, value);
      return;
    }
    if (t.scope === 'duck') {
      writeDuckParam(d, gi, si, t.of, id, value);
      return;
    }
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

// ── Navegación de la capa FX ─────────────────────────────────────────────────

let lastTarget: FxTarget | null = null;

/** `: capa SONIDO ↔ FX (vuelve a la última página FX que se usó). */
export function toggleFxLayer(): void {
  const ui = useUi.getState();
  if (ui.fxTarget) {
    lastTarget = ui.fxTarget;
    ui.setFxTarget(null);
  } else ui.setFxTarget(lastTarget ?? fxPages('sound')[0]!);
}

/** ⇧`: alcance de la capa FX, sonido → grupo → master (y prende la capa si estaba apagada). */
export function cycleFxScope(): void {
  const ui = useUi.getState();
  const cur = ui.fxTarget ? scopeOf(ui.fxTarget) : null;
  const next = cur === null ? 'sound' : FX_SCOPES[(FX_SCOPES.indexOf(cur) + 1) % FX_SCOPES.length]!;
  ui.setFxTarget(fxPages(next)[0]!);
}

/** ← →: página anterior o siguiente dentro del alcance. Devuelve false si la capa FX no está activa. */
export function stepFxPage(dir: 1 | -1): boolean {
  const ui = useUi.getState();
  if (!ui.fxTarget) return false;
  const list = fxPages(scopeOf(ui.fxTarget));
  const at = list.findIndex((t) => targetKey(t) === targetKey(ui.fxTarget!));
  const next = list[Math.max(0, Math.min(list.length - 1, at + dir))];
  if (next) ui.setFxTarget(next);
  return true;
}

/** ⇧ + click en un chip de la cadena: bypass del insert (si tiene efecto). */
export function toggleBypass(t: FxTarget): void {
  if (!('slot' in t)) return;
  const { gi, si } = currentSelection();
  const slot = targetSlot(useProject.getState().project, gi, si, t);
  if (!slot || !isFxType(slot.type)) return;
  writeTargetParam(t, 'bypass', slot.bypass ? 0 : 1);
}
