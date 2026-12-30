import {changeVolume,level,useVolume} from '../audio/output';
import {useEffect,useRef} from 'react';
export function Volume(){
  const value=useVolume(),ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const el=ref.current!;
    const scroll=(e:WheelEvent)=>{e.preventDefault();changeVolume(level()-Math.sign(e.deltaY)*2)};
    el.addEventListener('wheel',scroll,{passive:false});
    return ()=>el.removeEventListener('wheel',scroll);
  },[]);
  return <div className="master" ref={ref}>
    <button className="icon" title={value?'Mute (M)':'Unmute (M)'} aria-label={value?'Mute':'Unmute'} onClick={()=>changeVolume()}>
      <svg width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3Z"/><path d={value?'M16 9q3 3 0 6M19 6q6 6 0 12':'M16 9l6 6m0-6-6 6'}/></svg>
    </button>
    <input aria-label="Master volume" title={value+'% · ↑ ↓'} type="range" min="0" max="100" value={value} onChange={e=>changeVolume(+e.target.value)}/>
  </div>;
}
