/** "Save for offline": everything a song needs (not the video) goes into this browser's storage. */
import { USE_MOCK } from '../config';
import { cacheForget, cacheGet, cachePut, stemKey } from './cache';
import { mediaUrl } from './catalog';
import { saved } from './prefs';
import type { Song } from './types';

export const fileKey = (slug: string, version: string, path: string) => `${slug}:${version}:file:${path}`;

/** Without a connection, use the copy that was saved even if the catalog has moved on since. */
export const versionFor = (slug: string, updatedAt: string) => (!navigator.onLine && saved.get()[slug]) || updatedAt;

export async function saveOffline(song: Song, updatedAt: string, onProgress: (done: number) => void): Promise<void> {
  const files: [string, string][] = [
    ...song.stems.map((n): [string, string] => [stemKey(song.slug, updatedAt, n), song.paths.stems[n]]),
    ...[song.paths.mp3, song.paths.lyrics, song.paths.lyricsPure, song.paths.lyricsPractice, song.paths.peaks, song.paths.checkpoints]
      .filter((p): p is string => !!p)
      .map((p): [string, string] => [fileKey(song.slug, updatedAt, p), p]),
  ];
  let done = 0;
  for (const [key, path] of USE_MOCK ? [] : files) {
    if (!(await cacheGet(key))) {
      const res = await fetch(mediaUrl(path), { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await cachePut(key, await res.arrayBuffer());
      if (!(await cacheGet(key))) throw new Error('not enough storage on this device');
    }
    onProgress(++done / files.length);
  }
  await navigator.storage?.persist?.().catch(() => {});
  saved.set({ ...saved.get(), [song.slug]: updatedAt });
}

export async function removeOffline(slug: string): Promise<void> {
  const next = { ...saved.get() };
  delete next[slug];
  saved.set(next);
  await cacheForget(slug);
}

/** A local address for the saved MP3, if there is one. */
export async function savedAudio(song: Song, updatedAt: string): Promise<string | null> {
  if (!song.paths.mp3) return null;
  const bytes = await cacheGet(fileKey(song.slug, versionFor(song.slug, updatedAt), song.paths.mp3));
  return bytes ? URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' })) : null;
}
