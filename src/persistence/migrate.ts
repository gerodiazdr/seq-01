/**
 * Schema versionado y migraciones desde el día 1 (punto de falla 24): un proyecto
 * viejo nunca se rompe. Cada migración lleva de la versión N a la N+1.
 *
 * Después de migrar, `sanitize` arma un proyecto nuevo campo por campo, con tipos,
 * rangos y tamaños validados: lo que viene de un archivo o de un link para compartir
 * no es confiable (punto de falla 36) y nunca se asigna tal cual al estado.
 */
import { isDrumModelId } from '../audio/engines/drums';
import { engineSchema } from '../audio/engines/schema';
import { isFxType } from '../audio/fx/defs';
import {
  ARP_MODES,
  CONDITIONS,
  createGroup,
  createSound,
  defaultKeys,
  defaultSend,
  DEFAULT_STRIP,
  GROUP_COUNT,
  MAIN_SLOTS,
  MAX_INSERTS,
  MAX_PATTERN_BARS,
  MAX_SCENES,
  newId,
  PATTERN_SLOTS,
  PROJECT_SCHEMA_VERSION,
  RATES,
  SCALES,
  SOUNDS_PER_GROUP,
  type Condition,
  type Duck,
  type EngineRef,
  type FxSlot,
  type Group,
  type KeysSettings,
  type MainSlots,
  type NoteEvent,
  type Pattern,
  type Project,
  type Scene,
  type Sound,
  type Strip,
} from '../state/projectModel';
import { GROUP_IDS, groupColor } from '../ui/palette';

type Raw = Record<string, unknown> & { schemaVersion?: number };
type Obj = Record<string, unknown>;

export class ProjectFormatError extends Error {}

const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** `MIGRATIONS[n]` convierte un proyecto de la versión n a la n+1. */
export const MIGRATIONS: Record<number, (p: Raw) => Raw> = {
  // v2: tira fija, ducking, largo por sonido, condiciones y ajustes de KEYS. El hat se
  // separó en cerrado y abierto: se elige por su decay.
  1: (p) => {
    for (const g of arr(p.groups).filter(isObj)) {
      g.duck ??= null;
      for (const s of arr(g.sounds).filter(isObj)) {
        s.strip ??= { ...DEFAULT_STRIP };
        s.duck ??= null;
        const e = s.engine;
        if (isObj(e) && e.type === 'drum' && e.model === 'hat') {
          const decay = isObj(e.params) && typeof e.params.decay === 'number' ? e.params.decay : 60;
          e.model = decay < 150 ? 'hatClosed' : 'hatOpen';
        }
      }
      for (const pat of arr(g.patterns).filter(isObj)) {
        pat.soundLength ??= Array.from({ length: SOUNDS_PER_GROUP }, () => null);
        for (const ev of arr(pat.events).filter(isObj)) ev.cond ??= 'always';
      }
    }
    p.keys ??= defaultKeys();
    return p;
  },
  // v3: MAIN propia por sonido (null = la del engine). El engine LADDER no necesita
  // migración: un proyecto viejo no lo usa.
  2: (p) => {
    for (const g of arr(p.groups).filter(isObj))
      for (const s of arr(g.sounds).filter(isObj)) s.main ??= null;
    return p;
  },
};

export function migrateProject(input: unknown): Project {
  if (!isObj(input)) throw new ProjectFormatError('No es un proyecto');
  let p = structuredClone(input) as Raw;
  let v = typeof p.schemaVersion === 'number' ? p.schemaVersion : 1;
  if (v > PROJECT_SCHEMA_VERSION) {
    throw new ProjectFormatError('El proyecto es de una versión más nueva de la app');
  }
  while (v < PROJECT_SCHEMA_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) throw new ProjectFormatError(`Falta la migración de la versión ${v}`);
    p = step(p);
    v++;
  }
  return sanitize(p);
}

// ── Validación ───────────────────────────────────────────────────────────────

const MAX_EVENTS = 4096;
const MAX_NAME = 48;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const num = (v: unknown, min: number, max: number, def: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
const int = (v: unknown, min: number, max: number, def: number): number =>
  Math.round(num(v, min, max, def));
const str = (v: unknown, def: string, max = MAX_NAME): string =>
  typeof v === 'string' ? v.slice(0, max) : def;
const bool = (v: unknown, def = false): boolean => (typeof v === 'boolean' ? v : def);
const id = (v: unknown): string => (typeof v === 'string' && ID_RE.test(v) ? v : newId());
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T =>
  list.includes(v as T) ? (v as T) : def;

function params(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isObj(v)) return out;
  for (const [k, x] of Object.entries(v).slice(0, 128)) {
    if (/^[A-Za-z0-9_]{1,32}$/.test(k) && typeof x === 'number' && Number.isFinite(x)) out[k] = x;
  }
  return out;
}

function fxSlot(v: unknown): FxSlot {
  if (!isObj(v) || typeof v.type !== 'string' || !isFxType(v.type))
    return { type: 'empty', bypass: false, params: {} };
  return { type: v.type, bypass: bool(v.bypass), params: params(v.params) };
}

const inserts = (v: unknown): FxSlot[] => arr(v).slice(0, MAX_INSERTS).map(fxSlot);

function engine(v: unknown): EngineRef {
  if (!isObj(v)) return { type: 'empty' };
  switch (v.type) {
    case 'drum':
      return typeof v.model === 'string' && isDrumModelId(v.model)
        ? { type: 'drum', model: v.model, params: params(v.params) }
        : { type: 'empty' };
    case 'fm4':
    case 'subtract':
    case 'ladder':
      return { type: v.type, params: params(v.params) };
    case 'sampler':
      return typeof v.sampleId === 'string' && /^[a-f0-9]{8,128}$/.test(v.sampleId)
        ? { type: 'sampler', sampleId: v.sampleId, params: params(v.params) }
        : { type: 'empty' };
    default:
      return { type: 'empty' };
  }
}

function strip(v: unknown): Strip {
  const o = isObj(v) ? v : {};
  return {
    filter: num(o.filter, -1, 1, DEFAULT_STRIP.filter),
    reso: num(o.reso, 0, 100, DEFAULT_STRIP.reso),
    drive: num(o.drive, 0, 100, DEFAULT_STRIP.drive),
  };
}

function duck(v: unknown): Duck | null {
  if (!isObj(v) || !isObj(v.source)) return null;
  return {
    source: {
      group: int(v.source.group, 0, GROUP_COUNT - 1, 0),
      sound: int(v.source.sound, 0, SOUNDS_PER_GROUP - 1, 0),
    },
    amount: num(v.amount, -24, 0, -9),
    release: num(v.release, 20, 600, 180),
  };
}

/**
 * MAIN propia: 8 ranuras con ids que existan en el schema del engine (los que ya no
 * existen se vacían). Un id repetido se queda en la primera ranura; sin ninguna, `null`.
 */
function main(v: unknown, e: EngineRef): MainSlots | null {
  if (!Array.isArray(v)) return null;
  const schema = engineSchema(e);
  const known = schema ? new Set(schema.map((p) => p.id)) : null;
  const seen = new Set<string>();
  const slots = Array.from({ length: MAIN_SLOTS }, (_, i): string | null => {
    const id: unknown = v[i];
    if (typeof id !== 'string' || !/^[A-Za-z0-9_]{1,32}$/.test(id) || seen.has(id)) return null;
    if (known && !known.has(id)) return null;
    seen.add(id);
    return id;
  });
  return slots.some((x) => x !== null) ? slots : null;
}

function sound(v: unknown): Sound {
  if (!isObj(v)) return createSound();
  const eng = engine(v.engine);
  return {
    id: id(v.id),
    name: str(v.name, ''),
    engine: eng,
    level: num(v.level, -60, 6, 0),
    pan: num(v.pan, -50, 50, 0),
    mute: bool(v.mute),
    solo: bool(v.solo),
    chokeGroup: typeof v.chokeGroup === 'number' ? int(v.chokeGroup, 1, 8, 1) : null,
    sendA: num(v.sendA, 0, 100, 0),
    sendB: num(v.sendB, 0, 100, 0),
    strip: strip(v.strip),
    inserts: inserts(v.inserts),
    duck: duck(v.duck),
    rootNote: int(v.rootNote, 0, 127, 60),
    main: main(v.main, eng),
  };
}

function event(v: unknown, lengthTicks: number): NoteEvent | null {
  if (!isObj(v)) return null;
  // Como al acortar un pattern: lo que cae fuera del largo se descarta.
  if (typeof v.tick !== 'number' || !Number.isFinite(v.tick)) return null;
  if (v.tick < 0 || v.tick >= lengthTicks) return null;
  const tick = v.tick;
  const ratchet = int(v.ratchet, 1, 4, 1) as NoteEvent['ratchet'];
  return {
    id: id(v.id),
    sound: int(v.sound, 0, SOUNDS_PER_GROUP - 1, 0),
    tick,
    lengthTicks: num(v.lengthTicks, 1, lengthTicks, 24),
    note: int(v.note, 0, 127, 60),
    velocity: int(v.velocity, 1, 127, 100),
    probability: int(v.probability, 0, 100, 100),
    ratchet,
    cond: oneOf<Condition>(v.cond, CONDITIONS, 'always'),
  };
}

function pattern(v: unknown): Pattern | null {
  if (!isObj(v)) return null;
  const bars = int(
    num(v.lengthTicks, 384, 384 * MAX_PATTERN_BARS, 384) / 384,
    1,
    MAX_PATTERN_BARS,
    1,
  );
  const lengthTicks = bars * 384;
  const lens = arr(v.soundLength);
  return {
    id: id(v.id),
    name: str(v.name, 'pattern'),
    lengthTicks,
    events: arr(v.events)
      .slice(0, MAX_EVENTS)
      .map((e) => event(e, lengthTicks))
      .filter((e): e is NoteEvent => e !== null),
    soundLength: Array.from({ length: SOUNDS_PER_GROUP }, (_, i) =>
      lens[i] === null || lens[i] === undefined ? null : int(lens[i], 1, 128, 16),
    ),
  };
}

function group(v: unknown, gi: number): Group {
  if (!isObj(v)) return createGroup(gi);
  const sounds = arr(v.sounds).slice(0, SOUNDS_PER_GROUP).map(sound);
  while (sounds.length < SOUNDS_PER_GROUP) sounds.push(createSound());
  const pats = arr(v.patterns).slice(0, PATTERN_SLOTS).map(pattern);
  while (pats.length < PATTERN_SLOTS) pats.push(null);
  return {
    id: id(v.id),
    name: str(v.name, ''),
    // El color sale de la letra del grupo (no se acepta uno arbitrario).
    color: groupColor[GROUP_IDS[gi]!],
    level: num(v.level, -60, 6, 0),
    pan: num(v.pan, -50, 50, 0),
    mute: bool(v.mute),
    solo: bool(v.solo),
    sounds,
    patterns: pats,
    inserts: inserts(v.inserts),
    duck: duck(v.duck),
  };
}

function scene(v: unknown): Scene | null {
  if (!isObj(v)) return null;
  const map = arr(v.patternByGroup);
  return {
    id: id(v.id),
    name: str(v.name, 'escena', 24),
    patternByGroup: Array.from({ length: GROUP_COUNT }, (_, gi) =>
      map[gi] === null || map[gi] === undefined ? null : int(map[gi], 0, PATTERN_SLOTS - 1, 0),
    ),
  };
}

function keys(v: unknown): KeysSettings {
  const d = defaultKeys();
  if (!isObj(v)) return d;
  const a = isObj(v.arp) ? v.arp : {};
  return {
    scale: oneOf(v.scale, SCALES, d.scale),
    root: int(v.root, 0, 11, 0),
    chord: oneOf(v.chord, ['off', 'triad', 'seventh'] as const, 'off'),
    arp: {
      mode: oneOf(a.mode, ARP_MODES, d.arp.mode),
      rate: oneOf(a.rate, RATES, d.arp.rate),
      octaves: int(a.octaves, 1, 3, 1) as 1 | 2 | 3,
      gate: num(a.gate, 5, 100, d.arp.gate),
      latch: bool(a.latch),
    },
  };
}

/** Arma un proyecto válido a partir de datos ya migrados a la versión actual. */
export function sanitize(raw: Raw): Project {
  const rawGroups = raw.groups;
  if (!Array.isArray(rawGroups)) throw new ProjectFormatError('Faltan los grupos');
  const groups = Array.from({ length: GROUP_COUNT }, (_, gi) => group(rawGroups[gi], gi));
  const scenes = arr(raw.scenes)
    .slice(0, MAX_SCENES)
    .map(scene)
    .filter((s): s is Scene => s !== null);
  const sceneIds = new Set(scenes.map((s) => s.id));
  const m = isObj(raw.master) ? raw.master : {};
  const sendA = fxSlot(m.sendA);
  const sendB = fxSlot(m.sendB);
  const cur = arr(raw.currentPatterns);
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: id(raw.id),
    name: str(raw.name, '') || 'sin título',
    bpm: num(raw.bpm, 40, 240, 120),
    swing: num(raw.swing, 50, 75, 50),
    groups,
    scenes,
    song: arr(raw.song)
      .slice(0, 256)
      .filter(isObj)
      .filter((e) => typeof e.sceneId === 'string' && sceneIds.has(e.sceneId))
      .map((e) => ({ sceneId: e.sceneId as string, repeats: int(e.repeats, 1, 64, 1) })),
    master: {
      level: num(m.level, -60, 6, 0),
      inserts: inserts(m.inserts),
      sendA: sendA.type === 'reverb' ? sendA : defaultSend('reverb'),
      sendB: sendB.type === 'delay' ? sendB : defaultSend('delay'),
      ceiling: num(m.ceiling, -12, 0, -1),
    },
    keys: keys(raw.keys),
    currentPatterns: Array.from({ length: GROUP_COUNT }, (_, gi) =>
      cur[gi] === null || cur[gi] === undefined ? null : int(cur[gi], 0, PATTERN_SLOTS - 1, 0),
    ),
  };
}
