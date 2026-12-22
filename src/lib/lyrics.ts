import type { LyricCue } from './types';

/** Groups word cues into display lines: new line on a pause, sentence punctuation, 9 words, or a multi-word cue. */
export function groupLines(cues: LyricCue[]): LyricCue[][] {
  const lines: LyricCue[][] = [];
  let line: LyricCue[] = [];
  for (const cue of cues) {
    const prev = line[line.length - 1];
    const phrase = cue.text.trim().includes(' ');
    if (prev && (phrase || prev.text.trim().includes(' ') || cue.startMs - prev.endMs > 700 || line.length >= 9 || /[.!?।]$/.test(prev.text.trim()))) {
      lines.push(line);
      line = [];
    }
    line.push(cue);
  }
  if (line.length) lines.push(line);
  return lines;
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
