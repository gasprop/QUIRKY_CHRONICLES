/** "Save for offline": everything a song needs (not the video) goes into this browser's storage. */
import { USE_MOCK } from '../config';
import { cacheForget, cacheGet, cachePut, stemKey } from './cache';
import { mediaUrl } from './catalog';
import { saved } from './prefs';
import type { Song } from './types';

export const fileKey = (slug: string, version: string, path: string) => `${slug}:${version}:file:${path}`;

/**
 * The cache key for one song's audio, built from that song alone — its own files, stem names,
 * length and whether the stems are ready. A new song, or an edit to another one, leaves this
 * untouched, so nobody re-downloads a library because one track was added. If the catalogue
 * gives a song its own `updatedAt`, that stamp leads, so audio replaced under the same name
 * still refreshes.
 */
export function songVersion(song: Song): string {
  const parts = [
    song.updatedAt ?? '', song.slug, String(song.durationMs), song.hasVideo ? 'v' : '-',
    song.stem ?? '', song.stems.join('+'), JSON.stringify(song.paths.stems),
    song.paths.mp3 ?? '', song.paths.video ?? '',
  ];
  const s = parts.join('|');
  let a = 2166136261;
  let b = 5381;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619) >>> 0;
    b = (Math.imul(b, 33) ^ c) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}

/** Without a connection, use the copy that was saved even if the song has moved on since. */
export const versionFor = (song: Song): string => {
  const held = saved.get()[song.slug];
  if (typeof navigator !== 'undefined' && !navigator.onLine && held) return held;
  return songVersion(song);
};

export async function saveOffline(song: Song, onProgress: (done: number) => void): Promise<void> {
  const version = songVersion(song);
  const files: [string, string][] = [
    ...song.stems.map((n): [string, string] => [stemKey(song.slug, version, n), song.paths.stems[n]]),
    ...[song.paths.mp3, song.paths.lyrics, song.paths.lyricsPure, song.paths.lyricsPractice, song.paths.peaks, song.paths.checkpoints]
      .filter((p): p is string => !!p)
      .map((p): [string, string] => [fileKey(song.slug, version, p), p]),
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
  saved.set({ ...saved.get(), [song.slug]: version });
}

export async function removeOffline(slug: string): Promise<void> {
  const next = { ...saved.get() };
  delete next[slug];
  saved.set(next);
  await cacheForget(slug);
}

/** A local address for the saved MP3, if there is one. */
export async function savedAudio(song: Song): Promise<string | null> {
  if (!song.paths.mp3) return null;
  const bytes = await cacheGet(fileKey(song.slug, saved.get()[song.slug] ?? versionFor(song), song.paths.mp3));
  return bytes ? URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' })) : null;
}
