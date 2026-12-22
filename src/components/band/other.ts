/** Everything else in the mix, played on a sampler: attentive, one finger on the pads and one on a dial. */
import { body, box, CREAM, dot, faceSlot, arm, hand, limb, reach, SKIN, type Member, MUSTARD, part, RED, shape, STEEL, stroke, INK } from './kit';

const PADS = [RED, MUSTARD, '#478b8e', CREAM];

const PAD = (x: number, y: number) => limb(166, 138, 147 + x, 169 + y, 26);

export const other: Member = {
  layout: { x: 100, y: 86, gap: 22, r: 12.5, mouth: 119 },
  draw: () =>
    body('other', 'M40 64C36 30 44 22 54 30S78 50 80 52Q100 48 120 52C122 50 136 36 146 30S164 30 160 64C172 84 174 108 174 140V236H26V140C26 108 28 84 40 64Z', SKIN.other)
    + faceSlot
    + box(16, 166, 168, 56, 9, INK) + box(20, 170, 160, 48, 6, '#d9d5c8')
    + box(28, 176, 42, 18, 3, INK) + part('meter', [0, 1, 2, 3, 4, 5].map((i) => box(32 + i * 6, 180, 4, 10, 1, MUSTARD)).join(''))
    + [42, 62].map((x, i) => part(`dial${i}`, dot(x, 206, 8, INK) + stroke(`M${x} 206v-7`, CREAM, 2))).join('')
    + Array.from({ length: 8 }, (_, i) => `<rect data-part="pad${i}" x="${86 + (i % 4) * 22}" y="${175 + Math.floor(i / 4) * 21}" width="18" height="17" rx="3" fill="${PADS[i % 4]}" stroke="${INK}" stroke-width="1.5" opacity=".45"/>`).join('')
    + stroke('M26 170C8 140 30 130 14 112', STEEL, 2) + dot(14, 112, 4, RED) + shape('M16 222h168v8H16Z', '#0002')
    + arm('armDial', SKIN.other, limb(34, 138, 44, 188, -26)) + part('dialHand', hand(SKIN.other, 'point', 45, 188, -4))
    + arm('armPad', SKIN.other, PAD(0, 0)) + part('padHand', hand(SKIN.other, 'point', 146, 172, 8)),
  face: (m) => {
    if (!m.playing) return { lid: 0.1, smile: 0.6, brow: 0, open: 0, gazeY: 0 };
    const feeling = m.energy > 0.55 && m.now % 6000 > 3600;
    return { lid: feeling ? 1 : 0.28, gazeY: 0.75, gazeX: 0.45, smile: 0.55, brow: m.hit * 0.45, knit: 0, open: 0, wide: 0.35 };
  },
  move: (m, set) => {
    const pad = m.playing ? (m.hits * 5) % 8 : -1;
    for (let i = 0; i < 8; i++) set(`pad${i}`, `translate(0 ${i === pad && m.hit > 0.4 ? 2 : 0})`);
    const x = pad < 0 ? 0 : (pad % 4) * 22 + 96 - 146, y = pad < 0 ? 0 : Math.floor(pad / 4) * 21 - 2 + m.hit * 5;
    set('padHand', `translate(${x} ${y})`);
    reach(set, 'armPad', PAD(x, y));
    set('dial0', `rotate(${m.energy * 220 - 110} 42 206)`);
    set('dial1', `rotate(${m.level * 160 - 80} 62 206)`);
    set('meter', '');
  },
};
