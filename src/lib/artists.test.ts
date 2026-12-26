import { describe, expect, it } from 'vitest';
import { ARTIST_ART, artistArtUrl, artistInitials, artistSlug, creditNames } from './artists';

// The files in public/artists, by slug — what `artistArtUrl()` is allowed to point at.
const PORTRAITS = new Set(
  Object.keys(import.meta.glob('../../public/artists/*.jpg')).map((path) => path.replace(/^.*\/([^/]+)\.jpg$/, '$1')),
);

const slugOf = (url: string) => url.replace(/^\/artists\//, '').replace(/\.jpg.*$/, '');

describe('artist portraits', () => {
  it('only lists a portrait that is actually on disk, so a face never breaks', () => {
    expect(PORTRAITS.size).toBeGreaterThan(50);
    expect(ARTIST_ART.filter((slug) => !PORTRAITS.has(slug))).toEqual([]);
  });

  it('answers a portrait to every name a singer is credited under, and to a file that exists', () => {
    for (const name of ['Arijit Singh', 'Yo Yo Honey Singh', 'Honey Singh', 'Sachin-Jigar']) {
      const url = artistArtUrl(name);
      expect(url, name).not.toBeNull();
      expect(PORTRAITS.has(slugOf(url!)), name).toBe(true);
    }
  });

  it('falls back to initials for a singer we have no portrait of', () => {
    expect(artistArtUrl('Nobody At All')).toBeNull();
    expect(artistInitials('Nobody At All')).toBe('NA');
  });

  it('splits a multi-singer credit and keeps hyphenated duos whole', () => {
    expect(creditNames('Arijit Singh, Alisha Chinai & Pritam')).toEqual(['Arijit Singh', 'Alisha Chinai', 'Pritam']);
    expect(creditNames('Vishal-Shekhar')).toEqual(['Vishal-Shekhar']);
    expect(artistSlug('A. R. Rahman')).toBe('a-r-rahman');
  });
});
