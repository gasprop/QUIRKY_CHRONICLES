/**
 * The band, drawn in code. Each player moves with --l, the loudness of their own stem (0 to 1),
 * set from outside every frame. Classes: .nod sways, .hit and .hit2 swing, .sing opens, .hop bounces, .kit is the instrument.
 */
import type { ReactElement } from 'react';

const INK = '#1c2b29', CREAM = '#f3efe4', WOOD = '#b8742e', GOLD = '#e0a93c';

/** Head and shoulders. `hair` picks the silhouette so no two look alike. */
function Person({ x, y, skin, shirt, hair, mouth = true }: { x: number; y: number; skin: string; shirt: string; hair: number; mouth?: boolean }) {
  return (
    <g>
      <path d={`M${x - 20} ${y + 56}Q${x - 20} ${y + 17} ${x} ${y + 15}Q${x + 20} ${y + 17} ${x + 20} ${y + 56}Z`} fill={shirt} />
      <g className="nod" style={{ transformOrigin: `${x}px ${y + 14}px` }}>
        <circle cx={x} cy={y} r="15" fill={skin} />
        {hair === 0 && <path d={`M${x - 16} ${y + 8}C${x - 24} ${y - 26} ${x + 24} ${y - 26} ${x + 16} ${y + 8}C${x + 14} ${y - 8} ${x + 2} ${y - 6} ${x - 6} ${y - 12}C${x - 10} ${y - 6} ${x - 15} ${y - 4} ${x - 16} ${y + 8}Z`} fill={INK} />}
        {hair === 1 && <><path d={`M${x - 16} ${y - 3}Q${x} ${y - 30} ${x + 16} ${y - 3}Z`} fill="#a43d30" /><rect x={x - 17} y={y - 6} width="34" height="5" rx="2.5" fill={CREAM} /></>}
        {hair === 2 && <><circle cx={x} cy={y - 17} r="8" fill={INK} /><path d={`M${x - 15} ${y}Q${x - 16} ${y - 18} ${x} ${y - 15}Q${x + 16} ${y - 18} ${x + 15} ${y}Q${x} ${y - 9} ${x - 15} ${y}Z`} fill={INK} /></>}
        {hair === 3 && <><ellipse cx={x} cy={y - 12} rx="21" ry="5" fill={INK} /><path d={`M${x - 11} ${y - 13}Q${x - 9} ${y - 30} ${x} ${y - 27}Q${x + 9} ${y - 30} ${x + 11} ${y - 13}Z`} fill={INK} /></>}
        {hair === 4 && [-12, -4, 5, 13, -15, 15].map((d, i) => <circle key={i} cx={x + d} cy={y - (i < 4 ? 12 : 3)} r="7" fill="#4a2a1a" />)}
        {hair === 5 && <path d={`M${x - 16} ${y + 18}C${x - 22} ${y - 24} ${x + 22} ${y - 24} ${x + 16} ${y + 18}L${x + 11} ${y - 5}Q${x} ${y - 14} ${x - 11} ${y - 5}Z`} fill="#6b2f22" />}
        <path d={`M${x - 8} ${y - 1}q3 -3 6 0M${x + 2} ${y - 1}q3 -3 6 0`} fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
        <circle cx={x - 8} cy={y + 5} r="2.6" fill="#d9583f" opacity=".35" /><circle cx={x + 8} cy={y + 5} r="2.6" fill="#d9583f" opacity=".35" />
        {mouth && <path d={`M${x - 4} ${y + 6}q4 4 8 0`} fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />}
      </g>
    </g>
  );
}

const DRAWINGS: Record<string, () => ReactElement> = {
  vocals: () => (
    <>
      <Person x={46} y={36} skin="#c9855a" shirt="#a43d30" hair={5} mouth={false} />
      <ellipse className="sing" cx="46" cy="43" rx="3.6" ry="3.4" fill="#4a1a14" style={{ transformOrigin: '46px 43px' }} />
      <g className="kit" style={{ transformOrigin: '66px 112px' }}>
        <path d="M70 112V62L60 52M58 112h24" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
        <rect x="50" y="43" width="13" height="17" rx="6.5" fill={INK} transform="rotate(-40 56 51)" />
      </g>
      <path className="hit" d="M32 70Q42 82 62 66" fill="none" stroke="#c9855a" strokeWidth="7" strokeLinecap="round" style={{ transformOrigin: '32px 70px' }} />
      <g className="air" fill="#a43d30"><path d="M14 30v-13l10 -3v13" fill="none" stroke="#a43d30" strokeWidth="2.2" /><ellipse cx="11" cy="30" rx="4" ry="3" /><ellipse cx="21" cy="27" rx="4" ry="3" /><path d="M86 24v-12q6 1 6 7" fill="none" stroke="#a43d30" strokeWidth="2.2" /><ellipse cx="83" cy="24" rx="4" ry="3" /></g>
    </>
  ),
  drums: () => (
    <>
      <Person x={50} y={32} skin="#e2a878" shirt="#c48a1c" hair={1} />
      <g className="kit">
        <g className="hop" style={{ transformOrigin: '50px 108px' }}>
          <circle cx="50" cy="88" r="22" fill={CREAM} stroke="#a43d30" strokeWidth="5" />
          <path d={'M50 76l3.5 8 8.500 .8-6.500 5.700 2 8.500-7.500-4.500-7.500 4.500 2-8.500-6.500-5.700 8.500-.8z'} fill={GOLD} />
        </g>
        <ellipse cx="22" cy="78" rx="14" ry="5" fill={CREAM} stroke={INK} strokeWidth="2" /><path d="M9 78v10q13 7 26 0V78M22 92v18" fill="none" stroke={INK} strokeWidth="2.5" />
        <path d="M80 62v48M72 110h16" stroke={INK} strokeWidth="2.5" /><ellipse className="shake" cx="80" cy="62" rx="16" ry="4" fill={GOLD} stroke={INK} strokeWidth="1.5" style={{ transformOrigin: '80px 62px' }} />
      </g>
      <g className="hit" style={{ transformOrigin: '34px 66px' }}><path d="M34 66L22 58" stroke="#e2a878" strokeWidth="7" strokeLinecap="round" /><path d="M22 58L8 68" stroke={WOOD} strokeWidth="3" strokeLinecap="round" /></g>
      <g className="hit2" style={{ transformOrigin: '66px 66px' }}><path d="M66 66L76 54" stroke="#e2a878" strokeWidth="7" strokeLinecap="round" /><path d="M76 54L90 52" stroke={WOOD} strokeWidth="3" strokeLinecap="round" /></g>
    </>
  ),
  bass: () => (
    <>
      <Person x={38} y={30} skin="#8d5a3b" shirt="#24565a" hair={3} />
      <g className="kit" style={{ transformOrigin: '62px 112px' }}>
        <g className="hop" style={{ transformOrigin: '62px 90px' }}>
          <path d="M62 58C46 58 46 72 52 77C38 82 40 112 62 112S86 82 72 77C78 72 78 58 62 58Z" fill={WOOD} stroke={INK} strokeWidth="2" />
          <path d="M53 86q-4 8 1 16M71 86q4 8 -1 16" fill="none" stroke={INK} strokeWidth="1.8" />
        </g>
        <rect x="59.500" y="14" width="5" height="62" fill={INK} /><circle cx="62" cy="11" r="5" fill={WOOD} stroke={INK} strokeWidth="2" />
        <path d="M60.500 16V100M63.500 16V100" stroke={CREAM} strokeWidth=".8" /><rect x="55" y="98" width="14" height="4" fill={INK} />
      </g>
      <path d="M24 58Q34 34 60 36" fill="none" stroke="#8d5a3b" strokeWidth="7" strokeLinecap="round" />
      <path className="hit" d="M26 66Q40 90 60 84" fill="none" stroke="#8d5a3b" strokeWidth="7" strokeLinecap="round" style={{ transformOrigin: '26px 66px' }} />
    </>
  ),
  guitar: () => (
    <>
      <Person x={50} y={32} skin="#d99a6c" shirt="#3f5540" hair={4} />
      <g className="kit" style={{ transformOrigin: '46px 84px' }}>
        <path d="M54 80L92 50" stroke="#5a3418" strokeWidth="7" /><path d="M88 46l10 2-5 10z" fill={INK} />
        <path d="M46 68C36 66 34 76 36 80C20 80 18 108 40 110S64 96 58 86C66 76 54 66 46 68Z" fill="#c8452f" stroke={INK} strokeWidth="2" />
        <circle cx="45" cy="87" r="7" fill={INK} /><path d="M32 96l12 8M40 91L93 51" stroke={CREAM} strokeWidth="1.400" />
      </g>
      <path d="M68 58Q82 74 78 62" fill="none" stroke="#d99a6c" strokeWidth="7" strokeLinecap="round" />
      <g className="hit2" style={{ transformOrigin: '32px 62px' }}><path d="M32 62Q16 84 42 90" fill="none" stroke="#d99a6c" strokeWidth="7" strokeLinecap="round" /></g>
    </>
  ),
  piano: () => (
    <>
      <Person x={50} y={32} skin="#b9744c" shirt="#3d4f78" hair={2} />
      <g className="kit">
        <path d="M14 112L30 82M86 112L70 82" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        <rect x="6" y="74" width="88" height="20" rx="4" fill={INK} />
        <rect x="10" y="80" width="80" height="11" fill={CREAM} />
        {Array.from({ length: 11 }, (_, i) => <path key={i} d={`M${17 + i * 6.6} 80v11`} stroke={INK} strokeWidth=".8" />)}
        {[0, 1, 3, 4, 5, 7, 8].map((i) => <rect key={i} x={15 + i * 8.6} y="80" width="4.500" height="6.500" fill={INK} />)}
      </g>
      <g className="hit" style={{ transformOrigin: '32px 62px' }}><path d="M32 62Q22 70 32 78" fill="none" stroke="#b9744c" strokeWidth="7" strokeLinecap="round" /></g>
      <g className="hit2" style={{ transformOrigin: '68px 62px' }}><path d="M68 62Q78 70 68 78" fill="none" stroke="#b9744c" strokeWidth="7" strokeLinecap="round" /></g>
    </>
  ),
  other: () => (
    <>
      <Person x={42} y={32} skin="#e8b48c" shirt="#73335e" hair={0} mouth={false} />
      <g className="kit" style={{ transformOrigin: '42px 46px' }}>
        <g className="hop" style={{ transformOrigin: '42px 46px' }}>
          <path d="M42 46L56 52L62 92Q64 108 76 104Q86 100 84 80" fill="none" stroke={GOLD} strokeWidth="9" strokeLinecap="round" />
          <ellipse cx="84" cy="78" rx="10" ry="4.500" fill={GOLD} stroke={INK} strokeWidth="2" />
          {[64, 73, 82].map((y, i) => <circle key={y} cx={58 + i * 1.400} cy={y} r="2.400" fill={CREAM} />)}
        </g>
      </g>
      <path d="M26 62Q40 82 58 70M58 62Q70 66 62 82" fill="none" stroke="#e8b48c" strokeWidth="7" strokeLinecap="round" />
      <g className="air" fill="none" stroke="#73335e" strokeWidth="2.400" strokeLinecap="round"><path d="M88 66q6 -8 0 -16M94 72q11 -14 0 -30" /></g>
    </>
  ),
};

export function Musician({ stem }: { stem: string }) {
  const Draw = DRAWINGS[stem] ?? DRAWINGS.other;
  return (
    <svg viewBox="0 0 100 116" aria-hidden="true">
      <ellipse cx="50" cy="111" rx="40" ry="4.500" fill={INK} opacity=".14" />
      <Draw />
    </svg>
  );
}
