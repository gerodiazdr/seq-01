/**
 * Modelo de datos del proyecto (spec §3): JSON serializable y versionado.
 * Ver docs/DECISIONS.md para las unidades elegidas.
 */
import type { DrumModelId } from '../audio/engines/drums';
import { TICKS_PER_BAR } from '../audio/scheduler/timing';
import { defaultFxParams } from '../audio/fx/defs';
import { GROUP_IDS, groupColor } from '../ui/palette';

export const PROJECT_SCHEMA_VERSION = 1;
export const GROUP_COUNT = 8;
export const SOUNDS_PER_GROUP = 16;
export const PATTERN_SLOTS = 16;
export const MAX_SCENES = 16;
export const MAX_INSERTS = 3;
export const MAX_PATTERN_BARS = 8;

export type FxSlot = { type: string; bypass: boolean; params: Record<string, number> };

export type EngineRef =
  | { type: 'empty' }
  | { type: 'drum'; model: DrumModelId; params: Record<string, number> }
  | { type: 'fm4'; params: Record<string, number> }
  | { type: 'subtract'; params: Record<string, number> }
  | { type: 'sampler'; sampleId: string; params: Record<string, number> };

export type Sound = {
  id: string;
  name: string;
  engine: EngineRef;
  /** dB (−60 a +6). */
  level: number;
  /** −50 (izquierda) a 50 (derecha). */
  pan: number;
  mute: boolean;
  solo: boolean;
  /** 1–8 o null. */
  chokeGroup: number | null;
  /** Envíos a los buses A (reverb) y B (delay), 0–100 %. */
  sendA: number;
  sendB: number;
  inserts: FxSlot[];
  /** Nota MIDI en la que suena sin transponer (modo KEYS). */
  rootNote: number;
};

export type NoteEvent = {
  id: string;
  /** Índice del sonido (0–15) dentro del grupo. */
  sound: number;
  /** Posición absoluta en ticks (PPQ 96). */
  tick: number;
  lengthTicks: number;
  note: number;
  /** 1–127. */
  velocity: number;
  /** 0–100. */
  probability: number;
  ratchet: 1 | 2 | 3 | 4;
};

export type Pattern = { id: string; name: string; lengthTicks: number; events: NoteEvent[] };

export type Group = {
  id: string;
  name: string;
  color: string;
  level: number;
  pan: number;
  mute: boolean;
  solo: boolean;
  sounds: Sound[];
  patterns: (Pattern | null)[];
  inserts: FxSlot[];
};

export type Scene = { id: string; name: string; patternByGroup: (number | null)[] };

export type Project = {
  schemaVersion: number;
  id: string;
  name: string;
  bpm: number;
  swing: number;
  groups: Group[];
  scenes: Scene[];
  song: { sceneId: string; repeats: number }[];
  master: { level: number; inserts: FxSlot[]; sendA: FxSlot; sendB: FxSlot; ceiling?: number };
  /** Slot de pattern (0–15) que toca cada grupo, o null si el grupo está en silencio (D-053). */
  currentPatterns: (number | null)[];
};

export function newId(): string {
  return crypto.randomUUID();
}

export const EMPTY_FX: FxSlot = { type: 'empty', bypass: false, params: {} };

/** Buses de envío: A = reverb y B = delay, 100 % húmedos. */
export function defaultSend(type: 'reverb' | 'delay'): FxSlot {
  return { type, bypass: false, params: { ...defaultFxParams(type), mix: 100 } };
}

export function createSound(partial: Partial<Omit<Sound, 'id'>> = {}): Sound {
  return {
    id: newId(),
    name: '',
    engine: { type: 'empty' },
    level: 0,
    pan: 0,
    mute: false,
    solo: false,
    chokeGroup: null,
    sendA: 0,
    sendB: 0,
    inserts: [],
    rootNote: 60,
    ...partial,
  };
}

export function createGroup(index: number, name = '', sounds: Sound[] = []): Group {
  const letter = GROUP_IDS[index]!;
  const full = [...sounds.slice(0, SOUNDS_PER_GROUP)];
  while (full.length < SOUNDS_PER_GROUP) full.push(createSound());
  return {
    id: newId(),
    name,
    color: groupColor[letter],
    level: 0,
    pan: 0,
    mute: false,
    solo: false,
    sounds: full,
    patterns: Array.from({ length: PATTERN_SLOTS }, () => null),
    inserts: [],
  };
}

export function createProject(name = 'sin título', groups: Group[] = []): Project {
  const all = Array.from({ length: GROUP_COUNT }, (_, i) => groups[i] ?? createGroup(i));
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: newId(),
    name,
    bpm: 120,
    swing: 50,
    groups: all,
    scenes: [],
    song: [],
    master: {
      level: 0,
      inserts: [],
      sendA: defaultSend('reverb'),
      sendB: defaultSend('delay'),
      ceiling: -1,
    },
    currentPatterns: Array.from({ length: GROUP_COUNT }, () => null),
  };
}

export function createPattern(name = 'pattern', bars = 1): Pattern {
  return { id: newId(), name, lengthTicks: bars * TICKS_PER_BAR, events: [] };
}

export function createEvent(
  partial: Partial<NoteEvent> & Pick<NoteEvent, 'sound' | 'tick'>,
): NoteEvent {
  return {
    id: newId(),
    lengthTicks: 24,
    note: 60,
    velocity: 100,
    probability: 100,
    ratchet: 1,
    ...partial,
  };
}

export const barsOf = (p: Pattern): number => Math.round(p.lengthTicks / TICKS_PER_BAR);

export const isEmptySound = (s: Sound | undefined): boolean => !s || s.engine.type === 'empty';
export const groupIsEmpty = (g: Group): boolean => g.sounds.every((s) => isEmptySound(s));

/**
 * Qué suena según mute y solo (D-020): el solo de un grupo silencia los otros
 * grupos y el solo de un sonido silencia los otros sonidos de su grupo.
 */
export function computeGates(p: Project): { groups: boolean[]; sounds: boolean[][] } {
  const anyGroupSolo = p.groups.some((g) => g.solo);
  return {
    groups: p.groups.map((g) => !g.mute && (!anyGroupSolo || g.solo)),
    sounds: p.groups.map((g) => {
      const anySolo = g.sounds.some((s) => s.solo);
      return g.sounds.map((s) => !s.mute && (!anySolo || s.solo));
    }),
  };
}

export const dbToGain = (db: number): number => (db <= -60 ? 0 : 10 ** (db / 20));
