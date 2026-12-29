import type { LyricCue } from './types';

export const LYRIC_MODES = { pure: 'Pure', practice: 'Practice', edit: 'Edit (Stretched)' } as const;
export type LyricMode = keyof typeof LYRIC_MODES;

/** mm:ss.cc, as in the practice files. */
export const stamp = (ms: number) => {
  const cs = Math.round(ms / 10);
  return `${String(Math.floor(cs / 6000)).padStart(2, '0')}:${((cs % 6000) / 100).toFixed(2).padStart(5, '0')}`;
};

/**
 * The cues to show for a mode. A song without the newer files (or one whose file failed to load) shows `lyrics`;
 * while its file is still on the way the result is empty rather than the wrong format.
 */
export function cuesFor(
  mode: LyricMode, data: { lyrics: LyricCue[]; pure?: LyricCue[]; practice?: LyricCue[] },
  paths: { lyricsPure?: string | null; lyricsPractice?: string | null }, failed: string[],
): LyricCue[] {
  if (mode === 'edit') return data.lyrics;
  const path = mode === 'pure' ? paths.lyricsPure : paths.lyricsPractice;
  const own = data[mode];
  if (own?.length) return own;
  return !path || own || failed.includes(path.split('/').pop()!) ? data.lyrics : [];
}

/**
 * The stretched format carries no line or section numbers: each of its cues takes those of the clean word
 * that was being sung at that moment.
 */
export function withSections(cues: LyricCue[], clean?: LyricCue[]): LyricCue[] {
  if (!clean?.length || clean[0].globalLineIndex == null || cues[0]?.globalLineIndex != null) return cues;
  let k = 0;
  return cues.map((cue) => {
    while (k + 1 < clean.length && clean[k + 1].startMs <= cue.startMs + 5) k++;
    const { section, sectionIndex, globalLineIndex } = clean[k];
    return { ...cue, section, sectionIndex, globalLineIndex };
  });
}

/**
 * Groups word cues into display lines. The lines written into the song's files are used when they are there;
 * otherwise a new line starts on a pause, sentence punctuation, 9 words, or a multi-word cue.
 */
export function groupLines(cues: LyricCue[]): LyricCue[][] {
  const lines: LyricCue[][] = [];
  let line: LyricCue[] = [];
  for (const cue of cues) {
    const prev = line[line.length - 1];
    if (prev && (cue.globalLineIndex != null && prev.globalLineIndex != null
      ? cue.globalLineIndex !== prev.globalLineIndex
      : cue.text.trim().includes(' ') || prev.text.trim().includes(' ') || cue.startMs - prev.endMs > 700 || line.length >= 9 || /[.!?।]$/.test(prev.text.trim()))) {
      lines.push(line);
      line = [];
    }
    line.push(cue);
  }
  if (line.length) lines.push(line);
  return lines;
}

/** True when line `i` opens a new paragraph: another section of the song or, without sections, a long pause. */
export function startsStanza(lines: LyricCue[][], i: number): boolean {
  if (i <= 0) return false;
  const first = lines[i][0], last = lines[i - 1][lines[i - 1].length - 1];
  return first.sectionIndex != null && last.sectionIndex != null ? first.sectionIndex !== last.sectionIndex : first.startMs - last.endMs > 4000;
}

/** Index of the last cue that has started (-1 before the first). */
export function activeCue(cues: LyricCue[], ms: number): number {
  let lo = 0, hi = cues.length - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].startMs <= ms) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found;
}

/** Index of the last line that has started (-1 before the first). */
export function activeLine(lines: LyricCue[][], ms: number): number {
  let found = -1;
  for (let i = 0; i < lines.length && lines[i][0].startMs <= ms; i++) found = i;
  return found;
}

/** Seconds to loop for one line: a small lead-in, then up to the next line without swallowing a long instrumental. */
export function lineLoop(lines: LyricCue[][], i: number): { a: number; b: number } {
  const line = lines[i];
  const end = line[line.length - 1].endMs;
  const next = lines[i + 1]?.[0].startMs ?? Infinity;
  const a = Math.max(0, line[0].startMs - 150);
  return { a: a / 1000, b: Math.min(end + 600, Math.max(end, next - 150)) / 1000 };
}

/** When nobody sings for a while: whole seconds until the next word, otherwise null. */
export function gapCountdown(cues: LyricCue[], ms: number, minGap = 6000): number | null {
  const i = activeCue(cues, ms);
  const next = cues[i + 1];
  const from = i >= 0 ? cues[i].endMs : 0;
  return next && next.startMs - from >= minGap && ms >= from ? Math.ceil((next.startMs - ms) / 1000) : null;
}
