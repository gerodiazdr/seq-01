/**
 * Modelo de datos del proyecto (spec §3): JSON serializable y versionado.
 * Ver docs/DECISIONS.md para las unidades elegidas.
 */
import type { DrumModelId } from '../audio/engines/drums';
import { TICKS_PER_BAR } from '../audio/scheduler/timing';
import { defaultFxParams } from '../audio/fx/defs';
import { GROUP_IDS, groupColor } from '../ui/palette';

export const PROJECT_SCHEMA_VERSION = 3;
export const GROUP_COUNT = 8;
export const SOUNDS_PER_GROUP = 16;
export const PATTERN_SLOTS = 16;
export const MAX_SCENES = 16;
export const MAX_INSERTS = 3;
export const MAX_PATTERN_BARS = 8;
/** Tope de pasos de 1/16 de una fila (8 compases). */
export const GRID_STEPS_MAX = 128;
/** Ranuras de la página MAIN propia (una por encoder). */
export const MAIN_SLOTS = 8;

export type FxSlot = { type: string; bypass: boolean; params: Record<string, number> };

/** Tira fija de cada sonido (spec §6.1). `filter` −1…+1: 0 = apagado, <0 lowpass, >0 highpass. */
export type Strip = { filter: number; reso: number; drive: number };
export const DEFAULT_STRIP: Readonly<Strip> = { filter: 0, reso: 10, drive: 0 };

/** Sidechain por disparos (spec §6.3): `amount` en dB (0 a −24), `release` en ms (20–600). */
export type Duck = { source: { group: number; sound: number }; amount: number; release: number };

/** Condición de un paso: siempre, con o sin fill, primera vuelta, o A:B (vuelta A de cada B). */
export const CONDITIONS = [
  'always',
  'fill',
  'notFill',
  'first',
  'notFirst',
  '1:2',
  '2:2',
  '1:3',
  '2:3',
  '3:3',
  '1:4',
  '2:4',
  '3:4',
  '4:4',
] as const;
export type Condition = (typeof CONDITIONS)[number];

export const RATES = ['1/4', '1/8', '1/8T', '1/16', '1/16T', '1/32', '1/32T'] as const;
export type Rate = (typeof RATES)[number];

export const SCALES = [
  'off',
  'major',
  'minor',
  'dorian',
  'phrygian',
  'mixolydian',
  'pentMajor',
  'pentMinor',
  'blues',
] as const;
export type ScaleId = (typeof SCALES)[number];
export const ARP_MODES = ['off', 'up', 'down', 'upDown', 'random', 'asPlayed'] as const;
export type ArpMode = (typeof ARP_MODES)[number];

/** Escala, acordes y arpegiador del modo KEYS (se guardan con el proyecto). */
export type KeysSettings = {
  scale: ScaleId;
  /** Tónica, 0–11 (C…B). */
  root: number;
  chord: 'off' | 'triad' | 'seventh';
  arp: { mode: ArpMode; rate: Rate; octaves: 1 | 2 | 3; gate: number; latch: boolean };
};

export function defaultKeys(): KeysSettings {
  return {
    scale: 'off',
    root: 0,
    chord: 'off',
    arp: { mode: 'off', rate: '1/16', octaves: 1, gate: 50, latch: false },
  };
}

export type EngineRef =
  | { type: 'empty' }
  | { type: 'drum'; model: DrumModelId; params: Record<string, number> }
  | { type: 'fm4'; params: Record<string, number> }
  | { type: 'subtract'; params: Record<string, number> }
  | { type: 'ladder'; params: Record<string, number> }
  | { type: 'sampler'; sampleId: string; params: Record<string, number> };

/**
 * Página MAIN propia (spec §3, §5.4): 8 ranuras con ids de parámetro, nunca índices.
 * `null` en una ranura = vacía (D-159).
 */
export type MainSlots = (string | null)[];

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
  strip: Strip;
  inserts: FxSlot[];
  duck: Duck | null;
  /** Nota MIDI en la que suena sin transponer (modo KEYS). */
  rootNote: number;
  /** MAIN propia; `null` = la MAIN del engine. */
  main: MainSlots | null;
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
  cond: Condition;
};

export type Pattern = {
  id: string;
  name: string;
  lengthTicks: number;
  events: NoteEvent[];
  /** Largo propio de cada sonido en pasos de 1/16 (1–128); null = el del pattern (polimetría). */
  soundLength: (number | null)[];
};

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
  duck: Duck | null;
};

export type Scene = { id: string; name: string; patternByGroup: (number | null)[] };

/** Preset propio: vive en IndexedDB, fuera del proyecto (spec §3, §10). */
export type UserPreset = {
  id: string;
  name: string;
  tags: string[];
  createdAt: number;
  engine: 'drum' | 'fm4' | 'subtract' | 'ladder';
  model?: DrumModelId;
  params: Record<string, number>;
  main: MainSlots | null;
};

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
  keys: KeysSettings;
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
    strip: { ...DEFAULT_STRIP },
    inserts: [],
    duck: null,
    rootNote: 60,
    main: null,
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
    duck: null,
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
    keys: defaultKeys(),
    currentPatterns: Array.from({ length: GROUP_COUNT }, () => null),
  };
}

export function createPattern(name = 'pattern', bars = 1): Pattern {
  return {
    id: newId(),
    name,
    lengthTicks: bars * TICKS_PER_BAR,
    events: [],
    soundLength: Array.from({ length: SOUNDS_PER_GROUP }, () => null),
  };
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
    cond: 'always',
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
