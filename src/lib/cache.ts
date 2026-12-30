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

// Store timestamps separately so sweeping never reads audio bytes into memory.
const lastUse = (slug:string) => 'sv:media-used:'+slug;
export function touchMedia(slug:string) {
  try { localStorage.setItem(lastUse(slug),String(Date.now())); } catch { /* storage can be disabled */ }
}

export async function clearPlayback(force=false) {
  const db=await open();
  if(!db)return 0;
  const cutoff=Date.now()-2*60*60*1000;
  const removed=new Set<string>();
  const protect=new Set<string>();
  let kept:Record<string,string>;
  try {
    kept=JSON.parse(localStorage.getItem('sv:saved')||'{}');
    const playing=JSON.parse(localStorage.getItem('sv:now')||'null');
    if(playing?.slug)protect.add(playing.slug);
  }catch{return 0}
  if(!kept||typeof kept!=='object')return 0;
  return new Promise<number>((resolve,reject)=>{
    const tx=db.transaction(STORE,'readwrite');
    const store=tx.objectStore(STORE);
    const keys=store.openKeyCursor();
    keys.onsuccess=()=>{
      const c=keys.result;
      if(!c)return;
      const [slug]=String(c.key).split(':');
      if(!kept[slug]&&!protect.has(slug)&&!saving.has(slug)){
        const touched=Number(localStorage.getItem(lastUse(slug)))||0;
        if(force||touched<cutoff){store.delete(c.key);removed.add(slug)}
        else protect.add(slug);
      }
      c.continue();
    };
    tx.oncomplete=()=>{
      removed.forEach(slug=>localStorage.removeItem(lastUse(slug)));
      resolve(removed.size);
    };
    tx.onabort=()=>reject(tx.error);
  });
}
export const saving=new Set<string>();
