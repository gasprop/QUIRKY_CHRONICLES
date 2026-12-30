/**
 * One queue for stem downloads, outside the player, so switching songs never throws work away.
 * The song being listened to always goes first. One left half way waits its turn and then carries on behind it,
 * from the byte where it stopped (also after a reload, as what has arrived is kept in the browser's storage).
 */
import { cacheDrop, cacheGet, cachePut, stemKey } from '../lib/cache';
import { mediaUrl } from '../lib/catalog';
import type { Song } from '../lib/types';

/** How many unfinished songs are still worth finishing: this one and the two before it. */
const KEEP = 3;
/** Bytes held in memory before they are written down. */
const FLUSH = 512 * 1024;

export interface Downloaded { bytes: ArrayBuffer[]; fromCache: number }
interface Listener { progress: (frac: number) => void; done: (d: Downloaded) => void; fail: (e: unknown) => void }
interface Job { id: string; song: Song; version: string; fracs: number[]; listeners: Set<Listener> }
/** What has arrived of one file. */
interface Part { chunks: Uint8Array[]; got: number; total: number; written: number; pieces: number }

let queue: Job[] = [];
let running: { job: Job; abort: AbortController } | null = null;
const parts = new Map<string, Part>();

const partKey = (key: string, n: number | 'size') => `${key}:part:${typeof n === 'number' ? String(n).padStart(5, '0') : n}`;
const empty = (): Part => ({ chunks: [], got: 0, total: 0, written: 0, pieces: 0 });
const join = (chunks: Uint8Array[]) => new Blob(chunks as BlobPart[]).arrayBuffer();

/** The part already here: from memory, or what an earlier visit wrote down. */
async function partOf(key: string): Promise<Part> {
  const held = parts.get(key);
  if (held) return held;
  const part = empty();
  const size = await cacheGet(partKey(key, 'size'));
  if (size) {
    part.total = new Float64Array(size)[0];
    for (let piece; (piece = await cacheGet(partKey(key, part.pieces))); part.pieces++) {
      part.chunks.push(new Uint8Array(piece));
      part.got += piece.byteLength;
    }
    part.written = part.chunks.length;
  }
  parts.set(key, part);
  return part;
}

async function flush(key: string, part: Part): Promise<void> {
  if (part.written >= part.chunks.length || !part.total) return;
  const fresh = part.chunks.slice(part.written);
  part.written = part.chunks.length;
  const n = part.pieces++;
  await cachePut(partKey(key, 'size'), new Float64Array([part.total]).buffer);
  await cachePut(partKey(key, n), await join(fresh));
}

async function forget(key: string): Promise<void> {
  parts.delete(key);
  await cacheDrop(`${key}:part:`);
}

/** Fetches one file, asking only for what is missing. */
async function fetchRest(url: string, key: string, signal: AbortSignal, onProgress: (frac: number) => void): Promise<ArrayBuffer> {
  const part = await partOf(key);
  const restart = async () => { await forget(key); Object.assign(part, empty()); parts.set(key, part); };
  if (part.got && part.got >= part.total) await restart();
  if (part.got) onProgress(part.got / part.total);
  const request = (from: number) => fetch(url, { signal, cache: from ? 'no-store' : 'no-cache', headers: from ? { Range: `bytes=${from}-` } : undefined });
  let res: Response;
  try {
    res = await request(part.got);
  } catch (e) {
    if (signal.aborted || !part.got) throw e;
    res = await request(0); // a browser or host that will not do partial requests
    await restart();
  }
  if (part.got) {
    const length = Number(res.headers.get('content-length')) || 0;
    const fits = res.status === 206 && (!length || part.got + length === part.total);
    if (!fits) {
      await restart();
      if (res.status === 206 || res.status === 416) res = await request(0); // the file is not the one we had
    }
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!part.got) part.total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !part.total) return res.arrayBuffer();
  const reader = res.body.getReader();
  let unwritten = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      part.chunks.push(value);
      part.got += value.length;
      unwritten += value.length;
      onProgress(Math.min(1, part.got / part.total));
      if (unwritten >= FLUSH) { unwritten = 0; await flush(key, part); }
    }
    if (part.got < part.total) throw new Error('the download was cut short');
  } catch (e) {
    await flush(key, part); // keep it for next time
    throw e;
  }
  return join(part.chunks);
}

async function run(job: Job, signal: AbortSignal): Promise<Downloaded> {
  let fromCache = 0;
  const report = (i: number, f: number) => {
    job.fracs[i] = f;
    const all = job.fracs.reduce((a, b) => a + b, 0) / job.fracs.length;
    job.listeners.forEach((l) => l.progress(all));
  };
  const results = await Promise.allSettled(job.song.stems.map(async (name, i) => {
    const key = stemKey(job.song.slug, job.version, name);
    let bytes = await cacheGet(key);
    if (!bytes && navigator.onLine === false) throw Error('Stem not saved on this device');
    if (bytes) fromCache++;
    else {
      bytes = await fetchRest(mediaUrl(job.song.paths.stems[name]), key, signal, (f) => report(i, f));
      await cachePut(key, bytes);
      await forget(key);
    }
    report(i, 1);
    return bytes;
  }));
  // wait for every file to stop before giving up, so the next job never writes alongside this one
  const failed = results.find((r) => r.status === 'rejected');
  if (failed) throw failed.reason;
  return { bytes: results.map((r) => (r as PromiseFulfilledResult<ArrayBuffer>).value), fromCache };
}

const saveData = () => !!(globalThis.navigator as { connection?: { saveData?: boolean } } | undefined)?.connection?.saveData;

function pump(): void {
  if (running) return;
  // behind the listener's back only when data is not being saved
  const job = queue.find((j) => j.listeners.size || !saveData());
  if (!job) return;
  const abort = new AbortController();
  running = { job, abort };
  const leave = () => { queue = queue.filter((j) => j !== job); };
  run(job, abort.signal).then(
    (result) => { leave(); job.listeners.forEach((l) => l.done(result)); },
    (e) => { if (abort.signal.aborted) return; leave(); job.listeners.forEach((l) => l.fail(e)); },
  ).finally(() => { running = null; pump(); });
}

/**
 * Asks for a song's stems, ahead of everything else. Aborting `signal` only stops listening:
 * the download carries on until another song takes its place at the front.
 */
export function download(song: Song, version: string, signal: AbortSignal, progress: (frac: number) => void): Promise<Downloaded> {
  const id = `${song.slug}:${version}`;
  const job = queue.find((j) => j.id === id) ?? { id, song, version, fracs: song.stems.map(() => 0), listeners: new Set<Listener>() };
  queue = [job, ...queue.filter((j) => j !== job && j.song.slug !== song.slug)].slice(0, KEEP);
  return new Promise((done, fail) => {
    const listener: Listener = { progress, done, fail };
    job.listeners.add(listener);
    signal.addEventListener('abort', () => { job.listeners.delete(listener); fail(signal.reason); }, { once: true });
    if (job.fracs.some(Boolean)) progress(job.fracs.reduce((a, b) => a + b, 0) / job.fracs.length);
    if (running && running.job !== job) running.abort.abort();
    pump();
  });
}

/** The player was closed: stop fetching. What has arrived is kept. */
export function stopDownloads(): void {
  queue = [];
  running?.abort.abort();
}
