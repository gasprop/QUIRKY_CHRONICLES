import { type CSSProperties, useEffect, useId, useRef, useState } from 'react';

// what the little listener is up to, and the colour being poured, by how full it is
const STAGES = [
  { upTo: 0.12, color: '#a43d30', mood: 'snoring' },
  { upTo: 0.25, color: '#a43d30', mood: 'yawning' },
  { upTo: 0.4, color: '#c47f17', mood: 'curious' },
  { upTo: 0.55, color: '#c47f17', mood: 'gulping' },
  { upTo: 0.7, color: '#3f5540', mood: 'yummy' },
  { upTo: 0.86, color: '#24565a', mood: 'singing' },
  { upTo: Infinity, color: '#8a3f6b', mood: 'starry' },
] as const;
type Mood = (typeof STAGES)[number]['mood'] | 'party';

const INK = '#1c2b29', CREAM = '#fbf5e6', TONGUE = '#e8836f';
const stageFor = (p: number) => STAGES.find((s) => p < s.upTo)!;

/** An open eye with a glint; the pupil can look somewhere else. */
const Eye = ({ x, dx = 1, dy = 1, r = 8.5 }: { x: number; dx?: number; dy?: number; r?: number }) => (
  <g>
    <circle cx={x} cy="68" r={r} fill={CREAM} stroke={INK} strokeWidth="1.6" />
    <g className="pupil"><circle cx={x + dx} cy={68 + dy} r="4.6" fill={INK} /><circle cx={x + dx + 1.7} cy={66.5 + dy} r="1.6" fill={CREAM} /></g>
  </g>
);
const Star = ({ x, y, s, className }: { x: number; y: number; s: number; className?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className={className} d="M0-10L2.9-3.1 10-3 4.5 1.8 6.2 9 0 5 -6.2 9-4.5 1.8-10-3-2.9-3.1z" fill="#ffd66b" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
  </g>
);
const Blush = () => <g fill={TONGUE} opacity=".8"><ellipse cx="33" cy="82" rx="6.5" ry="4" /><ellipse cx="87" cy="82" rx="6.5" ry="4" /></g>;

function Face({ mood }: { mood: Mood }) {
  return (
    <g className="loader-face">
      {mood === 'snoring' && <>
        <path className="line" d="M37 68q8 7 16 0M67 68q8 7 16 0" />
        <ellipse className="solid" cx="60" cy="90" rx="4" ry="5" />
        <circle className="snot" cx="68" cy="83" r="7" fill="#cfe4e0" stroke={INK} strokeWidth="1.5" />
      </>}
      {mood === 'yawning' && <>
        <path className="line" d="M37 69q8 5 16 0" /><Eye x={75} dy={3} />
        <path className="line" d="M38 58l14 3M68 55q8-4 15 0" />
        <g className="yawn"><ellipse className="solid" cx="60" cy="91" rx="10" ry="12" /><ellipse cx="60" cy="97" rx="6" ry="4" fill={TONGUE} /></g>
      </>}
      {mood === 'curious' && <>
        <Eye x={45} dx={0} dy={-4} /><Eye x={75} dx={0} dy={-4} r={10} />
        <path className="line brow" d="M37 56q8-4 15-1M67 50q9-7 18 0" />
        <ellipse className="solid" cx="62" cy="90" rx="4.5" ry="5.5" />
      </>}
      {mood === 'gulping' && <>
        <path className="line" d="M39 62l11 6-11 6M81 62l-11 6 11 6" />
        <g className="cheeks"><circle cx="36" cy="85" r="10" fill={TONGUE} /><circle cx="84" cy="85" r="10" fill={TONGUE} /></g>
        <path className="line" d="M49 90q4-5 8 0t8 0 8 0" />
      </>}
      {mood === 'yummy' && <>
        <Eye x={45} /><Eye x={75} /><Blush />
        <path className="line" d="M45 84q15 14 30 0" />
        <path className="lick" d="M62 90q3 13 11 7 4-5-1-10z" fill={TONGUE} stroke={INK} strokeWidth="2" />
      </>}
      {mood === 'singing' && <>
        <path className="line" d="M37 71q8-10 16 0M67 71q8-10 16 0" /><Blush />
        <g className="sing"><ellipse className="solid" cx="60" cy="90" rx="9" ry="11" /><ellipse cx="60" cy="96" rx="5" ry="3.5" fill={TONGUE} /></g>
        <g className="notes" fill={INK} fontSize="20"><text x="-6" y="46">♪</text><text x="110" y="40">♫</text></g>
      </>}
      {mood === 'starry' && <>
        <Star x={45} y={68} s={1.05} className="twinkle" /><Star x={75} y={68} s={1.05} className="twinkle" /><Blush />
        <path className="solid" d="M43 83h34q-3 19-17 19t-17-19z" /><path d="M50 97q10-9 20 0-10 7-20 0z" fill={TONGUE} />
      </>}
      {mood === 'party' && <>
        <Eye x={45} r={9.5} /><path className="line" d="M67 69q8-9 16 0" /><Blush />
        <path className="line brow" d="M36 55q9-7 18-1M66 56q9-5 17 1" />
        <path className="solid" d="M41 82h38q-2 23-19 23t-19-23z" /><path d="M49 99q11-10 22 0-11 9-22 0z" fill={TONGUE} />
        <path d="M45 83h30v5H45z" fill={CREAM} />
      </>}
    </g>
  );
}

/** A round listener in headphones being filled from a tap. `mini` leaves the tap and splashes out. */
export function Listener({ progress, done = false, mini = false }: { progress: number; done?: boolean; mini?: boolean }) {
  const clip = useId();
  const p = done ? 1 : Math.min(1, Math.max(0, progress));
  const { color, mood } = stageFor(p);
  const level = 120 - p * 88; // the body runs from y=32 to y=120
  const surface = Math.max(34, level);
  const face = done ? 'party' : mood;
  return (
    <svg className={`listener ${mini ? 'is-mini' : ''}`} viewBox={mini ? '0 14 120 112' : '-8 -16 136 142'} data-mood={face} aria-hidden="true"
      style={{ '--liquid': color, '--drop': `${surface - 8}px` } as CSSProperties}>
      <defs><clipPath id={clip}><circle cx="60" cy="76" r="44" /></clipPath></defs>
      <circle cx="60" cy="76" r="44" fill={CREAM} />
      <g clipPath={`url(#${clip})`}>
        <g className="liquid" style={{ transform: `translateY(${level}px)` }}>
          <path className="wave back" d="M-80 0q20-10 40 0t40 0 40 0 40 0 40 0 40 0V110H-80z" />
          <path className="wave" d="M-80 2q20 9 40 0t40 0 40 0 40 0 40 0 40 0V110H-80z" />
          <g className="bubbles" fill={CREAM}><circle cx="36" cy="36" r="2.5" /><circle cx="72" cy="50" r="1.8" /><circle cx="88" cy="30" r="3" /><circle cx="54" cy="22" r="1.5" /></g>
        </g>
        {!done && <path className="stream inside" d={`M60 28V${surface}`} />}
      </g>
      <circle cx="60" cy="76" r="44" fill="none" stroke={INK} strokeWidth={mini ? 6 : 4} />
      <path d="M14 74C10 6 110 6 106 74" fill="none" stroke={INK} strokeWidth={mini ? 8 : 6} strokeLinecap="round" />
      <g fill="#a43d30" stroke={INK} strokeWidth="3"><rect x="5" y="62" width="17" height="30" rx="8" /><rect x="98" y="62" width="17" height="30" rx="8" /></g>
      {!mini && <>
        {!done && <>
          <path className="stream" d="M60 2V32" /><path className="shine" d="M60 2V32" />
          <g className="drops"><path d="M50 2q5 7 0 9t0-9" /><path d="M71 2q5 7 0 9t0-9" /><path d="M55 2q4 6 0 7t0-7" /></g>
          <g transform={`translate(60 ${surface})`}>
            <ellipse className="ripple" rx="9" ry="3" /><ellipse className="ripple late" rx="9" ry="3" />
            <g className="splash"><circle r="3" /><circle r="2.2" /><circle r="2.6" /><circle r="1.8" /></g>
          </g>
        </>}
        <g className="tap" stroke={INK} strokeLinejoin="round">
          <path d="M126-9H62q-10 0-10 9v3h16V1h58z" fill="#c9bfa4" strokeWidth="2.5" />
          <path d="M84-9v-5M74-14h20" fill="none" strokeWidth="4" strokeLinecap="round" />
        </g>
      </>}
      <g key={face} className="pop"><Face mood={face} /></g>
      {face === 'snoring' && !mini && <text className="zz" x="100" y="38">z z</text>}
      {done && !mini && <g className="sparkles"><Star x={2} y={36} s={0.9} /><Star x={120} y={50} s={0.7} /><Star x={106} y={116} s={0.8} /><Star x={10} y={112} s={0.6} /></g>}
    </svg>
  );
}

/**
 * Lies over the video until what it is waiting for is in, then says so and fades away.
 * `what` names it: the separated `stems` normally, the `video` itself on a song whose stems
 * are still pending.
 */
export function StemLoader({ progress, ready, deck, what = 'stems' }: { progress: number; ready: boolean; deck: boolean; what?: 'stems' | 'video' }) {
  const [show, setShow] = useState(!ready);
  const since = useRef(performance.now());
  useEffect(() => {
    if (!ready) { since.current = performance.now(); setShow(true); return; }
    // stems that were already on the device are in before anything was drawn: no farewell for those
    const id = setTimeout(() => setShow(false), performance.now() - since.current < 400 ? 0 : 2100);
    return () => clearTimeout(id);
  }, [ready]);
  if (!show) return null;
  const p = ready ? 1 : Math.min(1, Math.max(0, progress));
  return (
    <div className={`stem-loader ${ready ? 'done' : ''}`} style={{ '--liquid': 'light-dark('+stageFor(p).color+', color-mix(in srgb, '+stageFor(p).color+' 43%, #fff1d6))', '--full': `${Math.round(p * 100)}%` } as CSSProperties} aria-hidden="true">
      <Listener progress={p} done={ready} />
      <p className="loader-title"><span>{ready ? 'Ready!' : what === 'video' ? 'Downloading video' : 'Downloading stems'}</span>{!ready && <><i>.</i><i>.</i><i>.</i></>}</p>
      <p className="loader-note">{ready ? 'Here comes your video' : `${Math.round(p * 100)}%${deck ? ' · full mix is playing' : p >= 0.86 ? ' · almost there' : ''}`}</p>
    </div>
  );
}

/** Float above the transport so loading never changes the height of the stage. */
export function StemProgress({loading,ready,progress,deck}:{
  loading:boolean; ready:boolean; progress:number; deck:boolean;
}) {
  const [visible,setVisible]=useState(false);
  useEffect(()=>{
    if(!loading&&!ready){setVisible(false);return;}
    // Skip a flash on cache hits. Only the indicator waits, never the audio.
    // In motion mode, let the actual CSS animation finish before unmounting.
    // A fixed 540ms deadline can win the race with a delayed animation frame.
    const delay=loading ? 180 : matchMedia('(prefers-reduced-motion: reduce)').matches ? 200 : 1500;
    const timer=window.setTimeout(()=>setVisible(loading),delay);
    return ()=>clearTimeout(timer);
  },[loading,ready]);
  if(!visible || (!loading && !ready))return null;
  const fraction=ready ? 1 : Math.min(.99,Math.max(0,progress));
  return <div className="stem-progress" data-done={ready||undefined} aria-hidden="true"
    onAnimationEnd={e=>{if(ready && e.target===e.currentTarget && e.animationName==='stem-dismiss')setVisible(false)}}>
    <Listener mini progress={fraction} done={ready}/>
    <div><strong>{ready?'Stems ready':deck?'Full mix playing · loading stems':'Loading stems'}</strong>
      <div className="progress-track"><span style={{transform:'scaleX('+fraction+')'}}/></div>
    </div>
    <b>{Math.round(fraction*100)}%</b>
  </div>;
}
