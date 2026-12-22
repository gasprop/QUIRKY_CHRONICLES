/**
 * The turntable, drawn once in a fixed 2.5D view inside a 600-wide scene: a cream deck plate on a red cabinet,
 * a steel platter with strobe dots and the controls. The record lies on the platter; the arm is drawn over it.
 */
import { grainPattern, INK } from './kit';

export const RECORD = { x: 278, y: 372, r: 160, squash: 0.43 };
const STEEL = '#c9cbc3';
const top = 'M118 280H482Q496 280 499 292L540 450Q544 466 528 466H72Q56 466 60 450L101 292Q104 280 118 280Z';

export function deckSvg(): string {
  const { x, y, r, squash } = RECORD;
  const ring = (rx: number, fill: string, dy = 0, extra = '') => `<ellipse cx="${x}" cy="${y + dy}" rx="${rx}" ry="${rx * squash}" fill="${fill}" ${extra}/>`;
  const strobe = Array.from({ length: 64 }, (_, i) => {
    const a = (i / 64) * Math.PI * 2;
    return `<circle cx="${(x + (r + 8) * Math.cos(a)).toFixed(1)}" cy="${(y + 7 + (r + 8) * squash * Math.sin(a)).toFixed(1)}" r="1.7" fill="${INK}"/>`;
  }).join('');
  const button = (cx: number, label: string, on = false) =>
    `<ellipse cx="${cx}" cy="453" rx="15" ry="7" fill="${INK}"/><ellipse cx="${cx}" cy="450" rx="15" ry="7" fill="${on ? '#e0a93c' : STEEL}" stroke="${INK}" stroke-width="1.5"/><text x="${cx}" y="453" font-size="8" font-weight="800" text-anchor="middle" fill="${INK}">${label}</text>`;
  return `<svg viewBox="0 0 600 540" overflow="visible" aria-hidden="true"><defs>${grainPattern('grain-deck')}
    <linearGradient id="plate" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#f6f2e8"/><stop offset="1" stop-color="#d6cfbb"/></linearGradient>
    <linearGradient id="cabinet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a43d30"/><stop offset="1" stop-color="#6b231b"/></linearGradient></defs>
    <ellipse cx="300" cy="512" rx="262" ry="22" fill="${INK}" opacity=".16"/>
    <path d="M60 450Q56 466 72 466H528Q544 466 540 450V486Q540 500 524 500H76Q60 500 60 486Z" fill="url(#cabinet)"/>
    <path d="M92 500h40v10q0 5-6 5h-28q-6 0-6-5ZM468 500h40v10q0 5-6 5h-28q-6 0-6-5Z" fill="${INK}"/>
    <path d="M66 473H534" stroke="#e0a93c" stroke-width="2.5"/>
    <path d="${top}" fill="url(#plate)"/><path d="${top}" fill="none" stroke="#f3efe4" stroke-width="2"/>
    ${[[118, 292], [480, 292], [82, 450], [516, 432]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx="4.5" ry="2.6" fill="${STEEL}" stroke="${INK}"/>`).join('')}
    ${ring(r + 17, '#1c2b2933', 12)}${ring(r + 15, '#6d746f', 12)}${ring(r + 15, STEEL, 5)}${ring(r + 2, '#8a908a', 4)}${strobe}
    <ellipse cx="486" cy="352" rx="30" ry="14" fill="#8a908a"/><ellipse cx="486" cy="348" rx="30" ry="14" fill="${STEEL}" stroke="${INK}" stroke-width="1.5"/>
    <path d="M497 404L507 440" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><rect x="496" y="413" width="16" height="7" rx="3" fill="#24565a" transform="rotate(-14 504 416)"/>
    ${button(110, '33', true)}${button(146, '45')}
    <circle cx="488" cy="451" r="5" data-lamp fill="#5a2620" stroke="${INK}" stroke-width="1.5"/>
    <text x="300" y="490" font-size="11" font-weight="800" letter-spacing="5" text-anchor="middle" fill="#f3efe4cc">STEM VAULT</text>
    <path d="${top}" fill="url(#grain-deck)"/><path d="M60 466H540V486Q540 500 524 500H76Q60 500 60 486Z" fill="url(#grain-deck)"/></svg>`;
}

/** The arm, from its post to the groove: `through` is 0 … 1 of the song, or null while it rests. */
export function armSvg(through: number | null): string {
  const bx = 486, by = 324;
  // a point on the record, to the right and a little to the front; it creeps inwards as the song goes on
  const reach = through == null ? 1.1 : 0.9 - through * 0.36;
  const tx = RECORD.x + RECORD.r * reach * Math.cos(0.42), ty = RECORD.y - 8 + RECORD.r * reach * RECORD.squash * Math.sin(0.42);
  const arm = `M${bx} ${by}C${bx + 14} ${by + 24} ${tx + 36} ${ty - 30} ${tx + 8} ${ty - 8}`;
  return `<path d="M486 348V${by}" stroke="${INK}" stroke-width="11" stroke-linecap="round"/><path d="M486 346V${by}" stroke="${STEEL}" stroke-width="6"/>`
    + `<path d="${arm}" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><path d="${arm}" fill="none" stroke="#eef0ea" stroke-width="4" stroke-linecap="round"/>`
    + `<path d="M${bx} ${by}L${bx - 7} ${by - 20}" stroke="${INK}" stroke-width="7"/><rect x="${bx - 19}" y="${by - 34}" width="20" height="18" rx="6" fill="#6d746f" stroke="${INK}" stroke-width="2" transform="rotate(-20 ${bx - 9} ${by - 25})"/>`
    + `<circle cx="${bx}" cy="${by}" r="9" fill="${STEEL}" stroke="${INK}" stroke-width="2"/><circle cx="${bx}" cy="${by}" r="3" fill="${INK}"/>`
    + `<g transform="translate(${tx} ${ty}) rotate(38)"><rect x="-9" y="-11" width="18" height="24" rx="4" fill="#a43d30" stroke="${INK}" stroke-width="2"/><path d="M-5 -5h10M-5 0h10" stroke="#f3efe4" stroke-width="1.5"/><path d="M9 -5h7" stroke="${INK}" stroke-width="2"/></g>`;
}
