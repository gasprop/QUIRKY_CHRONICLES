/** Code-drawn artwork for the first TOTAL songs, then Ink Atlas files (public/art/<id>.svg) after that. */
import { DESIGNS, type Rand, type Style } from './designs';
import { INK_IDS } from './inkManifest';

export { INK_IDS };
/** Ink Atlas artworks, served as static files and fetched only when a tile scrolls into view. */
export const INK_TOTAL = INK_IDS.length;

const PALETTES = [
  { deep: '#21382c', mid: '#3f6b4c', accent: '#d9a23c', light: '#efe6cf' }, // forest
  { deep: '#6a251e', mid: '#a43d30', accent: '#eab85a', light: '#f6e7cc' }, // brick
  { deep: '#14343c', mid: '#24626b', accent: '#e8835a', light: '#eee6d2' }, // teal ink
  { deep: '#232947', mid: '#414f84', accent: '#e6a85c', light: '#f1e6d4' }, // indigo
  { deep: '#44230f', mid: '#8a4b23', accent: '#e0654a', light: '#f4e3c8' }, // umber
  { deep: '#33361a', mid: '#696b2c', accent: '#e07a55', light: '#f0e9c9' }, // olive
  { deep: '#3d1c34', mid: '#73335e', accent: '#e99a6b', light: '#f5e3d8' }, // plum
  { deep: '#1d2526', mid: '#46585a', accent: '#cf4f3c', light: '#e9e1cc' }, // charcoal
];

const many = (count: number, f: (i: number) => string) => Array.from({ length: count }, (_, i) => f(i)).join('');
const circle = (cx: number, cy: number, r: number, fill: string, extra = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra}/>`;
const ring = (cx: number, cy: number, r: number, stroke: string, width: number, extra = '') =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;

const ORIGINALS: Style[] = [
  // giant record
  (p, n) => {
    const cx = n(480, 620), cy = n(260, 360);
    return circle(cx, cy, 390, '#14110f') + many(16, (i) => ring(cx, cy, 160 + i * 14, p.light, i % 4 ? 1.2 : 2.5, `opacity=".16" stroke-dasharray="${n(200, 700)} ${n(8, 40)}"`)) +
      circle(cx, cy, 140, p.accent) + circle(cx, cy, 96, p.mid) + circle(cx, cy, 18, p.light) +
      `<path d="M${cx} ${cy}L${cx - 390} ${cy - 120}A408 408 0 0 1 ${cx - 280} ${cy - 297}Z" fill="${p.light}" opacity=".09"/>`;
  },
  // sunburst
  (p, n) => {
    const cx = n(280, 520), cy = n(470, 560);
    return many(24, (i) => {
      const a = (i / 24) * Math.PI * 2, b = a + Math.PI / 24;
      return `<path d="M${cx} ${cy}L${cx + 1200 * Math.cos(a)} ${cy + 1200 * Math.sin(a)}L${cx + 1200 * Math.cos(b)} ${cy + 1200 * Math.sin(b)}Z" fill="${p.mid}" opacity=".85"/>`;
    }) + circle(cx, cy, 230, p.deep) + circle(cx, cy, 200, p.accent) + many(5, (i) => `<rect x="${cx - 230}" y="${cy + 26 + i * 40}" width="460" height="${9 + i * 4}" fill="${p.deep}"/>`);
  },
  // equaliser skyline
  (p, n) => circle(n(200, 600), n(170, 260), n(90, 130), p.accent) +
    many(13, (i) => { const h = n(130, 520); return `<rect x="${i * 62 + 4}" y="${800 - h}" width="50" height="${h + 40}" rx="25" fill="${i % 3 === 0 ? p.light : p.mid}" opacity="${i % 3 === 0 ? 0.85 : 1}"/>`; }) +
    many(40, () => circle(n(0, 800), n(0, 330), n(2, 4), p.light, 'opacity=".7"')),
  // seventies arches
  (p, n) => {
    const cx = n(300, 500), colors = [p.accent, p.light, p.mid, p.accent, p.deep, p.light, p.mid];
    return many(7, (i) => `<path d="M${cx - (400 - i * 52)} 820V430a${400 - i * 52} ${400 - i * 52} 0 0 1 ${(400 - i * 52) * 2} 0v390Z" fill="${colors[i]}"/>`) +
      many(3, (i) => circle(n(60, 740), n(50, 170), 14 + i * 8, p.light, 'opacity=".8"'));
  },
  // layered hills
  (p, n) => circle(n(180, 620), n(200, 300), n(110, 160), p.light, 'opacity=".9"') +
    many(6, (i) => {
      const y = 330 + i * 82;
      return `<path d="M0 ${y}C${n(100, 250)} ${y - n(40, 150)} ${n(300, 420)} ${y + n(20, 100)} 520 ${y - n(0, 60)}S${n(700, 780)} ${y - n(20, 110)} 800 ${y - n(0, 50)}V800H0Z" fill="${[p.mid, p.accent, p.deep, p.mid, p.accent, p.deep][i]}" stroke="${p.light}" stroke-width="3" stroke-opacity=".5"/>`;
    }),
  // geometric tiles
  (p, n) => many(16, (i) => {
    const x = (i % 4) * 200, y = Math.floor(i / 4) * 200, c = [p.mid, p.accent, p.light, p.deep];
    const a = n(0, 3), b = (a + n(1, 3)) % 4, rot = n(0, 3) * 90;
    const shapes = [
      `<path d="M0 0H200A200 200 0 0 1 0 200Z"/>`,
      `<circle cx="100" cy="100" r="78"/>`,
      `<path d="M0 200A100 100 0 0 1 200 200Z"/>`,
      `<path d="M0 0L200 200H0Z"/>`,
    ];
    return `<g transform="translate(${x} ${y}) rotate(${rot} 100 100)"><rect width="200" height="200" fill="${c[a]}"/><g fill="${c[b]}">${shapes[n(0, 3)]}</g></g>`;
  }),
  // halftone burst
  (p, n) => {
    const fx = n(200, 600), fy = n(150, 450);
    return many(17 * 17, (i) => {
      const x = (i % 17) * 50, y = Math.floor(i / 17) * 50;
      const d = Math.hypot(x - fx, y - fy);
      return circle(x, y, Math.max(3, Math.round(30 - d / 19)), d < 250 ? p.accent : p.light, d < 250 ? '' : 'opacity=".55"');
    });
  },
  // flowing ribbons
  (p, n) => many(7, (i) => {
    const y = 60 + i * 115;
    return `<path d="M-60 ${y + n(-60, 60)}C${n(120, 300)} ${y - n(80, 240)} ${n(420, 640)} ${y + n(80, 240)} 860 ${y + n(-80, 80)}" fill="none" stroke="${[p.mid, p.accent, p.light, p.mid][i % 4]}" stroke-width="${n(30, 74)}" stroke-linecap="round" opacity=".92"/>`;
  }) + ring(n(150, 650), n(150, 650), n(70, 130), p.light, 10),
];

/** Deeper jewel tones for the later designs. */
const JEWELS: typeof PALETTES = [
  { deep: '#101a33', mid: '#2c3f6e', accent: '#d8ab4e', light: '#f3ead3' }, // midnight and gold
  { deep: '#3a0f1c', mid: '#7a2338', accent: '#e59a8b', light: '#f8e6da' }, // oxblood and rose
  { deep: '#0b2b24', mid: '#1f5a49', accent: '#cdb06a', light: '#f1ead2' }, // emerald and champagne
  { deep: '#17181d', mid: '#373a47', accent: '#ee6f57', light: '#f2eadd' }, // ink and coral
  { deep: '#2a1430', mid: '#553066', accent: '#f0a878', light: '#f8e7dd' }, // aubergine and peach
  { deep: '#06303a', mid: '#0f5f68', accent: '#8fd0b4', light: '#eef3e4' }, // petrol and mint
  { deep: '#232a2e', mid: '#4a575f', accent: '#f0b44a', light: '#f0ebdd' }, // slate and amber
  { deep: '#121110', mid: '#3b352e', accent: '#c9984a', light: '#f4ecd8' }, // black and ivory
];

/** Designs are numbered for good: new ones go on the end, so no song's cover ever changes. */
const FIRST = [...ORIGINALS, ...DESIGNS];
export const STYLES: Style[] = [...FIRST];
/** How many there are once all have arrived. */
export const TOTAL = 362;
let loading: Promise<void> | null = null;
/** Brings in the later designs. Needed only by the Art page, and by a catalogue longer than the first set. */
export function loadAllStyles(): Promise<void> {
  loading ??= import('./designs-more').then(({ LATER }) => { STYLES.push(...LATER); }, (e) => { loading = null; throw e; });
  return loading;
}
/** The first eight keep the colours they have always had; later ones step through the palettes differently. */
export const paletteFor = (index: number) => {
  if (index < FIRST.length) return PALETTES[index < 8 ? index : (index * 3 + Math.floor(index / 8)) % PALETTES.length];
  const i = index - FIRST.length;
  return i % 3 === 2 ? PALETTES[(i * 3 + Math.floor(i / 8)) % PALETTES.length] : JEWELS[(i * 3 + Math.floor(i / 8)) % JEWELS.length];
};

export interface Art {
  deep: string; accent: string; light: string; image: string; url: string;
  /** without the paper grain: cheap to draw, for things that move or sit in a list */
  flat: string;
  /** bare address of the small, cheap version for tiles and list covers (a 320px WebP for Ink Atlas, the grain-free drawing for generated designs); the full artwork stays in `url`/`image` */
  thumb: string;
}

/** Bounded, least-recently-used: a long scroll through a big library must not pin every cover in memory. */
const CACHE_MAX = 240;
const cache = new Map<string, Art>();

const remember = (key: string, art: Art): Art => {
  cache.set(key, art);
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return art;
};

export function songArt(slug: string, index: number): Art {
  const key = `${slug}:${index}`;
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  // past the generated set, covers are Ink Atlas files: the browser fetches one only when
  // something actually shows it (a mostly-empty cache entry here is just the address)
  if (index >= TOTAL && INK_IDS.length) {
    const p = paletteFor(index);
    const id = INK_IDS[(index - TOTAL) % INK_IDS.length];
    const origin = typeof location !== 'undefined' ? location.origin : '';
    const url = `${origin}/art/${id}.svg`;
    // small tiles and list covers show the pre-rendered 320px WebP (scripts/make-thumbs.mjs):
    // a bitmap already painted once costs nothing per scroll, unlike re-rasterizing the
    // SVG's paper-grain filter for every tile. The full SVG is for the one big view.
    const thumb = `${origin}/art-thumb/${id}.webp`;
    return remember(key, { deep: p.deep, accent: p.accent, light: p.light, url, image: `url("${url}")`, flat: `url("${thumb}")`, thumb });
  }
  let seed = 2166136261;
  for (const ch of slug) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0;
  const n: Rand = (min, max) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.round(min + (seed / 4294967296) * (max - min));
  };
  const p = paletteFor(index);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800" preserveAspectRatio="xMidYMid slice"><rect width="800" height="800" fill="${p.deep}"/>` +
    STYLES[index % STYLES.length](p, n) +
    // printed-paper grain
    `<filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 .95 0 0 0 0 .85 0 0 0 .5 -.17"/></filter><rect width="800" height="800" filter="url(#g)"/></svg>`;
  const url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  const plain = svg.slice(0, svg.lastIndexOf('<filter id="g">')) + '</svg>';
  // tiles and list covers use the grain-free drawing: at those sizes the grain is sub-pixel
  // noise, but its filter still has to be rasterized for every single tile
  const thumb = `data:image/svg+xml,${encodeURIComponent(plain)}`;
  const art = { deep: p.deep, accent: p.accent, light: p.light, url, image: `url("${url}")`, flat: `url("${thumb}")`, thumb };
  return remember(key, art);
}
