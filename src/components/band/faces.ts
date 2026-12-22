/**
 * The faces of the band. A face is eyes + brows + mouth + something extra, each drawn here from a few numbers,
 * so one animal can pull well over a thousand different faces. A mood says which parts may be picked.
 */
export const INK = '#1c2b29';
const CREAM = '#f3efe4', RED = '#a43d30', PINK = '#e8806f', GOLD = '#f2b72e', BLUE = '#6fb7d6', MOUTH = '#4a1a1a';

export const EYES = ['open', 'wide', 'happy', 'shut', 'squeeze', 'half', 'wink', 'stars', 'hearts', 'spiral', 'side', 'cross', 'sparkle'] as const;
export const BROWS = ['none', 'flat', 'up', 'down', 'sad', 'one'] as const;
export const MOUTHS = ['smile', 'grin', 'oh', 'ah', 'ee', 'oo', 'tongue', 'grit', 'wavy', 'smirk', 'cat', 'whistle', 'gasp', 'flat', 'pout', 'laugh', 'shout', 'zip', 'yawn'] as const;
export const EXTRAS = ['none', 'blush', 'sweat', 'notes', 'sparkle', 'zzz', 'heart', 'vein', 'tear', 'steam'] as const;
export type Eye = (typeof EYES)[number];
export type Brow = (typeof BROWS)[number];
export type Mouth = (typeof MOUTHS)[number];
export type Extra = (typeof EXTRAS)[number];
export interface Face { eyes: Eye; brows: Brow; mouth: Mouth; extra: Extra }

export type Mood = 'idle' | 'rest' | 'mellow' | 'groove' | 'hype' | 'peak' | 'off' | 'poked';
const POOLS: Record<Mood, [Eye[], Brow[], Mouth[], Extra[]]> = {
  idle: [['open', 'open', 'open', 'side', 'half', 'happy', 'wink'], ['none', 'none', 'flat', 'up'], ['smile', 'smile', 'smirk', 'cat', 'flat', 'whistle', 'yawn'], ['none', 'none', 'none', 'blush']],
  rest: [['half', 'shut', 'side', 'open'], ['flat', 'none', 'sad'], ['flat', 'smile', 'oo', 'cat', 'yawn'], ['none', 'none', 'none', 'zzz']],
  mellow: [['happy', 'shut', 'half', 'open', 'wink'], ['none', 'up', 'sad'], ['smile', 'cat', 'oo', 'smirk', 'whistle'], ['none', 'blush', 'notes']],
  groove: [['open', 'happy', 'wink', 'side', 'sparkle', 'half'], ['up', 'none', 'one', 'down'], ['grin', 'smile', 'tongue', 'ee', 'oh', 'cat', 'smirk'], ['none', 'blush', 'notes']],
  hype: [['wide', 'squeeze', 'happy', 'sparkle', 'stars', 'wink'], ['up', 'down', 'one'], ['laugh', 'grin', 'ah', 'shout', 'tongue', 'ee'], ['notes', 'blush', 'sweat', 'sparkle']],
  peak: [['squeeze', 'stars', 'hearts', 'spiral', 'wide', 'cross'], ['up', 'down'], ['shout', 'laugh', 'ah', 'grit', 'tongue'], ['sweat', 'sparkle', 'heart', 'steam', 'vein']],
  off: [['half', 'side', 'shut'], ['sad', 'flat'], ['pout', 'zip', 'flat', 'wavy'], ['none', 'none', 'zzz', 'tear']],
  poked: [['wide', 'cross', 'spiral'], ['up', 'sad'], ['gasp', 'oh', 'wavy'], ['sweat', 'vein', 'none']],
};

const one = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
export function pick(mood: Mood): Face {
  const [e, b, m, x] = POOLS[mood];
  return { eyes: one(e), brows: one(b), mouth: one(m), extra: one(x) };
}

/** Where the features sit on one animal's head. */
export interface Geometry { x: number; y: number; gap: number; r: number; mouth: number }

const line = (d: string, w = 3, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const fill = (d: string, c: string, o = 1) => `<path d="${d}" fill="${c}" opacity="${o}"/>`;
const dot = (x: number, y: number, r: number, c = INK, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`;
const star = (x: number, y: number, r: number, c: string, inner = 0.45, points = 5) =>
  fill(`M${Array.from({ length: points * 2 }, (_, i) => {
    const a = (i / points) * Math.PI - Math.PI / 2, k = i % 2 ? r * inner : r;
    return `${(x + k * Math.cos(a)).toFixed(1)} ${(y + k * Math.sin(a)).toFixed(1)}`;
  }).join('L')}Z`, c);
const heart = (x: number, y: number, s: number, c = RED) => fill(`M${x} ${y + s}C${x - s * 1.7} ${y} ${x - s} ${y - s * 1.2} ${x} ${y - s * 0.3}C${x + s} ${y - s * 1.2} ${x + s * 1.7} ${y} ${x} ${y + s}Z`, c);

/** One eye. `side` is -1 for the left and 1 for the right; `lx`, `ly` (-1…1) say where the pupil looks. */
function eye(kind: Eye, x: number, y: number, r: number, side: number, lx: number, ly: number): string {
  const ball = (rx: number, ry: number, pupil: number, px = lx * r * 0.34, py = ly * r * 0.3) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" stroke="${INK}" stroke-width="2.4"/>`
    + dot(x + px, y + py, pupil) + dot(x + px - pupil * 0.38, y + py - pupil * 0.42, pupil * 0.34, '#fff') + dot(x + px + pupil * 0.36, y + py + pupil * 0.36, pupil * 0.15, '#fff');
  switch (kind) {
    case 'open': return ball(r * 0.86, r, r * 0.56);
    case 'wide': return ball(r * 1.08, r * 1.2, r * 0.4);
    case 'sparkle': return ball(r, r * 1.14, r * 0.74) + star(x + lx * r * 0.3 - r * 0.2, y - r * 0.25, r * 0.36, '#fff', 0.3, 4);
    case 'happy': return line(`M${x - r} ${y + r * 0.3}Q${x} ${y - r * 0.9} ${x + r} ${y + r * 0.3}`, 3.4);
    case 'shut': return line(`M${x - r} ${y}Q${x} ${y + r * 0.55} ${x + r} ${y}`, 3.2) + line(`M${x + side * r} ${y}l${side * 3} -2.500`, 2.2);
    case 'squeeze': return line(`M${x + side * r} ${y - r * 0.7}L${x - side * r * 0.6} ${y}L${x + side * r} ${y + r * 0.7}`, 3.4);
    case 'half': return ball(r * 0.86, r, r * 0.52, lx * r * 0.3, r * 0.3) + fill(`M${x - r} ${y}C${x - r} ${y - r * 1.35} ${x + r} ${y - r * 1.35} ${x + r} ${y}Z`, 'var(--fur)') + line(`M${x - r} ${y}H${x + r}`, 3);
    case 'wink': return side < 0 ? eye('open', x, y, r, side, lx, ly) : eye('happy', x, y, r, side, lx, ly);
    case 'side': return ball(r * 0.86, r, r * 0.5, r * 0.34, 0.5);
    case 'cross': return ball(r * 0.9, r, r * 0.44, -side * r * 0.36, 0);
    case 'stars': return star(x, y, r * 1.35, INK) + star(x, y, r * 0.95, GOLD);
    case 'hearts': return heart(x, y, r * 1.02, INK) + heart(x, y, r * 0.78);
    case 'spiral': return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="2.4"/>` + line(`M${x} ${y}q3 -2 3 2q-1 5 -6 2q-4 -7 3 -9q10 0 8 9q-3 9 -12 5`, 2);
  }
}

function brow(kind: Brow, g: Geometry): string {
  if (kind === 'none') return '';
  return [-1, 1].map((side) => {
    const x = g.x + side * g.gap, y = g.y - g.r - 6, w = g.r * 0.95;
    const [inner, outer] = { flat: [0, 0], up: [-5, -5], down: [5, -2], sad: [-5, 2], one: side < 0 ? [-6, -6] : [2, 2] }[kind];
    return line(`M${x - side * w} ${y + inner}Q${x} ${y + (inner + outer) / 2 - 3} ${x + side * w} ${y + outer}`, 3.2);
  }).join('');
}

/** `open` (0…1) widens the shapes that can open, so a singer's mouth follows the voice. */
export function mouth(kind: Mouth, x: number, y: number, open = 0.6): string {
  const o = 0.55 + open * 0.75;
  const cave = (d: string, tongue = true, id = '') => `<path d="${d}" fill="${MOUTH}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>${tongue ? fill(id, PINK) : ''}`;
  switch (kind) {
    case 'smile': return line(`M${x - 11} ${y - 2}Q${x} ${y + 10} ${x + 11} ${y - 2}`);
    case 'grin': return cave(`M${x - 15} ${y - 3}Q${x} ${y + 2} ${x + 15} ${y - 3}Q${x + 11} ${y + 15 * o} ${x} ${y + 15 * o}Q${x - 11} ${y + 15 * o} ${x - 15} ${y - 3}Z`, true, `M${x - 7} ${y + 12 * o}Q${x} ${y + 4 * o} ${x + 7} ${y + 12 * o}Q${x} ${y + 16 * o} ${x - 7} ${y + 12 * o}Z`);
    case 'laugh': return cave(`M${x - 17} ${y - 4}H${x + 17}Q${x + 15} ${y + 20 * o} ${x} ${y + 20 * o}T${x - 17} ${y - 4}Z`, true, `M${x - 9} ${y + 15 * o}Q${x} ${y + 5 * o} ${x + 9} ${y + 15 * o}Q${x} ${y + 22 * o} ${x - 9} ${y + 15 * o}Z`) + fill(`M${x - 14} ${y - 3}H${x + 14}V${y + 2}H${x - 14}Z`, '#fff');
    case 'ah': return cave(`M${x} ${y - 7}C${x + 15} ${y - 7} ${x + 12} ${y + 19 * o} ${x} ${y + 19 * o}S${x - 15} ${y - 7} ${x} ${y - 7}Z`, true, `M${x - 7} ${y + 13 * o}Q${x} ${y + 6 * o} ${x + 7} ${y + 13 * o}Q${x} ${y + 20 * o} ${x - 7} ${y + 13 * o}Z`);
    case 'oh': return cave(`M${x} ${y - 4}c${11} 0 ${11} ${16 * o} 0 ${16 * o}s-11 ${-16 * o} 0 ${-16 * o}Z`, false);
    case 'oo': return `<circle cx="${x}" cy="${y + 3}" r="${2.5 + 4 * o}" fill="${MOUTH}" stroke="${INK}" stroke-width="3.2"/>`;
    case 'ee': return cave(`M${x - 17} ${y - 2}Q${x} ${y - 6} ${x + 17} ${y - 2}Q${x + 10} ${y + 11 * o} ${x} ${y + 11 * o}T${x - 17} ${y - 2}Z`, false) + fill(`M${x - 13} ${y - 3}Q${x} ${y - 5} ${x + 13} ${y - 3}L${x + 10} ${y + 2}H${x - 10}Z`, '#fff');
    case 'tongue': return line(`M${x - 12} ${y - 1}Q${x} ${y + 8} ${x + 12} ${y - 1}`) + `<path d="M${x - 1} ${y + 4}q0 12 7 12t6 -13" fill="${PINK}" stroke="${INK}" stroke-width="2.4"/>` + line(`M${x + 5.500} ${y + 5}v6`, 1.6);
    case 'grit': return `<rect x="${x - 15}" y="${y - 3}" width="30" height="12" rx="6" fill="#fff" stroke="${INK}" stroke-width="2.6"/>` + line(`M${x - 14} ${y + 3}H${x + 14}M${x - 5} ${y - 3}v12M${x + 5} ${y - 3}v12`, 1.6);
    case 'wavy': return line(`M${x - 13} ${y + 2}q4 -6 8 0t8 0t8 0`);
    case 'smirk': return line(`M${x - 8} ${y + 3}Q${x + 6} ${y + 7} ${x + 13} ${y - 5}`) + line(`M${x + 11} ${y - 8}q5 1 5 6`, 2);
    case 'cat': return line(`M${x - 13} ${y - 2}q3 9 13 1q10 8 13 -1`);
    case 'whistle': return `<circle cx="${x + 7}" cy="${y + 2}" r="4" fill="${MOUTH}" stroke="${INK}" stroke-width="3"/>` + line(`M${x + 18} ${y}q6 -3 9 -9`, 2);
    case 'gasp': return cave(`M${x - 8} ${y + 10}Q${x - 6} ${y - 7} ${x} ${y - 7}T${x + 8} ${y + 10}Z`, false);
    case 'flat': return line(`M${x - 9} ${y + 2}H${x + 9}`);
    case 'pout': return line(`M${x - 9} ${y + 6}Q${x} ${y - 5} ${x + 9} ${y + 6}`);
    case 'shout': return cave(`M${x - 14} ${y - 7}Q${x} ${y - 2} ${x + 14} ${y - 7}Q${x + 19} ${y + 20 * o} ${x} ${y + 20 * o}T${x - 14} ${y - 7}Z`, true, `M${x - 9} ${y + 14 * o}Q${x} ${y + 3 * o} ${x + 9} ${y + 14 * o}Q${x} ${y + 23 * o} ${x - 9} ${y + 14 * o}Z`);
    case 'zip': return line(`M${x - 15} ${y + 2}H${x + 12}`) + line(`M${x - 10} ${y - 2}v8M${x - 3} ${y - 2}v8M${x + 4} ${y - 2}v8`, 2) + `<rect x="${x + 12}" y="${y - 2}" width="6" height="8" rx="2" fill="${GOLD}" stroke="${INK}" stroke-width="1.6"/>`;
    case 'yawn': return cave(`M${x} ${y - 7}c13 0 11 21 0 21s-13 -21 0 -21Z`, false) + fill(`M${x - 6} ${y + 9}q6 -7 12 0q-6 8 -12 0Z`, PINK);
  }
}

function extra(kind: Extra, g: Geometry): string {
  const cheek = (side: number) => `<ellipse cx="${g.x + side * (g.gap + g.r + 1)}" cy="${g.y + g.r + 5}" rx="7" ry="4.500" fill="${PINK}" opacity="${kind === 'blush' || kind === 'heart' ? 0.9 : 0.4}"/>`;
  const out = g.x + g.gap + g.r + 14, up = g.y - g.r - 12;
  const cheeks = cheek(-1) + cheek(1);
  switch (kind) {
    case 'sweat': return cheeks + `<path d="M${out} ${up}q9 13 0 17q-9 -4 0 -17Z" fill="${BLUE}" stroke="${INK}" stroke-width="2"/>`;
    case 'notes': return cheeks + `<g class="float">${line(`M${out + 2} ${up + 4}v-18l13 -4v18`, 2.6, CREAM)}${dot(out - 2, up + 5, 5, CREAM)}${dot(out + 11, up + 1, 5, CREAM)}</g>`;
    case 'sparkle': return cheeks + `<g class="float">${star(out + 4, up, 9, GOLD, 0.25, 4)}${star(g.x - g.gap - g.r - 18, up + 14, 6, CREAM, 0.25, 4)}</g>`;
    case 'zzz': return cheeks + `<g class="float">${line(`M${out - 4} ${up + 6}h10l-10 10h10M${out + 10} ${up - 12}h7l-7 7h7`, 2.6, CREAM)}</g>`;
    case 'heart': return cheeks + `<g class="float">${heart(out + 4, up, 8)}${heart(out + 16, up - 14, 5)}</g>`;
    case 'vein': return cheeks + line(`M${out - 6} ${up + 2}q6 1 7 -6M${out + 7} ${up - 4}q0 6 7 7M${out + 14} ${up + 9}q-7 0 -7 7M${out} ${up + 16}q0 -7 -6 -8`, 3, RED);
    case 'tear': return cheeks + `<path d="M${g.x - g.gap - 2} ${g.y + g.r - 1}q8 13 0 16q-8 -3 0 -16Z" fill="${BLUE}" stroke="${INK}" stroke-width="1.6"/>`;
    case 'steam': return cheeks + `<g class="float">${line(`M${out - 6} ${up}q-7 -9 1 -16q7 -6 0 -13M${out + 8} ${up + 4}q-7 -9 1 -16`, 3.4, CREAM)}</g>`;
    default: return cheeks;
  }
}

/** The whole face as SVG. */
export function drawFace(f: Face, g: Geometry, look: { x: number; y: number }, open: number): string {
  return extra(f.extra, g)
    + [-1, 1].map((side) => eye(f.eyes, g.x + side * g.gap, g.y, g.r, side, look.x, look.y)).join('')
    + brow(f.brows, g) + mouth(f.mouth, g.x, g.mouth, open);
}
