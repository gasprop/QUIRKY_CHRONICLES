/** The pianist: gentle, follows the hands along the keys, and closes the eyes when the playing swells. */
import { body, box, CREAM, dot, faceSlot, hand, INK, type Member, MUSTARD, part, shape, STEEL, stroke } from './kit';

const KEY = 11.4;

export const piano: Member = {
  layout: { x: 100, y: 84, gap: 22, r: 12.5, mouth: 117 },
  draw: () =>
    body('piano', 'M68 34H132C158 34 170 50 170 76V236H30V76C30 50 42 34 68 34Z', ['#6a80b3', '#3d4f78', '#25324f'])
    + faceSlot
    + shape('M76 142l24 10l24 -10v20l-24 -10l-24 10Z', MUSTARD) + dot(100, 152, 5, '#a9761c')
    + stroke('M44 236L62 204M156 236L138 204', INK, 8)
    // stage keyboard
    + shape('M10 172H190L196 208H4Z', INK) + box(4, 208, 192, 10, 3, '#3b4c49') + box(12, 175, 176, 7, 2, '#3b4c49')
    + [20, 32, 44].map((x) => dot(x, 178.5, 2.4, STEEL)).join('') + box(150, 176, 28, 5, 2, MUSTARD)
    + Array.from({ length: 15 }, (_, i) => `<path data-part="key${i}" d="M${14.5 + i * KEY} 184h10.4l.6 22h-11.6Z" fill="${CREAM}"/>`).join('')
    + [0, 1, 3, 4, 5, 7, 8, 10, 11, 12].map((i) => box(22 + i * KEY, 184, 7, 13, 1.5, INK)).join('')
    + part('left', hand('piano', 62, 192, 12)) + part('right', hand('piano', 138, 192, 12)),
  face: (m) => {
    if (!m.playing) return { lid: 0.12, smile: 0.65, brow: 0, open: 0, gazeY: 0 };
    const swelling = m.energy > 0.5;
    return { lid: swelling ? 1 : 0.4, gazeY: 0.8, gazeX: m.hand[0] > m.hand[1] ? -0.6 : 0.6, smile: 0.6, brow: swelling ? 0.6 : 0.1, knit: 0, open: 0, wide: 0.35 };
  },
  move: (m, set) => {
    const reach = [0, 1, -1, 2, -2];
    const left = m.playing ? reach[m.hits % 5] : 0, right = m.playing ? reach[(m.hits + 2) % 5] : 0;
    set('left', `translate(${left * KEY} ${m.hand[0] * 7})`);
    set('right', `translate(${right * KEY} ${m.hand[1] * 7})`);
    for (let i = 0; i < 15; i++) set(`key${i}`, `translate(0 ${(i === 4 + left && m.hand[0] > 0.3) || (i === 11 + right && m.hand[1] > 0.3) ? 3 : 0})`);
  },
};
