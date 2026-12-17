/** Guardar y abrir proyectos en IndexedDB, con autosave. */
import { create } from 'zustand';
import { useProject } from '../state/project';
import type { Project } from '../state/projectModel';
import { dbGet, dbGetAll, dbPut, dbDelete } from './db';
import { migrateProject } from './migrate';

export type ProjectRecord = { id: string; name: string; updatedAt: number; data: Project };
export type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

type PersistenceState = { status: SaveStatus; savedAt: number | null; error: string | null };

export const usePersistence = create<PersistenceState>()(() => ({
  status: 'idle',
  savedAt: null,
  error: null,
}));

const LAST_KEY = 'lastProject';
export const AUTOSAVE_MS = 1000;

export async function saveProject(p: Project): Promise<void> {
  usePersistence.setState({ status: 'saving' });
  try {
    const record: ProjectRecord = { id: p.id, name: p.name, updatedAt: Date.now(), data: p };
    await dbPut('projects', record);
    await dbPut('meta', p.id, LAST_KEY);
    usePersistence.setState({ status: 'saved', savedAt: record.updatedAt, error: null });
  } catch (e) {
    usePersistence.setState({ status: 'error', error: e instanceof Error ? e.message : String(e) });
  }
}

export function saveNow(): Promise<void> {
  return saveProject(useProject.getState().project);
}

export async function loadProject(id: string): Promise<Project | null> {
  const rec = await dbGet<ProjectRecord>('projects', id);
  return rec ? migrateProject(rec.data) : null;
}

/** El último proyecto abierto, o null si no hay nada guardado (o falla IndexedDB). */
export async function loadLastProject(): Promise<Project | null> {
  try {
    const id = await dbGet<string>('meta', LAST_KEY);
    return id ? await loadProject(id) : null;
  } catch {
    return null;
  }
}

export async function listProjects(): Promise<Omit<ProjectRecord, 'data'>[]> {
  const all = await dbGetAll<ProjectRecord>('projects');
  return all
    .map(({ id, name, updatedAt }) => ({ id, name, updatedAt }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteProject(id: string): Promise<void> {
  await dbDelete('projects', id);
}

/** Guarda solo, con debounce de ~1 s, cada vez que cambia el proyecto. */
export function startAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const unsub = useProject.subscribe((s, prev) => {
    if (s.project === prev.project) return;
    usePersistence.setState({ status: 'dirty' });
    clearTimeout(timer);
    timer = setTimeout(() => void saveProject(useProject.getState().project), AUTOSAVE_MS);
  });
  const flush = () => {
    if (usePersistence.getState().status === 'dirty') void saveNow();
  };
  window.addEventListener('pagehide', flush);
  return () => {
    unsub();
    clearTimeout(timer);
    window.removeEventListener('pagehide', flush);
  };
}
