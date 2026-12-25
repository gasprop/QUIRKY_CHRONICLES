import { describe, expect, it } from 'vitest';
import { INK_IDS, INK_TOTAL, loadAllStyles, songArt, STYLES, TOTAL } from './art';

describe('artwork', () => {
  it('has 362 designs, each its own picture, none with a broken number or a repeated attribute', async () => {
    await loadAllStyles();
    expect(STYLES).toHaveLength(TOTAL);
    expect(TOTAL).toBe(362);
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

  it('serves Ink Atlas files after the generated set, in manifest order', () => {
    expect(INK_TOTAL).toBe(3900);
    expect(INK_IDS).toHaveLength(INK_TOTAL);
    expect(new Set(INK_IDS).size).toBe(INK_TOTAL);
    expect(songArt('art-test', TOTAL).url.endsWith(`/art/${INK_IDS[0]}.svg`)).toBe(true);
    expect(songArt('art-test', TOTAL + 1).url.endsWith(`/art/${INK_IDS[1]}.svg`)).toBe(true);
    // wrapping past the end of the atlas repeats from its first artwork
    expect(songArt('art-test', TOTAL + INK_TOTAL).url.endsWith(`/art/${INK_IDS[0]}.svg`)).toBe(true);
    // generated covers are untouched data URIs
    expect(songArt('art-test', TOTAL - 1).url.startsWith('data:image/svg+xml,')).toBe(true);
    // small tiles use the pre-rendered WebP thumb; the full SVG stays for the big view
    expect(songArt('art-test', TOTAL).thumb.endsWith(`/art-thumb/${INK_IDS[0]}.webp`)).toBe(true);
    expect(songArt('art-test', TOTAL).flat).toContain('/art-thumb/');
    // generated thumbs are the grain-free drawing (cheap to paint in lists)
    const genThumb = decodeURIComponent(songArt('art-test', 0).thumb.split(',')[1]);
    expect(genThumb).not.toContain('feTurbulence');
  });
});
