/** Samples en IndexedDB (punto de falla 22): el blob y su hash; el proyecto los referencia por id. */
import { dbGet, dbPut } from './db';

export type SampleRecord = {
  id: string;
  name: string;
  type: string;
  size: number;
  data: ArrayBuffer;
  addedAt: number;
};

/** SHA-256 en hex: el mismo archivo arrastrado dos veces se guarda una sola. */
export async function sampleHash(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function storeSample(name: string, type: string, bytes: ArrayBuffer): Promise<string> {
  const id = await sampleHash(bytes);
  if (!(await dbGet<SampleRecord>('samples', id))) {
    await dbPut('samples', {
      id,
      name,
      type,
      size: bytes.byteLength,
      data: bytes,
      addedAt: Date.now(),
    } satisfies SampleRecord);
  }
  return id;
}

export function getSampleRecord(id: string): Promise<SampleRecord | undefined> {
  return dbGet<SampleRecord>('samples', id);
}
