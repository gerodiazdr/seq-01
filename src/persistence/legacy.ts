/**
 * La app se llamó SEQ-O1 (slug `seq-o1`). La primera vez que abre con el nombre nuevo,
 * copia lo que había guardado con el anterior: la base de IndexedDB (proyectos,
 * samples y meta) y las preferencias de localStorage. No borra nada del nombre viejo.
 */
import { LEGACY_SLUG, PRODUCT_SLUG } from '../brand';
import { openDb, type StoreName } from './db';

const FLAG = `${PRODUCT_SLUG}:legacy-imported`;
const STORES: StoreName[] = ['projects', 'samples', 'meta'];

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Error de IndexedDB'));
  });
}

function copyLocalStorage(): void {
  for (const key of ['settings', 'keymap']) {
    const old = localStorage.getItem(`${LEGACY_SLUG}:${key}`);
    if (old !== null && localStorage.getItem(`${PRODUCT_SLUG}:${key}`) === null)
      localStorage.setItem(`${PRODUCT_SLUG}:${key}`, old);
  }
}

/** Abre la base vieja solo si existe (sin `databases()`, la abre y la borra si estaba vacía). */
async function openLegacy(): Promise<IDBDatabase | null> {
  const list = await indexedDB.databases?.().catch(() => undefined);
  if (list && !list.some((d) => d.name === LEGACY_SLUG)) return null;
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(LEGACY_SLUG);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('No se pudo abrir la base anterior'));
  });
  if (db.objectStoreNames.length === 0) {
    db.close();
    indexedDB.deleteDatabase(LEGACY_SLUG);
    return null;
  }
  return db;
}

/** Devuelve cuántos registros copió (0 si ya se había hecho o no había nada). */
export async function importLegacyData(): Promise<number> {
  try {
    if (localStorage.getItem(FLAG)) return 0;
    copyLocalStorage();
  } catch {
    // Sin localStorage: se intenta igual con IndexedDB.
  }
  let copied = 0;
  try {
    if (typeof indexedDB === 'undefined') return 0;
    const old = await openLegacy();
    if (old) {
      const db = await openDb();
      for (const store of STORES) {
        if (!old.objectStoreNames.contains(store)) continue;
        const tx = old.transaction(store);
        const src = tx.objectStore(store);
        const [keys, values] = await Promise.all([wrap(src.getAllKeys()), wrap(src.getAll())]);
        for (let i = 0; i < keys.length; i++) {
          const dst = db.transaction(store, 'readwrite').objectStore(store);
          if ((await wrap(dst.count(keys[i]!))) > 0) continue;
          const put = db.transaction(store, 'readwrite').objectStore(store);
          // `projects` y `samples` tienen la clave adentro (keyPath); `meta`, afuera.
          await wrap(put.keyPath ? put.put(values[i]) : put.put(values[i], keys[i]));
          copied++;
        }
      }
      old.close();
    }
    localStorage.setItem(FLAG, String(Date.now()));
  } catch {
    // Si algo falla, se vuelve a intentar en la próxima apertura.
  }
  return copied;
}
