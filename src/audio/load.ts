import { cacheGet, cachePrune, cachePut, stemKey } from '../lib/cache';
import { mediaUrl } from '../lib/catalog';
import { versionFor } from '../lib/offline';
import type { Song } from '../lib/types';

async function fetchBytes(url: string, signal: AbortSignal, onProgress: (frac: number) => void): Promise<ArrayBuffer> {
  const res = await fetch(url, { signal, cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !total) return res.arrayBuffer();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress(Math.min(1, got / total));
  }
  return new Blob(chunks as BlobPart[]).arrayBuffer();
}

export interface LoadResult { buffers: Record<string, AudioBuffer>; fromCache: number }

export async function loadStems(
  ctx: BaseAudioContext, song: Song, updatedAt: string, signal: AbortSignal, onProgress: (frac: number) => void,
): Promise<LoadResult> {
  if (import.meta.env.VITE_USE_MOCK === '1') {
    const slow = (window as { __stemMs?: number }).__stemMs ?? 0;
    for (let i = 0; slow && i < 100 && !signal.aborted; i++) {
      onProgress(i / 100);
      await new Promise((done) => setTimeout(done, slow / 100));
    }
    signal.throwIfAborted();
    return { buffers: (await import('../mock/mock')).mockBuffers(ctx, song), fromCache: 0 };
  }
  updatedAt = versionFor(song.slug, updatedAt);
  if (navigator.onLine) void cachePrune(song.slug, updatedAt);
  const progress = song.stems.map(() => 0);
  const report = (i: number, f: number) => {
    progress[i] = f;
    if (!signal.aborted) onProgress(progress.reduce((a, b) => a + b, 0) / progress.length);
  };
  let fromCache = 0;
  const entries = await Promise.all(
    song.stems.map(async (name, i) => {
      const key = stemKey(song.slug, updatedAt, name);
      let bytes = await cacheGet(key);
      if (bytes) fromCache++;
      else {
        bytes = await fetchBytes(mediaUrl(song.paths.stems[name]), signal, (f) => report(i, f * 0.9));
        await cachePut(key, bytes); // store before decode: decodeAudioData detaches the buffer
      }
      signal.throwIfAborted();
      report(i, 0.9);
      const buffer = await ctx.decodeAudioData(bytes);
      report(i, 1);
      return [name, buffer] as const;
    }),
  );
  signal.throwIfAborted();
  return { buffers: Object.fromEntries(entries), fromCache };
}
