/** The guitarist: watches the fretboard, strums down and up, and lifts to smile between phrases. */
import { body, box, CREAM, dot, faceSlot, arm, hand, limb, reach, SKIN, INK, type Member, part, shape, STEEL, stroke, WOOD } from './kit';

const FRET = (x: number) => limb(148, 122, 162 + x, 170 - x * 0.4, 36);
const STRUM = (x: number, y: number) => limb(50, 128, 65 + x, 172 + y, -30);

export const guitar: Member = {
  layout: { x: 100, y: 82, gap: 21, r: 12, mouth: 114 },
  draw: () =>
    body('guitar', 'M100 26C118 26 130 40 146 72L174 190C182 220 168 236 144 236H56C32 236 18 220 26 190L54 72C70 40 82 26 100 26Z', SKIN.guitar)
    + faceSlot
    + stroke('M46 112Q100 164 158 178', INK, 7)
    // acoustic guitar
    + `<g transform="rotate(-22 96 180)">`
    + box(108, 172, 84, 14, 3, '#6f3f17') + Array.from({ length: 8 }, (_, i) => stroke(`M${120 + i * 9} 173v12`, STEEL, 1.4)).join('') + [126, 153, 170].map((x) => dot(x, 179, 2, CREAM)).join('')
    + shape('M188 168h22v22h-22Z', '#3b2008') + [193, 203].map((x) => dot(x, 165, 3, STEEL) + dot(x, 193, 3, STEEL)).join('')
    + shape('M96 147C80 140 74 162 62 160C54 136 14 142 14 179S54 222 62 198C74 196 80 218 96 211S122 192 122 179S112 154 96 147Z', WOOD)
    + shape('M94 154C82 150 76 168 62 166C54 148 24 154 24 179S54 210 62 192C74 190 80 208 94 204S114 190 114 179S108 160 94 154Z', '#e3a955')
    + dot(84, 179, 17, '#3b2008') + dot(84, 179, 20, 'none', `stroke="${CREAM}" stroke-width="1.6"`)
    + box(38, 168, 9, 22, 2, '#3b2008')
    + [173, 176.5, 180, 183.5].map((y) => stroke(`M42 ${y}H196`, '#f8f3e6', 0.8)).join('')
    + `</g>`
    + arm('armFret', SKIN.guitar, FRET(0)) + part('fret', hand(SKIN.guitar, 'fret', 156, 156, -22))
    + arm('armStrum', SKIN.guitar, STRUM(0, 0)) + part('strum', hand(SKIN.guitar, 'pick', 72, 178, 14) + shape('M83 180l9 3l-8 8Z', CREAM, `stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"`)),
  face: (m) => {
    if (!m.playing) return { lid: 0.1, smile: 0.65, brow: 0, open: 0, gazeY: 0 };
    const up = m.now % 7000 > 5200;
    return { lid: up ? 0.12 : 0.42, gazeX: up ? 0 : 0.75, gazeY: up ? 0 : 0.8, smile: up ? 0.9 : 0.4, brow: up ? 0.35 : m.energy > 0.5 ? -0.2 : 0, knit: !up && m.energy > 0.55 ? 0.45 : 0, open: 0, wide: up ? 0.55 : 0.3 };
  },
  move: (m, set) => {
    // each note is one stroke, down then up
    const down = m.hits % 2 ? 1 : -1;
    set('strum', `translate(${m.hit * down * 4} ${m.hit * down * 13})`);
    reach(set, 'armStrum', STRUM(m.hit * down * 4, m.hit * down * 13));
    const fret = m.playing ? [0, -15, -6, 6][Math.floor(m.hits / 2) % 4] : 0;
    set('fret', `translate(${fret} ${-fret * 0.4})`);
    reach(set, 'armFret', FRET(fret));
  },
};
