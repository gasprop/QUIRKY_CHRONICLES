import { describe, expect, it } from 'vitest';
import { hasStems, parseCatalog } from './catalog';
import { songVersion } from './offline';
import type { Song } from './types';

const entry = (slug: string, extra: Record<string, unknown> = {}) => ({
  slug,
  title: slug,
  artist: 'Someone',
  durationMs: 100_000,
  hasVideo: false,
  stems: ['vocals', 'drums'],
  paths: { stems: { vocals: `songs/${slug}/stems/vocals.m4a`, drums: `songs/${slug}/stems/drums.m4a` }, video: null, mp3: `songs/${slug}/media/full.mp3` },
  ...extra,
});

const parse = (songs: unknown[]) => parseCatalog({ version: 1, updatedAt: '2026-01-01T00:00:00Z', songs });

describe('catalogue', () => {
  it('keeps a song whose stems are still pending, so it can be listened to meanwhile', () => {
    const partial = parse([{ slug: 'new-one', title: 'New one', artist: 'A', durationMs: 90_000, hasVideo: true, stems: [], stem: 'partial', paths: { video: null, mp3: 'songs/new-one/media/full.mp3' } }]);
    expect(partial.songs).toHaveLength(1);
    expect(partial.songs[0].stems).toEqual([]);
    expect(partial.songs[0].paths.stems).toEqual({});
    expect(hasStems(partial.songs[0])).toBe(false);
  });

  it('still keeps full songs, and still drops an entry with no audio at all', () => {
    const catalog = parse([entry('full-one'), { slug: 'empty', title: 'Empty', artist: 'B', durationMs: 1, stems: [], paths: { stems: {}, video: null, mp3: null } }]);
    expect(catalog.songs.map((s) => s.slug)).toEqual(['full-one']);
    expect(hasStems(catalog.songs[0])).toBe(true);
  });

  it('drops a song that names a stem it has no file for, rather than offering a silent channel', () => {
    const broken = entry('half');
    delete (broken.paths.stems as Record<string, string>).drums;
    (broken.paths as { mp3?: string | null }).mp3 = null;
    expect(parse([broken]).songs).toHaveLength(0);
  });
});

describe('per-song cache version', () => {
  const base = parse([entry('one')]).songs[0] as Song;

  it('does not move when another song is added or the catalogue is rebuilt', () => {
    const later = parse([entry('one'), entry('two')]).songs[0] as Song;
    expect(songVersion(later)).toBe(songVersion(base));
  });

  it('moves when that song itself changes', () => {
    expect(songVersion({ ...base, durationMs: 100_001 })).not.toBe(songVersion(base));
    expect(songVersion({ ...base, stems: [] })).not.toBe(songVersion(base));
    expect(songVersion({ ...base, updatedAt: '2026-02-02T00:00:00Z' })).not.toBe(songVersion(base));
  });
});
