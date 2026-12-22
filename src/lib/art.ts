/** Code-drawn artwork: each song gets its own colours and line-work, used as cover and lyrics backdrop. */
const PALETTES = [
  { deep: '#21382c', mid: '#3a5c43', accent: '#c9963a' }, // forest
  { deep: '#6a251e', mid: '#96392d', accent: '#e2b45a' }, // brick
  { deep: '#16343a', mid: '#27555c', accent: '#d9825b' }, // teal ink
  { deep: '#232944', mid: '#3a466e', accent: '#d8a05a' }, // indigo
  { deep: '#3e2a1b', mid: '#66452b', accent: '#c8553f' }, // umber
  { deep: '#38391b', mid: '#5a5b2a', accent: '#d2704f' }, // olive
];

export interface Art { deep: string; accent: string; image: string }

const cache = new Map<string, Art>();

export function songArt(slug: string, index: number): Art {
  const key = `${slug}:${index}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let seed = 2166136261;
  for (const ch of slug) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const p = PALETTES[index % PALETTES.length];
  const n = (min: number, max: number) => Math.round(min + rnd() * (max - min));

  // large soft shapes
  const blob = (color: string, opacity: number) =>
    `<circle cx="${n(0, 800)}" cy="${n(0, 800)}" r="${n(180, 330)}" fill="${color}" opacity="${opacity}"/>`;
  // vinyl grooves / contour rings
  const rings = (cx: number, cy: number, color: string) =>
    Array.from({ length: 11 }, (_, i) =>
      `<ellipse cx="${cx}" cy="${cy}" rx="${34 + i * 27}" ry="${28 + i * 23}" transform="rotate(${n(-25, 25)} ${cx} ${cy})" fill="none" stroke="${color}" stroke-width="1.6" stroke-dasharray="${n(90, 260)} ${n(6, 22)}" opacity="${(0.34 - i * 0.022).toFixed(2)}"/>`,
    ).join('');
  // flowing sound-wave lines
  const y = n(380, 620), amp = n(30, 100), len = n(140, 260);
  const waves = Array.from({ length: 7 }, (_, i) =>
    `<path d="M-40 ${y + i * 22}Q${len / 2} ${y - amp + i * 22} ${len} ${y + i * 22}${`t${len} 0`.repeat(6)}" fill="none" stroke="${i % 3 ? '#efe6cf' : p.accent}" stroke-width="1.8" opacity="${(0.26 - i * 0.025).toFixed(2)}"/>`,
  ).join('');

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice"><rect width="800" height="800" fill="${p.deep}"/>` +
    blob(p.mid, 0.75) + blob(p.mid, 0.45) + blob(p.accent, 0.16) +
    rings(n(80, 720), n(60, 300), '#efe6cf') + rings(n(80, 720), n(500, 760), p.accent) + waves + '</svg>';
  const art = { deep: p.deep, accent: p.accent, image: `url("data:image/svg+xml,${encodeURIComponent(svg)}")` };
  cache.set(key, art);
  return art;
}
