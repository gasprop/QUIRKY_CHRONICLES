import { describe, expect, it } from 'vitest';
import { loadAllStyles, songArt, STYLES, TOTAL } from './art';

describe('artwork', () => {
  it('has 312 designs, each its own picture, none with a broken number or a repeated attribute', async () => {
    await loadAllStyles();
    expect(STYLES).toHaveLength(TOTAL);
    expect(TOTAL).toBe(312);
    const seen = new Set<string>();
    STYLES.forEach((_, i) => {
      const svg = decodeURIComponent(songArt('art-test', i).url.split(',')[1]);
      expect(svg, `design ${i}`).not.toMatch(/NaN|undefined|Infinity|\[object/);
      for (const tag of svg.match(/<[a-zA-Z][^>]*>/g)!) {
        const names = [...tag.matchAll(/\s([\w-]+)=/g)].map((m) => m[1]);
        expect(new Set(names).size, `design ${i}: ${tag.slice(0, 120)}`).toBe(names.length);
      }
      seen.add(svg.replace(/^.*?<rect[^>]*>/, ''));
    });
    expect(seen.size).toBe(STYLES.length);
  });
});
