/**
 * Link para compartir (spec §10): el proyecto sin samples, en un formato compacto,
 * comprimido con fflate y en base64url dentro del hash (`#p=…`).
 *
 * Compacto: sin ids, los eventos como tuplas, los campos que valen lo de fábrica no se
 * escriben y los parámetros solo cuando difieren del preset o kit del que salió el sonido
 * (se busca por nombre). Lo que llega por la URL no es confiable: se descomprime con tope,
 * se expande y pasa por `migrateProject`, que lo reconstruye campo por campo (punto 36).
 */
import { getDrumModel, isDrumModelId, resolveDrumParams } from '../audio/engines/drums';
import { FM4_PARAMS } from '../audio/engines/fm4/params';
import { SUBTRACT_PARAMS } from '../audio/engines/subtract/params';
import { PRODUCT_SLUG } from '../brand';
import { FM4_PRESETS } from '../presets/fm4';
import { KIT_BOOM, KIT_EXTRAS, KIT_PUNCH } from '../presets/kits';
import { SUBTRACT_PRESETS } from '../presets/subtract';
import {
  mainSlots,
  soundFromFm4,
  soundFromKit,
  soundFromLadder,
  soundFromSubtract,
} from '../presets/defaultProject';
import { LADDER_PRESETS } from '../presets/ladder';
import { LADDER_PARAMS } from '../audio/engines/ladder/params';
import { TICKS_PER_BAR } from '../audio/scheduler/timing';
import {
  CONDITIONS,
  DEFAULT_STRIP,
  newId,
  PROJECT_SCHEMA_VERSION,
  type EngineRef,
  type FxSlot,
  type MainSlots,
  type NoteEvent,
  type Pattern,
  type Project,
  type Sound,
} from '../state/projectModel';
import { migrateProject, ProjectFormatError } from './migrate';

export const SHARE_PREFIX = '#p=';
export const SHARE_FORMAT = `${PRODUCT_SLUG}-share`;
/** Tope del link (spec §10: ~8 KB); si pasa, se ofrece el `.seq01.json`. */
export const MAX_SHARE_CHARS = 8192;
/** Tope de lo que se acepta al abrir (el doble, por si otra versión arma links más largos). */
const MAX_INCOMING_CHARS = MAX_SHARE_CHARS * 2;
/** Tope descomprimido: un link no puede inflarse a más de esto (zip bomb). */
const MAX_INFLATED = 1 << 20;

type Raw = Record<string, unknown>;

const round = (v: number) => Math.round(v * 1e4) / 1e4;

/** Parámetros de fábrica del sonido (el preset o kit del mismo nombre), o los del modelo. */
function baseParams(e: EngineRef, name: string): Record<string, number> {
  if (e.type === 'drum') {
    for (const kit of [KIT_BOOM, KIT_PUNCH, KIT_EXTRAS]) {
      const k = kit.sounds.find((x) => x.name === name && x.model === e.model);
      if (k) {
        const s = soundFromKit(k);
        return s.engine.type === 'drum' ? { ...s.engine.params } : {};
      }
    }
    return { ...resolveDrumParams(getDrumModel(e.model)) };
  }
  if (e.type === 'fm4') {
    const pr = FM4_PRESETS.find((x) => x.name === name);
    if (pr) {
      const s = soundFromFm4(pr);
      return s.engine.type === 'fm4' ? { ...s.engine.params } : {};
    }
    return Object.fromEntries(FM4_PARAMS.map((s) => [s.id, s.default]));
  }
  if (e.type === 'subtract') {
    const pr = SUBTRACT_PRESETS.find((x) => x.name === name);
    if (pr) {
      const s = soundFromSubtract(pr);
      return s.engine.type === 'subtract' ? { ...s.engine.params } : {};
    }
    return Object.fromEntries(SUBTRACT_PARAMS.map((s) => [s.id, s.default]));
  }
  if (e.type === 'ladder') {
    const pr = LADDER_PRESETS.find((x) => x.name === name);
    if (pr) {
      const s = soundFromLadder(pr);
      return s.engine.type === 'ladder' ? { ...s.engine.params } : {};
    }
    return Object.fromEntries(LADDER_PARAMS.map((s) => [s.id, s.default]));
  }
  return {};
}

/** MAIN de fábrica del sonido: la del preset del mismo nombre (solo LADDER trae una). */
function baseMain(e: EngineRef, name: string): MainSlots | null {
  if (e.type !== 'ladder') return null;
  const pr = LADDER_PRESETS.find((x) => x.name === name);
  return pr ? mainSlots(pr.main) : null;
}

const sameMain = (a: MainSlots | null, b: MainSlots | null) =>
  a === b || (!!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]));

const sameNum = (a: unknown, b: unknown) =>
  typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9;

function slimParams(params: Record<string, number>, base: Record<string, number>) {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(params)) if (!sameNum(v, base[k])) out[k] = round(v);
  return Object.keys(out).length ? out : undefined;
}

const usedSlots = (slots: readonly FxSlot[]) =>
  slots.some((s) => s.type !== 'empty') ? slots : undefined;

/** Campos simples del sonido con su valor de fábrica: si coinciden, no se escriben. */
const SOUND_FIELDS = {
  level: 0,
  pan: 0,
  mute: false,
  solo: false,
  chokeGroup: null,
  sendA: 0,
  sendB: 0,
  rootNote: 60,
} as const;

function slimSound(s: Sound): Raw | 0 {
  const e = s.engine;
  if (e.type === 'empty' || e.type === 'sampler') return 0;
  const o: Raw = { t: e.type };
  if (e.type === 'drum') o.m = e.model;
  if (s.name) o.n = s.name;
  const p = slimParams(e.params, baseParams(e, s.name));
  if (p) o.p = p;
  for (const [k, def] of Object.entries(SOUND_FIELDS)) {
    const v = s[k as keyof typeof SOUND_FIELDS];
    if (v !== def) o[k] = typeof v === 'number' ? round(v) : v;
  }
  const st = s.strip;
  if (
    st.filter !== DEFAULT_STRIP.filter ||
    st.reso !== DEFAULT_STRIP.reso ||
    st.drive !== DEFAULT_STRIP.drive
  )
    o.strip = st;
  const ins = usedSlots(s.inserts);
  if (ins) o.inserts = ins;
  if (s.duck) o.duck = s.duck;
  // La MAIN va solo si no es la del preset (`null` explícito si se borró).
  if (!sameMain(s.main, baseMain(e, s.name))) o.main = s.main;
  return o;
}

function expandSound(o: unknown): Raw {
  if (!o || typeof o !== 'object') return {};
  const c = o as Raw;
  const type =
    c.t === 'drum' || c.t === 'fm4' || c.t === 'subtract' || c.t === 'ladder' ? c.t : null;
  if (!type) return {};
  const name = typeof c.n === 'string' ? c.n : '';
  const model = typeof c.m === 'string' && isDrumModelId(c.m) ? c.m : null;
  if (type === 'drum' && !model) return {};
  const engine: EngineRef =
    type === 'drum' ? { type, model: model!, params: {} } : { type, params: {} };
  const p = c.p && typeof c.p === 'object' ? (c.p as Record<string, unknown>) : {};
  const params: Record<string, unknown> = { ...baseParams(engine, name) };
  // Solo claves y números: `migrateProject` vuelve a filtrar todo igual.
  for (const [k, v] of Object.entries(p).slice(0, 128)) if (typeof v === 'number') params[k] = v;
  const out: Raw = { name, engine: { ...engine, params }, main: baseMain(engine, name) };
  for (const k of [...Object.keys(SOUND_FIELDS), 'strip', 'inserts', 'duck', 'main'])
    if (k in c) out[k] = c[k];
  return out;
}

/** Evento como tupla `[sound, tick, largo, nota, vel, prob, ratchet, cond]`, sin la cola de defaults. */
function slimEvent(e: NoteEvent): number[] {
  const t = [
    e.sound,
    e.tick,
    round(e.lengthTicks),
    e.note,
    e.velocity,
    e.probability,
    e.ratchet,
    CONDITIONS.indexOf(e.cond),
  ];
  const defaults = [null, null, null, null, null, 100, 1, 0];
  while (t.length > 5 && t[t.length - 1] === defaults[t.length - 1]) t.pop();
  return t;
}

function expandEvent(a: unknown): Raw | null {
  if (!Array.isArray(a) || a.length < 5) return null;
  const [sound, tick, lengthTicks, note, velocity, probability, ratchet, cond] = a as unknown[];
  return {
    sound,
    tick,
    lengthTicks,
    note,
    velocity,
    probability: probability ?? 100,
    ratchet: ratchet ?? 1,
    cond: typeof cond === 'number' ? CONDITIONS[cond] : 'always',
  };
}

function slimPattern(p: Pattern | null): Raw | 0 {
  if (!p) return 0;
  const o: Raw = { n: p.name, b: p.lengthTicks / TICKS_PER_BAR, e: p.events.map(slimEvent) };
  if (p.soundLength.some((x) => x !== null)) o.sl = p.soundLength;
  return o;
}

function expandPattern(o: unknown): Raw | null {
  if (!o || typeof o !== 'object') return null;
  const c = o as Raw;
  const events = Array.isArray(c.e) ? c.e.slice(0, 4096).map(expandEvent).filter(Boolean) : [];
  return {
    name: c.n,
    lengthTicks: (typeof c.b === 'number' ? c.b : 1) * TICKS_PER_BAR,
    events,
    soundLength: c.sl,
  };
}

/** Saca los ceros del final (pads o slots vacíos). */
function trim<T>(a: (T | 0)[]): (T | 0)[] {
  const out = [...a];
  while (out.length && out[out.length - 1] === 0) out.pop();
  return out;
}

/** Proyecto compacto (sin samples) y cuántos pads con sample quedaron vacíos. */
export function compactProject(p: Project): { data: Raw; emptied: number } {
  let emptied = 0;
  const sceneIndex = new Map(p.scenes.map((s, i) => [s.id, i] as const));
  const groups = p.groups.map((g) => {
    emptied += g.sounds.filter((s) => s.engine.type === 'sampler').length;
    const o: Raw = {
      n: g.name,
      s: trim(g.sounds.map(slimSound)),
      p: trim(g.patterns.map(slimPattern)),
    };
    if (g.level !== 0) o.level = round(g.level);
    if (g.pan !== 0) o.pan = round(g.pan);
    if (g.mute) o.mute = true;
    if (g.solo) o.solo = true;
    const ins = usedSlots(g.inserts);
    if (ins) o.inserts = ins;
    if (g.duck) o.duck = g.duck;
    return o;
  });
  const data: Raw = {
    n: p.name,
    bpm: round(p.bpm),
    sw: round(p.swing),
    g: groups,
    sc: p.scenes.map((s) => ({ n: s.name, m: s.patternByGroup })),
    so: p.song.flatMap((e) =>
      sceneIndex.has(e.sceneId) ? [[sceneIndex.get(e.sceneId)!, e.repeats]] : [],
    ),
    cur: p.currentPatterns,
    ma: p.master,
    k: p.keys,
  };
  return { data, emptied };
}

/** Vuelve del formato compacto a uno que `migrateProject` entiende (y valida). */
export function expandProject(d: unknown): Project {
  if (!d || typeof d !== 'object') throw new ProjectFormatError('El link no tiene un proyecto.');
  const c = d as Raw;
  const scenes = (Array.isArray(c.sc) ? c.sc : []).slice(0, 64).map((s) => {
    const x = (s && typeof s === 'object' ? s : {}) as Raw;
    return { id: newId(), name: x.n, patternByGroup: x.m };
  });
  const groups = (Array.isArray(c.g) ? c.g : []).slice(0, 8).map((g) => {
    const x = (g && typeof g === 'object' ? g : {}) as Raw;
    return {
      name: x.n,
      level: x.level,
      pan: x.pan,
      mute: x.mute,
      solo: x.solo,
      inserts: x.inserts,
      duck: x.duck,
      sounds: (Array.isArray(x.s) ? x.s : []).slice(0, 16).map(expandSound),
      patterns: (Array.isArray(x.p) ? x.p : []).slice(0, 16).map(expandPattern),
    };
  });
  const song = (Array.isArray(c.so) ? c.so : []).slice(0, 256).flatMap((e) => {
    if (!Array.isArray(e)) return [];
    const scene = scenes[e[0] as number];
    return scene ? [{ sceneId: scene.id, repeats: e[1] }] : [];
  });
  return migrateProject({
    schemaVersion: PROJECT_SCHEMA_VERSION,
    name: c.n,
    bpm: c.bpm,
    swing: c.sw,
    groups,
    scenes,
    song,
    currentPatterns: c.cur,
    master: c.ma,
    keys: c.k,
  });
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export type ShareLink =
  | { ok: true; hash: string; chars: number; emptied: number }
  | { ok: false; chars: number; emptied: number };

/** Arma el `#p=…` del proyecto; si pasa de ~8 KB devuelve `ok: false` (va el archivo). */
export async function encodeShare(p: Project): Promise<ShareLink> {
  const { deflateSync, strToU8 } = await import('fflate');
  const { data, emptied } = compactProject(p);
  const json = JSON.stringify({ f: SHARE_FORMAT, v: 1, e: emptied, p: data });
  const payload = toBase64Url(deflateSync(strToU8(json), { level: 9 }));
  const hash = SHARE_PREFIX + payload;
  return hash.length <= MAX_SHARE_CHARS
    ? { ok: true, hash, chars: hash.length, emptied }
    : { ok: false, chars: hash.length, emptied };
}

export type SharedProject = { project: Project; emptied: number };

/** Lee un `#p=…`: base64url → inflate con tope → JSON → proyecto validado y migrado. */
export async function decodeShare(hash: string): Promise<SharedProject> {
  if (!hash.startsWith(SHARE_PREFIX)) throw new ProjectFormatError('No es un link de proyecto.');
  const payload = hash.slice(SHARE_PREFIX.length);
  if (payload.length > MAX_INCOMING_CHARS)
    throw new ProjectFormatError('El link es demasiado largo.');
  if (!/^[A-Za-z0-9_-]+$/.test(payload)) throw new ProjectFormatError('El link está dañado.');
  const { Inflate, strFromU8 } = await import('fflate');
  const parts: Uint8Array[] = [];
  let total = 0;
  let failed = false;
  const inflate = new Inflate((chunk) => {
    total += chunk.length;
    if (total > MAX_INFLATED) failed = true;
    else parts.push(chunk);
  });
  try {
    inflate.push(fromBase64Url(payload), true);
  } catch {
    throw new ProjectFormatError('El link está dañado.');
  }
  if (failed) throw new ProjectFormatError('El link es demasiado grande.');
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    bytes.set(p, at);
    at += p.length;
  }
  let data: unknown;
  try {
    data = JSON.parse(strFromU8(bytes));
  } catch {
    throw new ProjectFormatError('El link está dañado.');
  }
  const env = (data && typeof data === 'object' ? data : {}) as Raw;
  if (env.f !== SHARE_FORMAT || env.v !== 1)
    throw new ProjectFormatError('No es un link de este programa.');
  const project = expandProject(env.p);
  const emptied = typeof env.e === 'number' ? Math.max(0, Math.min(128, Math.round(env.e))) : 0;
  return { project, emptied };
}
