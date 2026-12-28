// Images enregistrées par Home S3W, hors du document : une base IndexedDB, une entrée par empreinte.

import { assetRef, isAssetRef, isDataImage } from '../domain/assets';

const DATABASE = 'seuil';
const STORE = 'assets';
/** Une image plus utilisée est gardée un jour : une annulation, ou un autre onglet, peut encore la rappeler. */
const GRACE_PERIOD = 24 * 60 * 60 * 1000;

interface Entry {
  content: string;
  /** Dernière fois où l'image a été enregistrée ou vue utilisée (ms). */
  usedAt: number;
}

let database: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    database = null; // un échec passager ne doit pas condamner la page
    throw error;
  });
  return database;
}

/** Exécute work dans une transaction ; résolu quand elle est écrite pour de bon. */
async function transaction<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request ? request.result : undefined);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

/** Enregistre des images déjà référencées (migration, restauration). Une référence qui ne correspond pas au contenu est ignorée. */
export async function putAssets(assets: Record<string, string>): Promise<void> {
  const usedAt = Date.now();
  const valid = Object.entries(assets).filter(
    ([ref, content]) => isDataImage(content) && assetRef(content) === ref,
  );
  if (!valid.length) return;
  await transaction('readwrite', (store) => {
    for (const [ref, content] of valid) store.put({ content, usedAt } satisfies Entry, ref);
  });
}

/** Enregistre une image et renvoie sa référence, à ranger dans le document. */
export async function saveAsset(content: string): Promise<string> {
  if (!isDataImage(content)) throw new Error('invalid-image');
  const ref = assetRef(content);
  await putAssets({ [ref]: content });
  return ref;
}

export async function loadAsset(ref: string): Promise<string | null> {
  if (!isAssetRef(ref)) return null;
  const entry = (await transaction('readonly', (store) => store.get(ref))) as Entry | undefined;
  return entry?.content ?? null;
}

export async function loadAssets(refs: Iterable<string>): Promise<Record<string, string>> {
  const found: Record<string, string> = {};
  for (const ref of refs) {
    const content = await loadAsset(ref);
    if (content) found[ref] = content;
  }
  return found;
}

/** Supprime les images que le document n'utilise plus depuis un jour. Renvoie leur nombre. */
export async function collectUnused(used: ReadonlySet<string>, now = Date.now()): Promise<number> {
  let removed = 0;
  await transaction('readwrite', (store) => {
    const cursor = store.openCursor();
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return;
      const entry = row.value as Entry;
      if (used.has(String(row.key))) {
        // Noté au plus une fois par jour, pour ne pas réécrire toutes les images à chaque ouverture.
        if (now - entry.usedAt > GRACE_PERIOD) row.update({ ...entry, usedAt: now });
      } else if (now - entry.usedAt > GRACE_PERIOD) {
        row.delete();
        removed++;
      }
      row.continue();
    };
  });
  return removed;
}
