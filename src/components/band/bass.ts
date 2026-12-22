/** The bassist: cool and unhurried, eyes mostly shut in the groove, looking up now and then. */
import { body, box, CREAM, dot, faceSlot, arm, hand, limb, reach, SKIN, INK, type Member, part, shape, STEEL, stroke } from './kit';

const FRET = (x: number) => limb(152, 118, 156 + x, 146 - x * 0.32, 24);
const PLUCK = (y: number) => limb(50, 126, 64, 167 + y, -28);

export const bass: Member = {
  layout: { x: 100, y: 76, gap: 21, r: 12, mouth: 108 },
  draw: () =>
    body('bass', 'M100 24C136 24 156 50 156 90V236H44V90C44 50 64 24 100 24Z', SKIN.bass)
    + faceSlot
    // headphones
    + stroke('M43 78C36 -6 164 -6 157 78', INK, 9) + stroke('M50 58C58 14 142 14 150 58', '#ffffff30', 2)
    + [32, 146].map((x) => box(x, 62, 22, 40, 11, INK) + box(x + 5, 70, 12, 24, 6, '#3b4c49') + dot(x + 11, 82, 3, STEEL)).join('')
    // long-necked electric bass
    + `<g transform="rotate(-18 100 176)">`
    + box(112, 170, 92, 13, 3, '#6f3f17') + Array.from({ length: 9 }, (_, i) => stroke(`M${122 + i * 9} 171v11`, STEEL, 1.4)).join('')
    + shape('M198 166h18q8 2 6 12l-6 10h-18Z', INK) + [204, 212].map((x) => dot(x, 163, 3, STEEL) + dot(x, 190, 3, STEEL)).join('')
    + shape('M112 160C96 150 88 164 74 160C44 150 22 164 24 184S56 214 80 202C92 196 98 208 114 196C128 190 128 186 116 182V170C130 164 124 154 112 160Z', '#f3efe4')
    + shape('M104 166C92 162 82 172 68 168C50 164 36 172 38 184S58 202 74 194S96 196 108 188Z', '#d9a441')
    + box(58, 168, 14, 18, 2, INK) + box(82, 168, 8, 18, 2, INK) + box(34, 169, 10, 16, 2, STEEL) + dot(70, 196, 4.500, INK) + dot(86, 195, 4.500, INK)
    + [172, 175.5, 179].map((y) => stroke(`M38 ${y}H214`, CREAM, 0.9)).join('')
    + `</g>`
    + arm('armFret', SKIN.bass, FRET(0)) + part('fret', hand(SKIN.bass, 'press', 154, 150, -18))
    + arm('armPluck', SKIN.bass, PLUCK(0)) + part('pluck', hand(SKIN.bass, 'press', 68, 170, -34)),
  face: (m) => {
    if (!m.playing) return { lid: 0.25, smile: 0.6, brow: 0, open: 0, gazeY: 0 };
    const looking = m.now % 9000 > 7200;
    return { lid: looking ? 0.3 : 1, smile: 0.7, brow: 0.15 + m.hit * 0.35, knit: m.energy > 0.55 ? 0.35 : 0, open: 0, wide: 0.35, gazeY: 0, gazeX: looking ? 0.6 : 0 };
  },
  move: (m, set) => {
    set('pluck', `translate(0 ${m.hit * 7})`);
    reach(set, 'armPluck', PLUCK(m.hit * 7));
    // the left hand moves along the neck with the notes
    const fret = m.playing ? [0, -14, 7, -7][m.hits % 4] : 0;
    set('fret', `translate(${fret} ${-fret * 0.32})`);
    reach(set, 'armFret', FRET(fret));
  },
};
