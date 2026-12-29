import { describe, expect, it } from 'vitest';
import { FAQ, FAQ_ITEMS, FAQ_PATH, HELP, HELP_PATH, moreHref } from './help';
import { parseRoute } from './router';
import { seoFor } from './seo';

describe('the help page', () => {
  it('has an address, and the FAQ has its own', () => {
    expect(parseRoute(HELP_PATH)).toEqual({ page: 'help' });
    expect(parseRoute(FAQ_PATH)).toEqual({ page: 'faq' });
    expect(seoFor({ page: 'help' }, []).path).toBe('/help');
    expect(seoFor({ page: 'faq' }, []).path).toBe('/faq');
    expect(seoFor({ page: 'faq' }, []).robots).toBe('index,follow');
  });

  it('gives every section a unique anchor, so the contents list never points at nothing', () => {
    const ids = HELP.sections.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(10);
    for (const s of HELP.sections) {
      expect(s.title.length, s.id).toBeGreaterThan(2);
      expect(s.blocks.length, s.id).toBeGreaterThan(0);
    }
  });

  it('keeps every internal link inside the site', () => {
    for (const s of HELP.sections) {
      for (const b of s.blocks) {
        if (!('links' in b)) continue;
        for (const l of b.links) {
          expect(l.href.startsWith('/'), l.href).toBe(true);
          expect(l.label.length).toBeGreaterThan(1);
        }
      }
    }
  });

  it('says something under every heading', () => {
    for (const s of HELP.sections) {
      for (const b of s.blocks) {
        if ('p' in b) expect(b.p.length, s.id).toBeGreaterThan(20);
        if ('h3' in b) expect(b.h3.length, s.id).toBeGreaterThan(2);
        if ('ul' in b || 'ol' in b) expect((('ul' in b ? b.ul : (b as { ol: string[] }).ol)).length).toBeGreaterThan(0);
      }
    }
  });
});

describe('the FAQ', () => {
  it('answers enough questions to be worth calling an FAQ', () => {
    expect(FAQ_ITEMS.length).toBeGreaterThanOrEqual(25);
    expect(new Set(FAQ.groups.map((g) => g.id)).size).toBe(FAQ.groups.length);
    expect(new Set(FAQ_ITEMS.map((i) => i.q)).size).toBe(FAQ_ITEMS.length);
  });

  it('points every question at a section that exists', () => {
    const ids = new Set(HELP.sections.map((s) => s.id));
    for (const item of FAQ_ITEMS) {
      expect(item.q.endsWith('?') || item.q.endsWith('.'), item.q).toBe(true);
      expect(item.a.length, item.q).toBeGreaterThan(30);
      if (item.more.startsWith('#')) expect(ids.has(item.more.slice(1)), item.more).toBe(true);
      else expect(item.more.startsWith('/'), item.more).toBe(true);
    }
  });

  it('builds links that land on the help page', () => {
    expect(moreHref('#account')).toBe('/help#account');
    expect(moreHref('/apps')).toBe('/apps');
  });
});

describe('the voice of the two pages', () => {
  /** Every string in the file, so a dash cannot hide in a table cell. */
  const strings = (value: unknown): string[] => {
    if (typeof value === 'string') return [value];
    if (Array.isArray(value)) return value.flatMap(strings);
    if (value && typeof value === 'object') return Object.values(value as Record<string, unknown>).flatMap(strings);
    return [];
  };
  const all = strings({ help: HELP, faq: FAQ });

  it('leaves the em dash and the en dash out of the writing', () => {
    const offenders = all.filter((s) => s.includes('\u2014') || s.includes('\u2013'));
    expect(offenders, offenders.join(' | ')).toEqual([]);
  });

  it('talks like a person rather than a company', () => {
    // first person somewhere in the writing: this is one person's site and it should read so
    expect(all.filter((s) => /\bI\b|\bme\b|\bmy\b/.test(s)).length).toBeGreaterThan(20);
    const banned = ['seamless', 'unlock', 'elevate', 'empower', 'leverage', 'journey', 'delve', 'game-changer', 'cutting-edge', 'best-in-class'];
    const hits = all.filter((s) => banned.some((w) => s.toLowerCase().includes(w)));
    expect(hits, hits.join(' | ')).toEqual([]);
  });
});
