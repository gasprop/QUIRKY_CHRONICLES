import {useLayoutEffect,useRef} from 'react';
import {freshUrl} from '../lib/catalog';
import {readSong,type Transition} from '../lib/prefs';
import type {Song} from '../lib/types';
import {versionFor, savedMix} from '../lib/offline';
import {audioContext,audioDeck} from './context';
import {Engine} from './engine';
import {loadStems} from './load';

export function makeEngine(song:Song) {
  const e=new Engine(audioContext(),audioDeck());
  e.duration=song.durationMs/1000;
  const kept=readSong(song.slug);
  e.volume=kept.volume??{};
  e.mute=new Set(kept.mute);
  e.solo=new Set(kept.solo);
  if(kept.rate && kept.rate>=.5 && kept.rate<=1.5)e.rate=kept.rate;
  return e;
}

export function timing(mode:Transition,left:number,duration:number) {
  // Keep at least half of short songs outside the overlap.
  const fade=mode==='crossfade'?Math.min(3,duration/2):0;
  return {delay:Math.max(0,left-fade),fade:Math.max(0,Math.min(left,fade))};
}

async function prepare(e:Engine,song:Song,signal:AbortSignal) {
  const url=(song.paths.mp3 && freshUrl(song.paths.mp3,versionFor(song)));
  if(e.neutral && url) {
    let bytes=await savedMix(song);
    if(!bytes){
      if(!navigator.onLine)throw Error('Offline');
      const r=await fetch(url,{signal});
      if(!r.ok)throw Error('Mix unavailable');
      bytes=await r.arrayBuffer();
    }
    const mix=await e.ctx.decodeAudioData(bytes);
    signal.throwIfAborted();
    e.setOriginal(url);
    e.duration=mix.duration;
    return mix;
  }
  if(!song.stems.length)throw Error('No stems');
  const {buffers}=await loadStems(e.ctx,song,signal,()=>{});
  signal.throwIfAborted();
  if(url)e.setOriginal(url);
  e.setBuffers(buffers);
}

/** Own at most one upcoming source. Only a natural end can transfer ownership. */
export function useTransition(engine:Engine,next:Song|undefined,mode:Transition) {
  const pending=useRef<Engine|null>(null);
  const playing=engine.playing;
  const serial=engine.seekSerial;
  const rate=engine.rate;
  useLayoutEffect(()=>{
    // Nonstandard incoming rates need the single pitch corrector. Let the
    // normal player take over immediately at end instead of double-routing.
    if(!playing || !next || mode==='standard'|| (readSong(next.slug).rate??1)!==1)return;
    const abort=new AbortController();
    let incoming:Engine|undefined, mix:AudioBuffer|undefined, ready=false;
    let restore:(()=>void)|undefined;
    let boundary=0;
    let scheduled=false;
    const reset=()=>{
      restore?.();
      restore=undefined;
      pending.current=null;
      scheduled=false;
      incoming?.dispose();
      incoming=undefined;
      mix=undefined;
      ready=false;
    };
    const tick=()=>{
      if(!engine.playing || abort.signal.aborted || engine.seekSerial!==serial)return;
      const left=engine.secondsLeft;
      if(!Number.isFinite(left)||left<=0)return;
      const now=engine.ctx.currentTime;
      if(pending.current){
        // A stalled media element can move the predicted boundary.
        if(Math.abs(now+left-boundary)>.15)reset();
        else return;
      }
      if(left>16)return;
      if(!incoming){
        incoming=makeEngine(next);
        void prepare(incoming,next,abort.signal).then(buffer=>{
          if(abort.signal.aborted)return;
          mix=buffer;
          ready=true;
          tick();
        }).catch(()=>{}); // End still advances normally if preloading failed.
      }
      if(!ready)return;
      const {delay,fade}=timing(mode,left,incoming.duration);
      if(delay>.30)return;
      boundary=now+left;
      incoming.schedule(now+delay,fade,mix);
      if(fade)restore=engine.fadeOut(now+delay,fade);
      pending.current=incoming;
      scheduled=true;
    };
    // Avoid decoding the next mix for tracks the listener immediately skips.
    const timer=setInterval(tick,80);
    return ()=>{
      clearInterval(timer);
      abort.abort();
      // The next Player owns the scheduled source once takeNext consumes it.
      if(scheduled && !pending.current)incoming=undefined;
      reset();
    };
  },[engine,playing,next,mode,serial,rate]);
  return ()=>{
    const prepared=pending.current;
    pending.current=null;
    return prepared;
  };
}
