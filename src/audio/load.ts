import { saved } from '../lib/prefs';
import { cachePrune,touchMedia } from '../lib/cache';
import { versionFor } from '../lib/offline';
import type { Song } from '../lib/types';
import { download } from './downloads';

export interface LoadResult { buffers: Record<string, AudioBuffer>; fromCache: number }

export async function loadStems(
  ctx: BaseAudioContext, song: Song, signal: AbortSignal, onProgress: (frac: number) => void,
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
  touchMedia(song.slug);
  const version = versionFor(song);
  if (navigator.onLine && !saved.get()[song.slug]) void cachePrune(song.slug, version);
  // the download is nine tenths of the bar, unpacking the rest
  const { bytes, fromCache } = await download(song, version, signal, (f) => onProgress(f * 0.9));
  let decoded = 0;
  const entries = await Promise.all(
    song.stems.map(async (name, i) => {
      signal.throwIfAborted();
      const buffer = await ctx.decodeAudioData(bytes[i].slice(0)); // decoding detaches what it is given
      if (!signal.aborted) onProgress(0.9 + (++decoded / song.stems.length) * 0.1);
      return [name, buffer] as const;
    }),
  );
  signal.throwIfAborted();
  return { buffers: Object.fromEntries(entries), fromCache };
}
