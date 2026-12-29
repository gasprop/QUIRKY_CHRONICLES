import { groupLines } from './lyrics';
import type { LyricCue } from './types';

/** Lower case, no punctuation or accents marks on Latin letters, single spaces. */
export const plain = (s: string) =>
  s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’`]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

export interface Hit { startMs: number; text: string }

/** Lines that contain the phrase (also when it runs on into the next line). Repeated choruses count once. */
export function searchLyrics(cues: LyricCue[], query: string, limit = 3): Hit[] {
  const q = plain(query);
  if (q.length < 2) return [];
  const lines = groupLines(cues).map((l) => ({ startMs: l[0].startMs, text: l.map((c) => c.text).join(' ') }));
  const hits: Hit[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < lines.length && hits.length < limit; i++) {
    const here = plain(lines[i].text);
    const next = lines[i + 1] ? plain(lines[i + 1].text) : '';
    const joined = `${here} ${next}`.trim();
    const found = joined.indexOf(q);
    if (found < 0 || found >= here.length || seen.has(here)) continue;
    seen.add(here);
    hits.push({ startMs: lines[i].startMs, text: found + q.length > here.length ? `${lines[i].text} ${lines[i + 1].text}` : lines[i].text });
  }
  return hits;
}
