import { describe, expect, it } from 'vitest';
import { createDemoProject } from '../presets/demo';
import { dbDelete, dbGet } from './db';
import { importLegacyData } from './legacy';
import { loadLastProject, type ProjectRecord } from './projects';

/** Crea la base con el nombre anterior, como la dejaba la versión SEQ-O1 (schema v1). */
async function seedLegacy(record: ProjectRecord) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('seq-o1', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('projects', { keyPath: 'id' });
      req.result.createObjectStore('samples', { keyPath: 'id' });
      req.result.createObjectStore('meta');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const tx = db.transaction(['projects', 'meta'], 'readwrite');
  tx.objectStore('projects').put(record);
  tx.objectStore('meta').put(record.id, 'lastProject');
  await new Promise((r) => (tx.oncomplete = r));
  db.close();
}

describe('datos del nombre anterior', () => {
  it('copia la base y las preferencias de seq-o1 una sola vez', async () => {
    localStorage.removeItem('seq-01:legacy-imported');
    localStorage.removeItem('seq-01:settings');
    // Otros tests pueden haber dejado un último proyecto: el importador no lo pisa.
    await dbDelete('meta', 'lastProject');
    localStorage.setItem('seq-o1:settings', JSON.stringify({ countIn: false }));
    const old = JSON.parse(JSON.stringify(createDemoProject()));
    old.schemaVersion = 1;
    old.name = 'de antes';
    delete old.keys;
    await seedLegacy({ id: old.id, name: old.name, updatedAt: 1, data: old });

    expect(await importLegacyData()).toBeGreaterThanOrEqual(2);
    expect(localStorage.getItem('seq-01:settings')).toBe(JSON.stringify({ countIn: false }));
    expect((await dbGet<ProjectRecord>('projects', old.id))?.name).toBe('de antes');
    // Se abre migrado al schema actual.
    const p = await loadLastProject();
    expect(p?.name).toBe('de antes');
    expect(p?.keys.scale).toBe('off');
    // La segunda vez no hace nada.
    expect(await importLegacyData()).toBe(0);
  });
});
