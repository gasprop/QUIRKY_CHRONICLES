/** The drummer: eyes on the kit, a nod on each stroke, the sticks taking turns. */
import { body, box, CREAM, dot, faceSlot, arm, hand, limb, SKIN, INK, type Member, MUSTARD, oval, part, RED, shape, STEEL, stroke } from './kit';

const drum = (x: number, y: number, rx: number, h: number) =>
  shape(`M${x - rx} ${y}v${h}a${rx} ${rx * 0.34} 0 0 0 ${rx * 2} 0v${-h}Z`, RED)
  + stroke(`M${x - rx} ${y + h - 3}a${rx} ${rx * 0.34} 0 0 0 ${rx * 2} 0`, STEEL, 3)
  + [-0.6, 0, 0.6].map((k) => box(x + k * rx - 2, y + 8, 4, h - 12, 2, STEEL)).join('')
  + oval(x, y, rx, rx * 0.34, CREAM, `stroke="${STEEL}" stroke-width="3.5"`) + oval(x, y, rx * 0.45, rx * 0.15, '#0000000f');
const cymbal = (x: number, y: number) => oval(x, y, 34, 8, MUSTARD) + oval(x, y - 1, 22, 4.5, 'none', 'stroke="#a9761c" stroke-width="1"') + oval(x, y - 3, 8, 3, '#f6d57e') + dot(x, y - 6, 2, INK);
const stick = (x1: number, y1: number, x2: number, y2: number) => stroke(`M${x1} ${y1}L${x2} ${y2}`, '#5a3a10', 7.5) + dot(x2, y2, 6, '#5a3a10') + stroke(`M${x1} ${y1}L${x2} ${y2}`, '#f6dcab', 4.5) + dot(x2, y2, 4.5, '#f6dcab');

export const drums: Member = {
  layout: { x: 100, y: 88, gap: 23, r: 12.5, mouth: 121 },
  draw: () =>
    body('drums', 'M100 40C152 40 176 84 176 138V236H24V138C24 84 48 40 100 40Z', SKIN.drums)
    + faceSlot
    + shape('M36 66Q100 40 164 66L160 79Q100 55 40 79Z', CREAM) + shape('M160 68l24 -6l-9 12l11 9l-26 -3Z', CREAM)
    + stroke('M22 232V156M178 232V156', STEEL, 4)
    + part('crashL', cymbal(24, 154)) + part('crashR', cymbal(176, 154))
    + drum(62, 176, 28, 28) + drum(138, 176, 28, 28)
    + part('kick', dot(100, 210, 34, RED) + dot(100, 210, 28, CREAM) + dot(100, 210, 28, 'none', `stroke="${STEEL}" stroke-width="3"`)
      + shape('M100 192l5 12 13 1-10 9 3 13-11-7-11 7 3-13-10-9 13-1Z', MUSTARD))
    + arm('armL', SKIN.drums, limb(38, 128, 42, 147, -24)) + arm('armR', SKIN.drums, limb(162, 128, 158, 147, 24))
    + part('left', stick(34, 143, 84, 180) + hand(SKIN.drums, 'grip', 46, 152, 126))
    + part('right', stick(166, 143, 116, 180) + hand(SKIN.drums, 'grip', 154, 152, -126, true)),
  face: (m) => {
    if (!m.playing) return { lid: 0.1, gazeY: 0, smile: 0.6, brow: 0, knit: 0, open: 0 };
    const driving = m.energy > 0.45;
    return { lid: driving && m.hit > 0.55 ? 1 : 0.34, gazeY: 0.85, gazeX: m.hand[0] > m.hand[1] ? -0.5 : 0.5, smile: driving ? 0.2 : 0.45, knit: driving ? 0.65 : 0.2, brow: m.hit * -0.3, open: 0, wide: 0.3 };
  },
  move: (m, set) => {
    const [l, r] = m.hand;
    set('left', `rotate(${(1 - l) * -22 + 4} 45 152)`);
    set('right', `rotate(${(1 - r) * 22 - 4} 155 152)`);
    set('crashL', `rotate(${l * (m.hits % 4 === 0 ? -13 : -4)} 24 154)`);
    set('crashR', `rotate(${r * (m.hits % 4 === 1 ? 13 : 4)} 176 154)`);
    set('kick', `translate(100 210) scale(${1 + m.hit * 0.05}) translate(-100 -210)`);
  },
};
