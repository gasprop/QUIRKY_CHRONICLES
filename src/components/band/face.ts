/**
 * One face, described by numbers instead of a set of pictures, so it can move smoothly from any expression to any
 * other: lids, gaze, brows and a mouth that can be shaped to a vowel.
 */
export const INK = '#1c2b29';

export interface Face {
  lid: number;   // 0 open … 1 shut
  gazeX: number; // -1 … 1
  gazeY: number;
  brow: number;  // -1 drawn down … 1 lifted
  knit: number;  // 0 … 1 inner ends pulled down, for effort
  smile: number; // 0 level … 1 smiling
  open: number;  // 0 lips together … 1 wide open
  wide: number;  // 0 narrow … 1 wide
  round: number; // 0 a lens shape … 1 a circle
}
export const CALM: Face = { lid: 0.1, gazeX: 0, gazeY: 0, brow: 0, knit: 0, smile: 0.6, open: 0, wide: 0.4, round: 0.2 };

/** Eye centres are x ± gap at height y; the mouth sits at (x, mouth). */
export interface Layout { x: number; y: number; gap: number; r: number; mouth: number; big?: number }

const n = (v: number) => v.toFixed(1);
const line = (d: string, w: number) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round"/>`;

function eye(f: Face, x: number, y: number, r: number, id: string): string {
  // shut: a soft curve, turned up when the face is smiling
  if (f.lid > 0.82) return line(`M${n(x - r)} ${n(y + 1)}Q${n(x)} ${n(y + 1 + (0.45 - f.smile) * r * 1.5)} ${n(x + r)} ${n(y + 1)}`, 3.4);
  const top = y - r * 1.15 + f.lid * r * 2.1;
  const px = x + f.gazeX * r * 0.3, py = y + f.gazeY * r * 0.36;
  return `<clipPath id="${id}"><path d="M${n(x - r * 1.3)} ${n(top + 3)}Q${n(x)} ${n(top - 5)} ${n(x + r * 1.3)} ${n(top + 3)}V${n(y + r * 2)}H${n(x - r * 1.3)}Z"/></clipPath>`
    + `<g clip-path="url(#${id})"><ellipse cx="${x}" cy="${y}" rx="${n(r * 0.9)}" ry="${n(r * 1.08)}" fill="#fbf8ef"/>`
    + `<circle cx="${n(px)}" cy="${n(py)}" r="${n(r * 0.6)}" fill="${INK}"/><circle cx="${n(px - r * 0.2)}" cy="${n(py - r * 0.24)}" r="${n(r * 0.2)}" fill="#fff"/></g>`
    // the edge of the upper lid
    + line(`M${n(x - r * 0.98)} ${n(Math.max(top + 2, y - r * 0.55))}Q${n(x)} ${n(top - 3)} ${n(x + r * 0.98)} ${n(Math.max(top + 2, y - r * 0.55))}`, 2.8);
}

function brows(f: Face, at: Layout): string {
  return [-1, 1].map((side) => {
    const x = at.x + side * at.gap, y = at.y - at.r - 9 - f.brow * 5, w = at.r * 0.85;
    const inner = y + f.knit * 5 - Math.max(0, f.brow) * 2, outer = y - f.knit * 2;
    return line(`M${n(x - side * w)} ${n(inner)}Q${n(x)} ${n(y - 3)} ${n(x + side * w)} ${n(outer + 1)}`, 3.6);
  }).join('');
}

function mouth(f: Face, at: Layout, id: string): string {
  const { x } = at, y = at.mouth;
  const half = 8 + f.wide * 11 - f.round * 3;
  if (f.open < 0.07) return line(`M${n(x - half * 0.85)} ${n(y - f.smile * 2)}Q${n(x)} ${n(y + f.smile * 8)} ${n(x + half * 0.85)} ${n(y - f.smile * 2)}`, 3.4);
  const height = f.open * 26;
  const top = height * (0.12 + f.round * 0.38), low = height - top;
  const k = 0.45 + f.round * 0.55; // how far the curves stay out before turning in
  const lips = `M${n(x - half)} ${n(y)}C${n(x - half * k)} ${n(y - top * 1.3)} ${n(x + half * k)} ${n(y - top * 1.3)} ${n(x + half)} ${n(y)}C${n(x + half * k)} ${n(y + low * 1.33)} ${n(x - half * k)} ${n(y + low * 1.33)} ${n(x - half)} ${n(y)}Z`;
  const inside = (height > 8 ? `<ellipse cx="${x}" cy="${n(y + low * 0.95)}" rx="${n(half * 0.62)}" ry="${n(low * 0.38)}" fill="#d8705f"/>` : '')
    + (height > 7 && f.round < 0.5 ? `<rect x="${n(x - half)}" y="${n(y - top * 1.2)}" width="${n(half * 2)}" height="${n(top * 0.55 + 3)}" fill="#fbf8ef"/>` : '');
  return `<clipPath id="${id}"><path d="${lips}"/></clipPath><path d="${lips}" fill="#3d1313"/><g clip-path="url(#${id})">${inside}</g>`
    + `<path d="${lips}" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`;
}

/** The face as SVG. `id` must be unique on the page (it names the clip shapes). */
export function drawFace(f: Face, at: Layout, id: string): string {
  const cheeks = [-1, 1].map((s) => `<ellipse cx="${at.x + s * (at.gap + at.r + 4)}" cy="${at.y + at.r + 8}" rx="8" ry="5" fill="#f0917c" opacity="${n(0.25 + f.smile * 0.3)}"/>`).join('');
  return cheeks + eye(f, at.x - at.gap, at.y, at.r, `${id}-l`) + eye(f, at.x + at.gap, at.y, at.r, `${id}-r`) + brows(f, at)
    + `<g transform="translate(${at.x} ${at.mouth}) scale(${at.big ?? 1}) translate(${-at.x} ${-at.mouth})">${mouth(f, at, `${id}-m`)}</g>`;
}
