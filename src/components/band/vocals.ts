/**
 * The singer. The mouth is shaped by the letters of the word being sung and is shut at every other moment.
 * Long notes are sung with the eyes closed and the brows lifted.
 */
import type { LyricCue } from '../../lib/types';
import type { Face } from './face';
import { body, box, dot, faceSlot, arm, hand, limb, reach, SKIN, INK, type Member, part, shape, STEEL, stroke } from './kit';

type Sound = 'a' | 'e' | 'i' | 'o' | 'u' | 'closed' | 'soft';
const SHAPES: Record<Sound, Pick<Face, 'open' | 'wide' | 'round'>> = {
  a: { open: 0.95, wide: 0.6, round: 0.45 }, e: { open: 0.55, wide: 0.95, round: 0.1 }, i: { open: 0.34, wide: 1, round: 0 },
  o: { open: 0.78, wide: 0.2, round: 0.95 }, u: { open: 0.42, wide: 0, round: 1 },
  closed: { open: 0, wide: 0.45, round: 0.2 }, soft: { open: 0.24, wide: 0.6, round: 0.2 },
};

/** The mouth shapes a word goes through. Vowels are held three times as long as consonants. */
export function sounds(text: string): [Sound, number][] {
  const out: [Sound, number][] = [];
  const add = (s: Sound) => { const last = out[out.length - 1]; if (last?.[0] !== s) out.push([s, s === 'closed' || s === 'soft' ? 1 : 3]); };
  for (const c of text.toLowerCase()) {
    if ('aअआा'.includes(c)) add('a');
    else if ('eएऐेै'.includes(c)) add('e');
    else if ('iyइईिी'.includes(c)) add('i');
    else if ('oओऔोौ'.includes(c)) add('o');
    else if ('uwउऊुू'.includes(c)) add('u');
    else if ('mbpमबप'.includes(c)) add('closed');
    else if (/\p{L}/u.test(c)) add('soft');
  }
  return out.length ? out : [['a', 3]];
}

export const isLong = (w: LyricCue) => !!w.isHeld || w.endMs - w.startMs > 800;

export function soundAt(word: LyricCue, at: number): Sound {
  const list = sounds(word.text);
  // on a long note the last vowel is the one that rings
  if (isLong(word)) for (let i = list.length - 1; i >= 0; i--) if (list[i][1] === 3) { list[i] = [list[i][0], 14]; break; }
  let left = Math.min(0.999, Math.max(0, (at - word.startMs) / (word.endMs - word.startMs))) * list.reduce((n, s) => n + s[1], 0);
  return (list.find((s) => (left -= s[1]) < 0) ?? list[list.length - 1])[0];
}

const HOLD = (dy: number) => limb(154, 138, 146, 176 + dy, 22);
const FREE = (dx: number, dy: number) => limb(48, 140, 45 + dx, 181 + dy, -22);

export const vocals: Member = {
  layout: { x: 100, y: 86, gap: 23, r: 13, mouth: 117, big: 1.35 },
  draw: () =>
    body('vocals', 'M100 30C143 30 164 76 168 136S170 236 150 236H50C30 236 28 196 32 136S57 30 100 30Z', SKIN.vocals)
    + stroke('M100 34C94 12 112 4 122 16', '#a43d30', 10) + faceSlot
    // the microphone on its stand, below the chin so the mouth stays in view
    + part('mic', stroke('M168 232V178L128 160', INK, 7) + stroke('M168 232V178L128 160', STEEL, 2.5)
      + `<g transform="rotate(-58 116 154)">${box(108, 154, 16, 30, 5, INK)}${box(106, 134, 20, 24, 10, STEEL)}${stroke('M108 141h16M108 147h16M108 153h16M113 135v22M119 135v22', '#6d736c', 1)}${box(106, 154, 20, 5, 2, '#e0a93c')}</g>`)
    + stroke('M132 162C190 190 150 240 184 236', INK, 3)
    + arm('armHold', SKIN.vocals, HOLD(0)) + part('hold', hand(SKIN.vocals, 'grip', 137, 170, -58, true))
    + arm('armFree', SKIN.vocals, FREE(0, 0)) + part('free', hand(SKIN.vocals, 'open', 46, 178, -24))
    + dot(100, 196, 4, '#f3efe4') + shape('M80 156Q100 170 120 156L114 172H86Z', '#f3efe433'),
  face: (m) => {
    const w = m.word;
    if (!w) return { open: 0, wide: 0.4, round: 0.2, smile: m.playing ? 0.55 : 0.65, lid: m.playing ? 0.22 : 0.08, brow: 0, knit: 0 };
    const long = isLong(w), shape = SHAPES[soundAt(w, m.at)];
    return {
      ...shape,
      open: shape.open * (0.75 + Math.min(1, m.level * 1.4) * 0.35),
      smile: 0.3,
      lid: long ? 1 : 0.18,
      brow: long ? 0.85 : m.level * 0.6,
      knit: long && m.level > 0.7 ? 0.5 : 0,
    };
  },
  move: (m, set) => {
    const held = m.word && isLong(m.word) ? 1 : 0;
    const dx = -held * 8, dy = -held * 34 - (m.word ? m.level * 10 : 0), lift = m.word ? -2 : 0;
    set('free', `translate(${dx} ${dy})`);
    reach(set, 'armFree', FREE(dx, dy));
    set('hold', `translate(0 ${lift})`);
    reach(set, 'armHold', HOLD(lift));
  },
};
