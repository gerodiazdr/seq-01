/**
 * Biblioteca de proyectos (Projects.dc.html): abrir, crear, duplicar, renombrar y
 * borrar, más el import/export de `.seq01.json` (sin samples) y `.seq01.zip` (con
 * samples).
 */
import type { Zippable } from 'fflate';
import { LEGACY_SLUG, PRODUCT_SLUG, PROJECT_EXTENSION } from '../brand';
import { createDefaultProject } from '../presets/defaultProject';
import { useProject } from '../state/project';
import { newId, type Project } from '../state/projectModel';
import { useTransport } from '../state/transport';
import { useUi } from '../state/ui';
import { dbDelete, dbGet, dbGetAll, dbPut } from './db';
import { migrateProject, ProjectFormatError } from './migrate';
import { saveNow, saveProject, type ProjectRecord } from './projects';
import { getSampleRecord, storeSample, type SampleRecord } from './samples';

export const PROJECT_FORMAT = `${PRODUCT_SLUG}-project`;
/** Formato con el nombre anterior de la app: se sigue aceptando al importar. */
const LEGACY_PROJECT_FORMAT = `${LEGACY_SLUG}-project`;

export function sampleIdsOf(p: Project): string[] {
  const ids = new Set<string>();
  for (const g of p.groups)
    for (const s of g.sounds) if (s.engine.type === 'sampler') ids.add(s.engine.sampleId);
  return [...ids];
}

export type ProjectSummary = {
  id: string;
  name: string;
  bpm: number;
  scenes: number;
  samples: number;
  sampleBytes: number;
  updatedAt: number;
};

export type StorageSummary = { projectBytes: number; sampleBytes: number };

/** Proyectos por fecha (el más reciente primero) y lo que ocupa cada cosa. */
export async function libraryOverview(): Promise<{
  projects: ProjectSummary[];
  storage: StorageSummary;
}> {
  const [records, samples] = await Promise.all([
    dbGetAll<ProjectRecord>('projects'),
    dbGetAll<SampleRecord>('samples'),
  ]);
  const sizeOf = new Map(samples.map((s) => [s.id, s.size] as const));
  const projects = records
    .map((r) => {
      const ids = sampleIdsOf(r.data);
      return {
        id: r.id,
        name: r.name,
        bpm: r.data.bpm,
        scenes: r.data.scenes?.length ?? 0,
        samples: ids.length,
        sampleBytes: ids.reduce((n, id) => n + (sizeOf.get(id) ?? 0), 0),
        updatedAt: r.updatedAt,
      };
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
  return {
    projects,
    storage: {
      projectBytes: records.reduce((n, r) => n + JSON.stringify(r.data).length, 0),
      sampleBytes: samples.reduce((n, s) => n + s.size, 0),
    },
  };
}

/** Pone un proyecto en el dispositivo: para el transporte y limpia la selección. */
function mount(p: Project): void {
  const t = useTransport.getState();
  if (t.rec !== 'off') t.setRec('off');
  t.stop();
  t.clearQueue();
  t.setSongPos(null);
  useProject.getState().replace(p);
  const ui = useUi.getState();
  ui.setScene(0);
  ui.selectStep(null);
  ui.setFxTarget(null);
  ui.setSeqPage(0);
}

async function loadRecord(id: string): Promise<ProjectRecord> {
  const rec = await dbGet<ProjectRecord>('projects', id);
  if (!rec) throw new Error('El proyecto ya no existe.');
  return rec;
}

export async function openProject(id: string): Promise<void> {
  await saveNow();
  const rec = await loadRecord(id);
  const p = migrateProject(rec.data);
  mount(p);
  await saveProject(p);
}

/** Proyecto nuevo con los kits de fábrica y sin patterns. */
export async function newProject(): Promise<void> {
  await saveNow();
  const p = createDefaultProject();
  const names = new Set((await dbGetAll<ProjectRecord>('projects')).map((r) => r.name));
  let n = 1;
  while (names.has(n === 1 ? 'sin título' : `sin título ${n}`)) n++;
  p.name = n === 1 ? 'sin título' : `sin título ${n}`;
  mount(p);
  await saveProject(p);
}

export async function duplicateProject(id: string): Promise<string> {
  if (id === useProject.getState().project.id) await saveNow();
  const rec = await loadRecord(id);
  const copy: Project = { ...structuredClone(rec.data), id: newId(), name: `${rec.name} copia` };
  await dbPut('projects', {
    id: copy.id,
    name: copy.name,
    updatedAt: Date.now(),
    data: copy,
  } satisfies ProjectRecord);
  return copy.id;
}

export async function renameProject(id: string, name: string): Promise<void> {
  const clean = name.trim().slice(0, 48);
  if (!clean) return;
  if (id === useProject.getState().project.id) {
    useProject.getState().update((d) => void (d.name = clean), { history: false });
    await saveNow();
    return;
  }
  const rec = await loadRecord(id);
  rec.data.name = clean;
  await dbPut('projects', { ...rec, name: clean, updatedAt: Date.now() });
}

/** Samples que quedarían sin dueño si se borra `id`. */
export async function orphansOf(id: string): Promise<{ count: number; bytes: number }> {
  const records = await dbGetAll<ProjectRecord>('projects');
  const target = records.find((r) => r.id === id);
  if (!target) return { count: 0, bytes: 0 };
  const used = new Set(records.filter((r) => r.id !== id).flatMap((r) => sampleIdsOf(r.data)));
  if (id !== useProject.getState().project.id)
    for (const s of sampleIdsOf(useProject.getState().project)) used.add(s);
  const mine = sampleIdsOf(target.data).filter((s) => !used.has(s));
  const sizes = await Promise.all(mine.map(async (s) => (await getSampleRecord(s))?.size ?? 0));
  return { count: mine.length, bytes: sizes.reduce((a, b) => a + b, 0) };
}

/** Borra el proyecto y los samples que solo usaba él. El abierto no se puede borrar. */
export async function deleteProject(id: string): Promise<void> {
  if (id === useProject.getState().project.id)
    throw new Error('No se puede borrar el proyecto abierto.');
  const records = await dbGetAll<ProjectRecord>('projects');
  const target = records.find((r) => r.id === id);
  if (!target) return;
  const used = new Set(
    [
      ...records.filter((r) => r.id !== id).map((r) => r.data),
      useProject.getState().project,
    ].flatMap(sampleIdsOf),
  );
  await dbDelete('projects', id);
  for (const s of sampleIdsOf(target.data)) if (!used.has(s)) await dbDelete('samples', s);
}

// ── Archivos ─────────────────────────────────────────────────────────────────

type ProjectFile = { format: string; version: 1; project: Project };
type SampleManifest = { id: string; name: string; type: string; file: string }[];

const extOf = (name: string, type: string) =>
  name.match(/\.[a-z0-9]{2,5}$/i)?.[0].toLowerCase() ?? (type.includes('mpeg') ? '.mp3' : '.wav');

/**
 * Exporta un proyecto: `.seq01.zip` si usa samples (van adentro), si no `.seq01.json`.
 * Los samples que falten en este navegador se omiten (y se avisa).
 */
export async function exportProject(
  id: string,
): Promise<{ blob: Blob; fileName: string; missing: number }> {
  if (id === useProject.getState().project.id) await saveNow();
  const rec = await loadRecord(id);
  const p = migrateProject(rec.data);
  const json = JSON.stringify(
    { format: PROJECT_FORMAT, version: 1, project: p } satisfies ProjectFile,
    null,
    2,
  );
  const base = (p.name.trim() || 'proyecto').replace(/[\\/:*?"<>|]/g, '-');
  const ids = sampleIdsOf(p);
  if (!ids.length) {
    return {
      blob: new Blob([json], { type: 'application/json' }),
      fileName: `${base}${PROJECT_EXTENSION}.json`,
      missing: 0,
    };
  }
  const { strToU8, zipSync } = await import('fflate');
  const files: Zippable = { 'project.json': [strToU8(json), { level: 6 }] };
  const manifest: SampleManifest = [];
  let missing = 0;
  for (const sid of ids) {
    const s = await getSampleRecord(sid);
    if (!s) {
      missing++;
      continue;
    }
    const file = `samples/${sid}${extOf(s.name, s.type)}`;
    files[file] = [new Uint8Array(s.data), { level: 0 }];
    manifest.push({ id: sid, name: s.name, type: s.type, file });
  }
  files['samples.json'] = [strToU8(JSON.stringify(manifest, null, 2)), { level: 6 }];
  const zipped = zipSync(files);
  return {
    blob: new Blob([zipped as Uint8Array<ArrayBuffer>], { type: 'application/zip' }),
    fileName: `${base}${PROJECT_EXTENSION}.zip`,
    missing,
  };
}

function readProjectJson(text: string): Project {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ProjectFormatError('El archivo no es JSON válido.');
  }
  const f = data as Partial<ProjectFile> & { groups?: unknown };
  if (f && (f.format === PROJECT_FORMAT || f.format === LEGACY_PROJECT_FORMAT))
    return migrateProject(f.project);
  if (f && Array.isArray(f.groups)) return migrateProject(f);
  throw new ProjectFormatError('No es un proyecto de este programa.');
}

/** Guarda un proyecto que llegó por link como uno nuevo (nunca pisa el abierto) y lo abre. */
export async function openSharedProject(p: Project): Promise<void> {
  const copy: Project = { ...p, id: newId() };
  await dbPut('projects', {
    id: copy.id,
    name: copy.name,
    updatedAt: Date.now(),
    data: copy,
  } satisfies ProjectRecord);
  await openProject(copy.id);
}

/** Proyecto guardado (el abierto, al día) para armar su link. */
export async function projectForShare(id: string): Promise<Project> {
  if (id === useProject.getState().project.id) return useProject.getState().project;
  return migrateProject((await loadRecord(id)).data);
}

/**
 * Importa un `.seq01.json` o `.seq01.zip` como proyecto nuevo (con id propio, así
 * nunca pisa uno existente). Devuelve su id; no lo abre.
 */
export async function importProject(
  file: File,
): Promise<{ id: string; name: string; samples: number }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  let p: Project;
  let samples = 0;
  if (isZip) {
    const { strFromU8, unzipSync } = await import('fflate');
    let entries: Record<string, Uint8Array>;
    try {
      entries = unzipSync(bytes);
    } catch {
      throw new ProjectFormatError('El .zip está dañado.');
    }
    const pj = entries['project.json'];
    if (!pj) throw new ProjectFormatError('Al .zip le falta project.json.');
    p = readProjectJson(strFromU8(pj));
    const manifest: SampleManifest = entries['samples.json']
      ? (JSON.parse(strFromU8(entries['samples.json'])) as SampleManifest)
      : [];
    // El id de un sample es el hash de sus bytes: si no coincide, se corrigen las referencias.
    const remap = new Map<string, string>();
    for (const m of manifest) {
      const data = entries[m.file];
      if (!data) continue;
      const ab = data.slice().buffer as ArrayBuffer;
      const id = await storeSample(m.name, m.type, ab);
      if (id !== m.id) remap.set(m.id, id);
      samples++;
    }
    for (const g of p.groups)
      for (const s of g.sounds)
        if (s.engine.type === 'sampler' && remap.has(s.engine.sampleId))
          s.engine.sampleId = remap.get(s.engine.sampleId)!;
  } else {
    p = readProjectJson(new TextDecoder().decode(bytes));
  }
  p.id = newId();
  await dbPut('projects', {
    id: p.id,
    name: p.name,
    updatedAt: Date.now(),
    data: p,
  } satisfies ProjectRecord);
  return { id: p.id, name: p.name, samples };
}
