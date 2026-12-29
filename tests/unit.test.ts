import { correction } from '../src/audio/stretch';
import { cuesFor, stamp } from '../src/lib/lyrics';
import { activeLine, gapCountdown, lineLoop } from '../src/lib/lyrics';
import { describe, expect, it } from 'vitest';
import { positionAt, stemGain } from '../src/audio/math';
import { downloadUrl, mediaUrl, parseCatalog } from '../src/lib/catalog';
import { activeCue, groupLines } from '../src/lib/lyrics';
import { createPlaylist, duplicatePlaylist, history, noteHeard, playlists, removePlaylist, restorePlaylist, setPlaylistSlugs } from '../src/lib/prefs';
import { compact } from '../src/lib/format';
import { discoverPath, parseRoute } from '../src/lib/router';
import { creditNames, artistSlug } from '../src/lib/artists';

describe('transport position', () => {
  it('advances by rate and clamps at the end', () => {
    expect(positionAt(2, 4, 0.5, 100, null)).toBe(4);
    expect(positionAt(99, 4, 1.5, 100, null)).toBe(100);
  });
  it('wraps inside an A-B loop, including when started before A', () => {
    expect(positionAt(0, 12, 1, 100, { a: 5, b: 10 })).toBe(7);
    expect(positionAt(6, 14, 1, 100, { a: 5, b: 10 })).toBe(5);
  });
});

describe('mix gains', () => {
  it('mute beats solo, solo silences the rest', () => {
    expect(stemGain('bass', {}, new Set(), new Set(['vocals']))).toBe(0);
    expect(stemGain('vocals', { vocals: 0.5 }, new Set(), new Set(['vocals']))).toBe(0.5);
    expect(stemGain('vocals', {}, new Set(['vocals']), new Set(['vocals']))).toBe(0);
  });
});

describe('catalog', () => {
  it('skips half-uploaded songs', () => {
    const c = parseCatalog({ songs: [
      { slug: 'ok', stems: ['vocals'], paths: { stems: { vocals: 'a.m4a' } } },
      { slug: 'bad', stems: ['vocals'], paths: { stems: {} } },
    ] });
    expect(c.songs.map((s) => s.slug)).toEqual(['ok']);
  });
  it('builds direct Hugging Face URLs', () => {
    expect(mediaUrl('songs/a b/x.m4a')).toBe('https://huggingface.co/datasets/aryanhubhaimai/music-stem-vault/resolve/main/songs/a%20b/x.m4a');
    expect(downloadUrl('s/x.wav')).toMatch(/resolve\/main\/s\/x\.wav\?download=true$/);
  });
});

describe('lyrics', () => {
  const cues = [
    { i: 1, startMs: 0, endMs: 400, text: 'one' },
    { i: 2, startMs: 400, endMs: 800, text: 'two.' },
    { i: 3, startMs: 900, endMs: 1200, text: 'three' },
    { i: 4, startMs: 3000, endMs: 3300, text: 'four' },
  ];
  it('groups words into lines', () => expect(groupLines(cues).map((l) => l.length)).toEqual([2, 1, 1]));
  it('finds the active word', () => {
    expect(activeCue(cues, -1)).toBe(-1);
    expect(activeCue(cues, 950)).toBe(2);
    expect(activeCue(cues, 99999)).toBe(3);
  });
});

describe('lyric helpers', () => {
  const cue = (startMs: number, endMs: number, text = 'w') => ({ i: startMs, startMs, endMs, text });
  const cues = [cue(1000, 1400), cue(1500, 1900), cue(10000, 10400)];
  const lines = [[cues[0], cues[1]], [cues[2]]];
  it('finds the line that is being sung', () => {
    expect(activeLine(lines, 0)).toBe(-1);
    expect(activeLine(lines, 5000)).toBe(0);
    expect(activeLine(lines, 10000)).toBe(1);
  });
  it('loops one line without the instrumental after it', () => {
    expect(lineLoop(lines, 0)).toEqual({ a: 0.85, b: 2.5 });
  });
  it('counts down only through long gaps', () => {
    expect(gapCountdown(cues, 1450)).toBeNull();
    expect(gapCountdown(cues, 4500)).toBe(6);
    expect(gapCountdown(cues, 10100)).toBeNull();
  });
});

describe('lyric modes', () => {
  const cue = (text: string) => ({ i: 1, startMs: 0, endMs: 1, text });
  const paths = { lyricsPure: 'songs/x/data/lyrics_pure.json', lyricsPractice: 'songs/x/data/lyrics_practice.json' };
  const lyrics = [cue('pilaaa')], pure = [cue('pila')];
  it('picks the file for the mode', () => {
    expect(cuesFor('edit', { lyrics, pure }, paths, [])).toBe(lyrics);
    expect(cuesFor('pure', { lyrics, pure }, paths, [])).toBe(pure);
  });
  it('waits for a file that is on the way, falls back when there is none or it failed', () => {
    expect(cuesFor('pure', { lyrics }, paths, [])).toEqual([]);
    expect(cuesFor('pure', { lyrics }, {}, [])).toBe(lyrics);
    expect(cuesFor('practice', { lyrics }, paths, ['lyrics_practice.json'])).toBe(lyrics);
  });
  it('formats timestamps like the practice files', () => {
    expect(stamp(48680)).toBe('00:48.68');
    expect(stamp(119999)).toBe('02:00.00');
  });
});

describe('playlists', () => {
  it('creates, duplicates with its songs, and restores a removed playlist in place (undo)', () => {
    const a = createPlaylist('A', 'one');
    const b = createPlaylist('B');
    setPlaylistSlugs(b, ['two', 'three']);
    const copy = duplicatePlaylist(b)!;
    const dup = playlists.get().find((p) => p.id === copy)!;
    expect(dup.name).toBe('B copy');
    expect(dup.slugs).toEqual(['two', 'three']);
    const removed = removePlaylist(b)!;
    expect(removed.index).toBe(1);
    expect(playlists.get().map((p) => p.id)).toEqual([a, copy]);
    restorePlaylist(removed.playlist, removed.index);
    expect(playlists.get().map((p) => p.id)).toEqual([a, b, copy]);
  });

  it('remembers recently heard songs, newest first, without repeats', () => {
    noteHeard('x-one');
    noteHeard('x-two');
    noteHeard('x-one');
    expect(history.get().slice(0, 2)).toEqual(['x-one', 'x-two']);
    expect(new Set(history.get()).size).toBe(history.get().length);
  });
});

describe('pitch lock', () => {
  it('shifts back exactly what the speed shifts', () => {
    for (const rate of [0.5, 0.75, 1, 1.25, 1.5]) expect(rate * 2 ** (correction(rate) / 12)).toBeCloseTo(1, 10);
  });
});

describe('compact counters', () => {
  it('keeps counts to one short token', () => {
    expect(compact(0)).toBe('0');
    expect(compact(999)).toBe('999');
    expect(compact(1000)).toBe('1k');
    expect(compact(1200)).toBe('1.2k');
    expect(compact(12400)).toBe('12k');
    expect(compact(999999)).toBe('1000k');
    expect(compact(1e6)).toBe('1m');
    expect(compact(3400000)).toBe('3.4m');
    expect(compact(-5)).toBe('0');
  });
});

describe('discover addresses', () => {
  it('gives every view its own link', () => {
    expect(parseRoute('/discover/listeners')).toEqual({ page: 'discover', tab: 'listeners', range: '7d' });
    expect(parseRoute('/discover/users')).toEqual({ page: 'discover', tab: 'users', range: '7d' });
    expect(parseRoute('/discover')).toEqual({ page: 'discover', tab: 'songs', range: '7d' });
    expect(parseRoute('/discover/playlists')).toEqual({ page: 'discover', tab: 'playlists', range: '7d' });
  });

  it('keeps the listening period in the query', () => {
    expect(parseRoute('/discover/listeners', '?range=1m')).toEqual({ page: 'discover', tab: 'listeners', range: '1m' });
    expect(discoverPath('listeners', { range: '1y' })).toBe('/discover/listeners?range=1y');
    expect(discoverPath('songs', { range: '1m' })).toBe('/discover/songs');
    expect(discoverPath('artists', { artist: 'pritam' })).toBe('/discover/artists?artist=pritam');
    expect(parseRoute('/discover/artists', '?artist=pritam')).toMatchObject({ tab: 'artists', artist: 'pritam' });
  });

  it('sends the old addresses to the right tab', () => {
    expect(parseRoute('/users')).toMatchObject({ page: 'discover', tab: 'users' });
    expect(parseRoute('/top')).toMatchObject({ page: 'discover', tab: 'songs' });
  });
});

describe('artist credits', () => {
  it('splits a credit string into the people on it', () => {
    expect(creditNames('Arijit Singh, Caralisa Monteiro, Vishal-Shekhar')).toEqual(['Arijit Singh', 'Caralisa Monteiro', 'Vishal-Shekhar']);
    expect(creditNames('Mohammed Irfan, Arijit Singh & Saim Bhat')).toEqual(['Mohammed Irfan', 'Arijit Singh', 'Saim Bhat']);
    expect(creditNames('Praagya & Jvstsayin')).toEqual(['Praagya', 'Jvstsayin']);
  });

  it('keeps hyphenated duos whole and slugs cleanly', () => {
    expect(creditNames('Sachin-Jigar')).toEqual(['Sachin-Jigar']);
    expect(artistSlug('Vishal-Shekhar')).toBe('vishal-shekhar');
    expect(artistSlug('AFUSIC')).toBe('afusic');
  });
});
