import { BASE_URL } from '../config';
import { cacheGet } from './cache';
import { fileKey, songVersion, versionFor } from './offline';
import { readPref, writePref } from './prefs';
import type { Catalog, Checkpoint, LyricCue, Peaks, Song } from './types';

export function mediaUrl(path: string): string {
  return BASE_URL + path.split('/').map(encodeURIComponent).join('/');
}

/** Hugging Face answers ?download=true with Content-Disposition: attachment (the <a download> attribute is ignored cross-origin). */
export function downloadUrl(path: string, version = ''): string {
  return `${mediaUrl(path)}?download=true${version ? `&v=${encodeURIComponent(version)}` : ''}`;
}

/** For addresses the browser caches by itself (video, MP3): a new catalog date means a fresh copy. */
export function freshUrl(path: string, version: string): string {
  return version ? `${mediaUrl(path)}?v=${encodeURIComponent(version)}` : mediaUrl(path);
}

/** True when the entry has every stem it claims, so the mixer can be offered. */
export function hasStems(song: Song): boolean {
  return song.stems.length > 0 && song.stems.every((n) => typeof song.paths.stems?.[n] === 'string');
}

/**
 * Keeps well-formed songs only, so one half-uploaded entry cannot break the whole list.
 * A song whose stems are still being separated (`stem: "partial"`) is well-formed too: it has a
 * full mix to play, and the rest of the page — waveform, words, loops, video, downloads — needs
 * nothing else. Only an entry with no audio at all is dropped.
 */
export function parseCatalog(raw: unknown): Catalog {
  const c = raw as Partial<Catalog> | null;
  if (!c || !Array.isArray(c.songs)) throw new Error('catalog.json has no "songs" array');
  const songs = c.songs.flatMap((s): Song[] => {
    if (!s || typeof s.slug !== 'string' || !s.paths) return [];
    const paths = { ...s.paths, stems: s.paths.stems ?? {} };
    const entry = { ...s, paths, stems: Array.isArray(s.stems) ? s.stems : [] } as Song;
    return hasStems(entry) || entry.paths.mp3 ? [entry] : [];
  });
  return { version: c.version ?? 1, updatedAt: c.updatedAt ?? '', songs };
}

export type CatalogResult = { status: 'ok'; catalog: Catalog } | { status: 'missing' };

// Start from the last working public index while the source and catalogue revalidate.
export function cachedCatalog(): Catalog | null {
  if (import.meta.env.VITE_USE_MOCK === '1') return null;
  try {
    const saved = parseCatalog(readPref('catalog', null));
    if (!saved.songs.length) return null;
    return saved;
  } catch { return null; }
}

export async function fetchCatalog(): Promise<CatalogResult> {
  if (import.meta.env.VITE_USE_MOCK === '1') {
    return { status: 'ok', catalog: (await import('../mock/mock')).mockCatalog };
  }
  if(!navigator.onLine){const catalog=cachedCatalog();if(catalog)return {status:'ok',catalog};throw Error('Connect to load your first catalog.')}
  const last = cachedCatalog();
  try {
    const res = await fetch(BASE_URL+'catalog.json?t='+Date.now(), {cache:'no-store', signal:AbortSignal.timeout(last ? 4500 : 12000)});
    if(res.status===404 && !last)return {status:'missing'};
    if(!res.ok)throw Error('Catalog HTTP '+res.status);
    const catalog=parseCatalog(await res.json());
    writePref('catalog',catalog);
    return {status:'ok',catalog};
  } catch(error) {
    if(!last)throw error;
    return {status:'ok',catalog:last};
  }
}

/** Per-song JSON. `no-cache` = keep it cached but revalidate, so re-processed songs show up. */
async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(freshUrl(path,''), { cache: 'no-cache',signal:AbortSignal.timeout(5500) });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export interface SongData { peaks: Peaks | null; lyrics: LyricCue[]; pure?: LyricCue[]; practice?: LyricCue[]; checkpoints: Checkpoint[] }

export async function loadSongData(song: Song, onPart: (part: Partial<SongData>) => void): Promise<string[]> {
  if (import.meta.env.VITE_USE_MOCK === '1') {
    onPart((await import('../mock/mock')).mockSongData(song));
    return [];
  }
  const failures: string[] = [];
  const part = async <T,>(path: string | null | undefined, apply: (v: T) => Partial<SongData>) => {
    if (!path) return;
    try {
      let value: T;
      try {
        if(!navigator.onLine) throw Error('Offline');
        value=await getJson<T>(path);
      }
      catch (e) { // offline: the saved copy
        const bytes = await cacheGet(fileKey(song.slug, versionFor(song), path));
        if (!bytes) throw e;
        value = JSON.parse(new TextDecoder().decode(bytes)) as T;
      }
      onPart(apply(value));
    } catch { failures.push(path.split('/').pop()!); }
  };
  const cues = (l: LyricCue[]) => (Array.isArray(l) ? [...l].sort((a, b) => a.startMs - b.startMs) : []);
  await Promise.all([
    part<Peaks>(song.paths.peaks, (peaks) => ({ peaks: Array.isArray(peaks?.peaks) ? peaks : null })),
    part<LyricCue[]>(song.paths.lyrics, (l) => ({ lyrics: cues(l) })),
    part<LyricCue[]>(song.paths.lyricsPure, (l) => ({ pure: cues(l) })),
    part<LyricCue[]>(song.paths.lyricsPractice, (l) => ({ practice: cues(l) })),
    part<Checkpoint[]>(song.paths.checkpoints, (c) => ({ checkpoints: Array.isArray(c) ? [...c].sort((a, b) => a.timeMs - b.timeMs) : [] })),
  ]);
  return failures;
}

const lyricCache = new Map<string, Promise<LyricCue[]>>();
/** Just the words of a song, for searching. A song that fails to load is simply not searched. */
export function loadLyrics(song: Song): Promise<LyricCue[]> {
  const key = `${song.slug}:${songVersion(song)}`;
  let hit = lyricCache.get(key);
  if (!hit) {
    hit = (async () => {
      let pure: LyricCue[] | undefined, long: LyricCue[] = [];
      // search the clean words; the stretched format only when there is nothing else
      await loadSongData({ ...song, paths: { ...song.paths, peaks: null, checkpoints: null, lyricsPractice: song.paths.lyricsPure || song.paths.lyrics ? null : song.paths.lyricsPractice } }, (part) => {
        if (part.pure || part.practice) pure = part.pure ?? part.practice;
        if (part.lyrics) long = part.lyrics;
      }).then((failed) => { if (failed.length) lyricCache.delete(key); });
      return pure?.length ? pure : long;
    })();
    lyricCache.set(key, hit);
  }
  return hit;
}
