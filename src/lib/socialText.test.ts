import { describe, expect, it } from 'vitest';
import { peopleCount, sinceLabel } from './socialText';

const at = (days: number) => new Date(Date.now() - days * 86400000).toISOString();

describe('the words beside a name', () => {
  it('says when a heart was given, in the way a person would', () => {
    expect(sinceLabel(at(0))).toBe('today');
    expect(sinceLabel(at(1))).toBe('yesterday');
    expect(sinceLabel(at(3))).toBe('3 days ago');
    expect(sinceLabel(at(9))).toBe('last week');
    expect(sinceLabel(at(20))).toBe('2 weeks ago');
    expect(sinceLabel(at(70))).toBe('2 months ago');
    expect(sinceLabel(at(500))).toBe('over a year ago');
  });

  it('does not invent a date for a heart given before dates were kept', () => {
    expect(sinceLabel(null)).toBe('earlier');
    expect(sinceLabel('not a date')).toBe('earlier');
  });

  it('counts one of a thing properly', () => {
    expect(peopleCount(1, 'song', 'songs')).toBe('1 song');
    expect(peopleCount(6, 'song', 'songs')).toBe('6 songs');
    expect(peopleCount(0, 'playlist', 'playlists')).toBe('0 playlists');
  });
});
