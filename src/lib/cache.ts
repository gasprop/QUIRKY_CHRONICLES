/** IndexedDB cache of encoded stem bytes, keyed <slug>:<version>:<stem> — one song's version, not
 * the catalogue's (see `songVersion`). Every failure is non-fatal. */
const DB = 'stem-vault';
const STORE = 'stems';

let dbPromise: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  dbPromise ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbPromise;
}

export const stemKey = (slug: string, updatedAt: string, stem: string) => `${slug}:${updatedAt}:${stem}`;

export async function cacheGet(key: string): Promise<ArrayBuffer | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = db.transaction(STORE).objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result instanceof ArrayBuffer ? req.result : null);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

export async function cachePut(key: string, bytes: ArrayBuffer): Promise<void> {
  const db = await open();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(bytes, key);
      tx.oncomplete = tx.onerror = tx.onabort = () => resolve();
    } catch { resolve(); }
  });
}

/** Drops entries of this song that belong to an older catalog.updatedAt. */
export async function cachePrune(slug: string, updatedAt: string): Promise<void> {
  const db = await open();
  if (!db) return;
  try {
    const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
    const req = store.openKeyCursor(IDBKeyRange.bound(`${slug}:`, `${slug}:\uffff`));
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) return;
      if (!String(cur.key).startsWith(`${slug}:${updatedAt}:`)) store.delete(cur.key);
      cur.continue();
    };
  } catch { /* cache is best-effort */ }
}

/** Removes every entry of one song (when a download is deleted). */
export async function cacheForget(slug: string): Promise<void> {
  const db = await open();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(IDBKeyRange.bound(`${slug}:`, `${slug}:\uffff`));
      tx.oncomplete = tx.onerror = tx.onabort = () => resolve();
    } catch { resolve(); }
  });
}

/** Removes every entry whose key starts with `prefix`. */
export async function cacheDrop(prefix: string): Promise<void> {
  const db = await open();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(IDBKeyRange.bound(prefix, `${prefix}\uffff`));
      tx.oncomplete = tx.onerror = tx.onabort = () => resolve();
    } catch { resolve(); }
  });
}
