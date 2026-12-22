import { BASE_URL } from '../config';
import type { Catalog, Checkpoint, LyricCue, Peaks, Song } from './types';

export function mediaUrl(path: string): string {
  return BASE_URL + path.split('/').map(encodeURIComponent).join('/');
}

/** Hugging Face answers ?download=true with Content-Disposition: attachment (the <a download> attribute is ignored cross-origin). */
export function downloadUrl(path: string): string {
  return `${mediaUrl(path)}?download=true`;
}

/** Keeps well-formed songs only, so one half-uploaded entry cannot break the whole list. */
export function parseCatalog(raw: unknown): Catalog {
  const c = raw as Partial<Catalog> | null;
  if (!c || !Array.isArray(c.songs)) throw new Error('catalog.json has no "songs" array');
  const songs = c.songs.filter(
    (s): s is Song =>
      !!s && typeof s.slug === 'string' && !!s.paths?.stems &&
      Array.isArray(s.stems) && s.stems.length > 0 &&
      s.stems.every((n) => typeof s.paths.stems[n] === 'string'),
  );
  return { version: c.version ?? 1, updatedAt: c.updatedAt ?? '', songs };
}

export type CatalogResult = { status: 'ok'; catalog: Catalog } | { status: 'missing' };

export async function fetchCatalog(): Promise<CatalogResult> {
  if (import.meta.env.VITE_USE_MOCK === '1') {
    return { status: 'ok', catalog: (await import('../mock/mock')).mockCatalog };
  }
  const res = await fetch(`${BASE_URL}catalog.json?t=${Date.now()}`, { cache: 'no-store' });
  if (res.status === 404) return { status: 'missing' };
  if (!res.ok) throw new Error(`catalog.json request failed (HTTP ${res.status})`);
  return { status: 'ok', catalog: parseCatalog(await res.json()) };
}

/** Per-song JSON. `no-cache` = keep it cached but revalidate, so re-processed songs show up. */
async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(mediaUrl(path), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export interface SongData { peaks: Peaks | null; lyrics: LyricCue[]; checkpoints: Checkpoint[] }

export async function loadSongData(song: Song, onPart: (part: Partial<SongData>) => void): Promise<string[]> {
  if (import.meta.env.VITE_USE_MOCK === '1') {
    onPart((await import('../mock/mock')).mockSongData(song));
    return [];
  }
  const failures: string[] = [];
  const part = async <T,>(path: string | null | undefined, apply: (v: T) => Partial<SongData>) => {
    if (!path) return;
    try { onPart(apply(await getJson<T>(path))); }
    catch { failures.push(path.split('/').pop()!); }
  };
  await Promise.all([
    part<Peaks>(song.paths.peaks, (peaks) => ({ peaks: Array.isArray(peaks?.peaks) ? peaks : null })),
    part<LyricCue[]>(song.paths.lyrics, (l) => ({ lyrics: Array.isArray(l) ? [...l].sort((a, b) => a.startMs - b.startMs) : [] })),
    part<Checkpoint[]>(song.paths.checkpoints, (c) => ({ checkpoints: Array.isArray(c) ? [...c].sort((a, b) => a.timeMs - b.timeMs) : [] })),
  ]);
  return failures;
}
