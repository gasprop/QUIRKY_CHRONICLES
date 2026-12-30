import {useEffect,useState} from 'react';
import {useIdle} from './hooks';
import {keepAwake,scene} from '../lib/prefs';
import {toast} from '../lib/ui';
import type {Art} from '../lib/art';

export function useListening(onSong:boolean) {
  const [full,setFull]=useState(false);
  const awake=keepAwake.use();
  useDisplayLock(awake,full && onSong && !document.fullscreenEnabled);
  useEffect(()=>{
    const sync=()=>setFull(document.fullscreenElement===document.documentElement);
    document.addEventListener('fullscreenchange',sync);
    return ()=>document.removeEventListener('fullscreenchange',sync);
  },[]);
  useEffect(()=>{
    if (!onSong && full) {
      if(document.fullscreenElement) void document.exitFullscreen().catch(()=>setFull(false));
      else setFull(false);
    }
  },[onSong,full]);
  function toggleFull(){
    if(!document.fullscreenEnabled || !document.documentElement.requestFullscreen){
      setFull(!full);
      return;
    }
    if(full) void document.exitFullscreen().catch(()=>setFull(false));
    else void document.documentElement.requestFullscreen().catch(()=>toast('Couldn’t enter full screen'));
  }
  // The idle deadline belongs to the listening session, even across track changes.
  const quiet=useIdle(full && onSong);
  return {full:full&&onSong,quiet,toggleFull};
}

export function ScenePicker(){
  const selected=scene.use();
  return <div role="group" className="scene-picker" aria-label="Listening scene">
    {(['Artwork','Lyrics','Split'] as const).map(name=>
      <button key={name} aria-pressed={name===selected} onClick={()=>scene.set(name)}>{name}</button>)}
  </div>;
}

// Sample the thumbnail itself. Atlas covers can differ from the fallback palette.
export function useLighting(art:Art,enabled:boolean) {
  const [colors,setColors]=useState([art.deep,art.accent]);
  useEffect(()=>{
    if(!enabled)return;
    let live=true;
    const img=new Image();
    img.src=art.thumb;
    void img.decode().then(()=>{
      if(!live)return;
      const c=document.createElement('canvas');
      c.width=c.height=12;
      const g=c.getContext('2d')!;
      g.drawImage(img,0,0,12,12);
      const pixels=g.getImageData(0,0,12,12).data;
      const samples:number[][]=[];
      for(let i=0;i<pixels.length;i+=4)samples.push(Array.from(pixels.slice(i,i+3)));
      const saturation=(rgb:number[])=>Math.max(...rgb)-Math.min(...rgb);
      samples.sort((a,b)=>saturation(b)-saturation(a));
      const first=samples[0];
      const contrast=(p:number[])=>saturation(p)+Math.hypot(...p.map((v,i)=>v-first[i]));
      const second=samples.reduce((best,p)=>contrast(p)>contrast(best)?p:best);
      setColors([first,second].map(p=>'rgb('+p.join(' ')+')'));
    }).catch(()=>{});
    return ()=>{live=false};
  },[art,enabled]);
  return colors;
}

// The browser releases the screen lock whenever the tab becomes hidden.
// A late request must never keep the screen on after leaving full screen.
function useDisplayLock(enabled:boolean,immersive:boolean) {
  useEffect(()=>{
    if(!enabled || !navigator.wakeLock)return;
    const mode=matchMedia('(display-mode: fullscreen)');
    let held:WakeLockSentinel|undefined;
    let pending=false,disposed=false,suspended=false;
    const wanted=()=>!disposed && !suspended && !document.hidden &&
      (immersive || !!document.fullscreenElement || mode.matches);
    const release=()=>{
      const previous=held;
      held=undefined;
      if(previous)void previous.release().catch(()=>{});
    };
    const sync=async()=>{
      if(!wanted()){release();return}
      if(pending || (held && !held.released))return;
      pending=true;
      try {
        const lock=await navigator.wakeLock.request('screen');
        if(!wanted()){await lock.release();return}
        held=lock;
        lock.addEventListener('release',()=>{if(held===lock)held=undefined},{once:true});
      } catch {
        if(wanted())toast('Your browser couldn’t keep the display awake.');
      } finally {pending=false}
    };
    const hide=()=>{suspended=true;release()};
    const show=()=>{suspended=false;void sync()};
    document.addEventListener('visibilitychange',sync);
    document.addEventListener('fullscreenchange',sync);
    mode.addEventListener('change',sync);
    window.addEventListener('pagehide',hide);
    window.addEventListener('pageshow',show);
    void sync();
    return ()=>{
      disposed=true;
      document.removeEventListener('visibilitychange',sync);
      document.removeEventListener('fullscreenchange',sync);
      mode.removeEventListener('change',sync);
      window.removeEventListener('pagehide',hide);
      window.removeEventListener('pageshow',show);
      release();
    };
  },[enabled,immersive]);
}
