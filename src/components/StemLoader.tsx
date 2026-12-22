import type { CSSProperties } from 'react';

// the liquid's colour and the little listener's mood, by how full it is
const STAGES = [
  { upTo: 0.2, color: '#a43d30', mood: 'sleepy' },
  { upTo: 0.45, color: '#c47f17', mood: 'awake' },
  { upTo: 0.7, color: '#3f5540', mood: 'happy' },
  { upTo: 0.9, color: '#24565a', mood: 'singing' },
  { upTo: Infinity, color: '#a43d30', mood: 'thrilled' },
] as const;

function Face({ mood }: { mood: (typeof STAGES)[number]['mood'] }) {
  const closed = mood === 'sleepy' || mood === 'thrilled';
  return (
    <g className="loader-face">
      {closed ? (
        <path className="line" d={mood === 'sleepy' ? 'M39 70q6 5 12 0M69 70q6 5 12 0' : 'M39 72q6-9 12 0M69 72q6-9 12 0'} />
      ) : (
        <g className="eyes">
          <circle cx="45" cy="70" r="7.5" fill="#fbf5e6" /><circle cx="75" cy="70" r="7.5" fill="#fbf5e6" />
          <circle cx="46" cy="71" r="3.8" fill="#1c2b29" /><circle cx="76" cy="71" r="3.8" fill="#1c2b29" />
        </g>
      )}
      {mood === 'sleepy' && <circle className="solid" cx="60" cy="90" r="4" />}
      {mood === 'awake' && <path className="line" d="M52 90h16" />}
      {mood === 'happy' && <path className="line" d="M48 86q12 12 24 0" />}
      {mood === 'singing' && <ellipse className="solid singing" cx="60" cy="90" rx="7" ry="9" />}
      {mood === 'thrilled' && <><path className="solid" d="M45 84h30q-3 18-15 18t-15-18z" /><path d="M52 98q8-8 16 0-8 6-16 0z" fill="#e8836f" /></>}
      {closed && mood === 'thrilled' && <g fill="#e8836f" opacity=".85"><ellipse cx="34" cy="84" rx="6" ry="4" /><ellipse cx="86" cy="84" rx="6" ry="4" /></g>}
    </g>
  );
}

/** Lies over the video until the stems are in: a little listener that fills up like a glass. */
export function StemLoader({ progress, deck }: { progress: number; deck: boolean }) {
  const p = Math.min(1, Math.max(0, progress));
  const { color, mood } = STAGES.find((s) => p < s.upTo)!;
  const level = 120 - p * 88; // the body runs from y=32 to y=120
  return (
    <div className="stem-loader" style={{ '--liquid': color, '--full': `${Math.round(p * 100)}%` } as CSSProperties} data-mood={mood} aria-hidden="true">
      <svg viewBox="0 0 120 126">
        <defs><clipPath id="loader-body"><circle cx="60" cy="76" r="44" /></clipPath></defs>
        <circle cx="60" cy="76" r="44" fill="#fbf5e6" />
        <path className="pour" d={`M60 0V${Math.max(34, level)}`} />
        <g clipPath="url(#loader-body)">
          <g className="liquid" style={{ transform: `translateY(${level}px)` }}>
            <path className="wave back" d="M-80 0q20-9 40 0t40 0 40 0 40 0 40 0 40 0V110H-80z" />
            <path className="wave" d="M-80 2q20 8 40 0t40 0 40 0 40 0 40 0 40 0V110H-80z" />
            <g className="bubbles" fill="#fbf5e6"><circle cx="38" cy="34" r="2.5" /><circle cx="70" cy="48" r="1.8" /><circle cx="86" cy="28" r="3" /></g>
          </g>
          <path className="pour" d={`M60 30V${Math.max(34, level)}`} />
        </g>
        <circle cx="60" cy="76" r="44" fill="none" stroke="#1c2b29" strokeWidth="4" />
        <path d="M14 74C10 6 110 6 106 74" fill="none" stroke="#1c2b29" strokeWidth="6" strokeLinecap="round" />
        <g fill="#a43d30" stroke="#1c2b29" strokeWidth="3"><rect x="5" y="62" width="17" height="30" rx="8" /><rect x="98" y="62" width="17" height="30" rx="8" /></g>
        <Face mood={mood} />
        {mood === 'sleepy' && <text className="zz" x="98" y="34">z z</text>}
      </svg>
      <p className="loader-title"><span>Downloading stems</span><i>.</i><i>.</i><i>.</i></p>
      <p className="loader-note">{Math.round(p * 100)}%{deck ? ' · full mix is playing' : p >= 0.9 ? ' · almost there' : ''}</p>
    </div>
  );
}
