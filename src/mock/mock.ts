/**
 * MOCK FIXTURE — only bundled when VITE_USE_MOCK=1. Placeholder names and words;
 * the "stems" are quiet test tones synthesised in memory (no media files exist anywhere).
 */
import { encodeWav } from '../audio/mixdown';
import type { SongData } from '../lib/catalog';
import type { Catalog, Song } from '../lib/types';

function song(slug: string, title: string, seconds: number, stems: string[]): Song {
  return {
    slug, title, artist: 'Mock fixture', durationMs: seconds * 1000, hasVideo: false, stems,
    paths: {
      stems: Object.fromEntries(stems.map((s) => [s, `songs/${slug}/stems/${s}.m4a`])),
      video: null,
      mp3: `songs/${slug}/media/full.mp3`,
      wav: `songs/${slug}/media/full.wav`,
      srt: `songs/${slug}/media/lyrics.srt`,
    },
  };
}

export const mockCatalog: Catalog = {
  version: 1,
  updatedAt: '2000-01-01T00:00:00Z',
  songs: [
    song('mock-four-stems', 'Demo Track A', 48, ['vocals', 'drums', 'bass', 'other']),
    song('mock-six-stems', 'Demo Track B', 32, ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other']),
    song('mock-long-title', "Demo C With An Extraordinarily Long Placeholder Name (Someone's Introduction, Extended)", 20, ['vocals', 'drums']),
  ],
};

const WORDS = 'this is a placeholder line for testing. every word lights up in time. tap any word to jump there. loops and checkpoints work too.'.split(' ');

export function mockSongData(s: Song): SongData {
  const dur = s.durationMs;
  const lyrics = [];
  for (let t = 1000, i = 0; t < dur - 1000; t += 500, i++) {
    if (s.slug === 'mock-six-stems' && t >= 6000 && t < 14000) continue; // an instrumental break
    lyrics.push({ i: i + 1, startMs: t, endMs: t + 440, text: WORDS[i % WORDS.length] });
  }
  return {
    lyrics,
    peaks: { bars: 600, durationMs: dur, peaks: Array.from({ length: 600 }, (_, i) => 0.25 + 0.6 * Math.abs(Math.sin(i / 7) * Math.cos(i / 31))) },
    checkpoints: ['Intro', 'Verse 1', 'Chorus', 'Outro'].map((label, i) => ({ label, timeMs: Math.round((dur * i) / 4) })),
  };
}

export function mockBuffers(ctx: BaseAudioContext, s: Song): Record<string, AudioBuffer> {
  const rate = ctx.sampleRate;
  const freq: Record<string, number> = { vocals: 440, drums: 90, bass: 110, other: 330, guitar: 277, piano: 523 };
  return Object.fromEntries(
    s.stems.map((name) => {
      const buf = ctx.createBuffer(1, Math.round((s.durationMs / 1000) * rate), rate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t = i / rate;
        const pulse = Math.max(0, 1 - (t % 0.5) * (name === 'drums' ? 8 : 1.5));
        d[i] = 0.06 * pulse * Math.sin(2 * Math.PI * (freq[name] ?? 220) * t);
      }
      return [name, buf];
    }),
  );
}

/** Stands in for full.mp3: the stems added together, built in memory. */
export function mockMix(ctx: BaseAudioContext, s: Song): Blob {
  const stems = Object.values(mockBuffers(ctx, s));
  const sum = new Float32Array(stems[0].length);
  for (const b of stems) b.getChannelData(0).forEach((v, i) => { sum[i] += v; });
  return encodeWav([sum], stems[0].sampleRate);
}
