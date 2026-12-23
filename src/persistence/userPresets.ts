/**
 * Presets propios (spec §10): biblioteca en IndexedDB, fuera de los proyectos, con
 * nombre, etiquetas, parámetros y MAIN. Se exportan e importan sueltos en
 * `.seq01preset.json`. Lo que se importa se valida igual que un link (punto de falla 43):
 * engine, modelo, ids y rangos de los parámetros, y la MAIN.
 */
import { create } from 'zustand';
import { isDrumModelId } from '../audio/engines/drums';
import { engineSchema } from '../audio/engines/schema';
import { clampParam } from '../audio/params';
import { PRODUCT_SLUG } from '../brand';
import {
  MAIN_SLOTS,
  newId,
  type EngineRef,
  type MainSlots,
  type UserPreset,
} from '../state/projectModel';
import { dbDelete, dbGetAll, dbPut } from './db';
import { ProjectFormatError } from './migrate';

export const PRESET_FORMAT = `${PRODUCT_SLUG}-preset`;
export const PRESET_EXTENSION = '.seq01preset.json';
const ENGINES = ['drum', 'fm4', 'subtract', 'ladder'] as const;

type PresetsState = { list: UserPreset[]; loaded: boolean };

/** Lo que está en IndexedDB, en memoria para el browser y la vista PANEL. */
export const useUserPresets = create<PresetsState>()(() => ({ list: [], loaded: false }));

export async function refreshUserPresets(): Promise<UserPreset[]> {
  let list: UserPreset[] = [];
  try {
    list = (await dbGetAll<UserPreset>('presets')).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    // Sin IndexedDB (modo privado estricto): la biblioteca queda vacía.
  }
  useUserPresets.setState({ list, loaded: true });
  return list;
}

export async function saveUserPreset(p: UserPreset): Promise<void> {
  await dbPut('presets', p);
  await refreshUserPresets();
}

export async function deleteUserPreset(id: string): Promise<void> {
  await dbDelete('presets', id);
  await refreshUserPresets();
}

const engineRef = (p: Pick<UserPreset, 'engine' | 'model' | 'params'>): EngineRef =>
  p.engine === 'drum'
    ? { type: 'drum', model: p.model!, params: p.params }
    : { type: p.engine, params: p.params };

/** Valida un preset que viene de afuera; devuelve uno nuevo (con id propio). */
export function validatePreset(raw: unknown): UserPreset {
  if (!raw || typeof raw !== 'object') throw new ProjectFormatError('No es un preset.');
  const r = raw as Record<string, unknown>;
  const engine = ENGINES.find((e) => e === r.engine);
  if (!engine) throw new ProjectFormatError('El preset es de un engine que no existe.');
  const model = typeof r.model === 'string' && isDrumModelId(r.model) ? r.model : undefined;
  if (engine === 'drum' && !model)
    throw new ProjectFormatError('El preset de drum no tiene modelo.');
  const schema = engineSchema(engineRef({ engine, model, params: {} })) ?? [];
  const byId = new Map(schema.map((s) => [s.id, s] as const));
  const params: Record<string, number> = {};
  const rp = r.params && typeof r.params === 'object' ? (r.params as Record<string, unknown>) : {};
  for (const [k, v] of Object.entries(rp).slice(0, 256)) {
    const spec = byId.get(k);
    if (spec && typeof v === 'number' && Number.isFinite(v)) params[k] = clampParam(spec, v);
  }
  let main: MainSlots | null = null;
  if (Array.isArray(r.main)) {
    const seen = new Set<string>();
    const slots = Array.from({ length: MAIN_SLOTS }, (_, i): string | null => {
      const id: unknown = (r.main as unknown[])[i];
      if (typeof id !== 'string' || !byId.has(id) || seen.has(id)) return null;
      seen.add(id);
      return id;
    });
    if (slots.some((x) => x !== null)) main = slots;
  }
  const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 32) : 'preset';
  const tags = (Array.isArray(r.tags) ? r.tags : [])
    .filter((t): t is string => typeof t === 'string')
    .map((t) => t.trim().slice(0, 16))
    .filter(Boolean)
    .slice(0, 8);
  return { id: newId(), name, tags, createdAt: Date.now(), engine, model, params, main };
}

/** El archivo `.seq01preset.json` de un preset. */
export function presetFile(p: UserPreset): string {
  const { id: _id, createdAt: _createdAt, ...rest } = p;
  return JSON.stringify({ format: PRESET_FORMAT, version: 1, preset: rest }, null, 2);
}

/** Lee un `.seq01preset.json` (validado). */
export function parsePresetFile(text: string): UserPreset {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ProjectFormatError('El archivo no es JSON válido.');
  }
  const f = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  if (f.format !== PRESET_FORMAT) throw new ProjectFormatError('No es un preset de este programa.');
  return validatePreset(f.preset);
}
