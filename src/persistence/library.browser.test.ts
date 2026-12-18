import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoProject } from '../presets/demo';
import { useProject } from '../state/project';
import { dbGet, dbGetAll } from './db';
import {
  deleteProject,
  duplicateProject,
  exportProject,
  importProject,
  libraryOverview,
  newProject,
  openProject,
  orphansOf,
  renameProject,
} from './library';
import { saveProject, type ProjectRecord } from './projects';
import { storeSample } from './samples';

/** WAV mínimo (8 muestras) para tener un sample con bytes reales. */
function tinyWav(seed: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + 16);
  const v = new DataView(buf);
  const s = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF');
  v.setUint32(4, 52, true);
  s(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 16000, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  s(36, 'data');
  v.setUint32(40, 16, true);
  for (let i = 0; i < 8; i++) v.setInt16(44 + i * 2, (seed * 1000 + i * 37) % 30000, true);
  return buf;
}

async function withSample(name: string, seed: number) {
  const p = createDemoProject();
  p.name = name;
  const id = await storeSample(`${name}.wav`, 'audio/wav', tinyWav(seed));
  p.groups[5]!.sounds[0]!.engine = { type: 'sampler', sampleId: id, params: {} };
  await saveProject(p);
  return { p, id };
}

describe('biblioteca de proyectos', () => {
  beforeEach(async () => {
    const open = createDemoProject();
    open.name = 'abierto';
    useProject.getState().replace(open);
    await saveProject(open);
  });

  it('exporta .zip con samples y lo importa como proyecto nuevo', async () => {
    const { p, id } = await withSample('con sample', 1);
    const out = await exportProject(p.id);
    expect(out.fileName).toBe('con sample.seqo1.zip');
    expect(out.missing).toBe(0);
    const file = new File([out.blob], out.fileName);
    const r = await importProject(file);
    expect(r.id).not.toBe(p.id);
    expect(r.samples).toBe(1);
    const back = await dbGet<ProjectRecord>('projects', r.id);
    expect(back?.data.groups[5]!.sounds[0]!.engine).toEqual({
      type: 'sampler',
      sampleId: id,
      params: {},
    });
    expect(back?.data.song).toEqual(p.song);
  });

  it('sin samples exporta .json; un archivo ajeno da un error claro', async () => {
    const out = await exportProject(useProject.getState().project.id);
    expect(out.fileName).toBe('abierto.seqo1.json');
    const r = await importProject(new File([out.blob], out.fileName));
    expect(r.name).toBe('abierto');
    await expect(importProject(new File(['{"hola":1}'], 'x.json'))).rejects.toThrow(
      /No es un proyecto/,
    );
    await expect(importProject(new File(['nada'], 'x.json'))).rejects.toThrow(/JSON/);
  });

  it('duplicar, renombrar, abrir y crear', async () => {
    const { p } = await withSample('original', 2);
    const copy = await duplicateProject(p.id);
    expect((await dbGet<ProjectRecord>('projects', copy))?.name).toBe('original copia');
    await renameProject(copy, '  segunda versión ');
    expect((await dbGet<ProjectRecord>('projects', copy))?.data.name).toBe('segunda versión');
    await openProject(copy);
    expect(useProject.getState().project.name).toBe('segunda versión');
    await renameProject(copy, 'en vivo');
    expect(useProject.getState().project.name).toBe('en vivo');
    await newProject();
    expect(useProject.getState().project.name).toMatch(/^sin título/);
    expect(useProject.getState().project.groups[1]!.patterns.every((x) => !x)).toBe(true);
  });

  it('borrar se lleva solo los samples que no usa otro proyecto', async () => {
    const a = await withSample('a', 3);
    const b = await withSample('b', 4);
    const shared = await duplicateProject(b.p.id); // usa el mismo sample que b
    expect(await orphansOf(a.p.id)).toMatchObject({ count: 1 });
    expect(await orphansOf(b.p.id)).toMatchObject({ count: 0 });
    await deleteProject(a.p.id);
    await deleteProject(b.p.id);
    const ids = (await dbGetAll<{ id: string }>('samples')).map((s) => s.id);
    expect(ids).not.toContain(a.id);
    expect(ids).toContain(b.id);
    await expect(deleteProject(useProject.getState().project.id)).rejects.toThrow(/abierto/);
    const { projects, storage } = await libraryOverview();
    const row = projects.find((x) => x.id === shared)!;
    expect(row).toMatchObject({ samples: 1, scenes: 3, bpm: 124 });
    expect(storage.sampleBytes).toBeGreaterThan(0);
  });
});
