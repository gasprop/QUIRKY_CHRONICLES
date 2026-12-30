import { savedMix } from '../lib/offline';
import type { Song, Peaks } from '../lib/types';

// Only read a permanent file or a completed temporary copy. Keep decoded PCM out of storage.
export async function localPeaks(song: Song, signal: AbortSignal): Promise<Peaks | null> {
  const bytes = await savedMix(song);
  if (!bytes) return null;
  signal.throwIfAborted();
  const audio = await new OfflineAudioContext(1, 1, 12000).decodeAudioData(bytes);
  signal.throwIfAborted();
  const bars = Math.min(audio.length, 768);
  const peaks = new Array<number>(bars).fill(0);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const channel = audio.getChannelData(c);
    for (let b = 0; b < bars; b++) {
      const end = Math.floor((b + 1) * channel.length / bars);
      let peak = peaks[b];
      for (let i = Math.floor(b * channel.length / bars); i < end; i++) peak = Math.max(peak, Math.abs(channel[i]));
      peaks[b] = peak;
    }
  }
  const scale = Math.max(0.001, ...peaks);
  return { bars, durationMs: Math.round(audio.duration * 1000), peaks: peaks.map(p => p / scale) };
}
