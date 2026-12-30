import {useSyncExternalStore} from 'react';
import {readPref,writePref} from '../lib/prefs';

let volume=Math.min(100,Math.max(0,Number(readPref('master-volume',100))||0));
let muted=readPref('master-muted',false);
const listeners=new Set<()=>void>();
export let deckGain:GainNode|undefined;
let node:GainNode|undefined, analyzer:AnalyserNode|undefined;
const bins=new Uint8Array(512);
export const level=()=>muted?0:volume;
export function useVolume(){return useSyncExternalStore(fn=>{listeners.add(fn);return()=>{listeners.delete(fn)}},level)}
export function changeVolume(amount?:number){
  if(amount===undefined){muted=level()>0;if(volume===0)volume=50}
  else if(Number.isFinite(amount)){volume=Math.min(100,Math.max(0,Math.round(amount)));muted=false}
  writePref('master-volume',volume);writePref('master-muted',muted);
  if(node)node.gain.setTargetAtTime(level()/100,node.context.currentTime,0.012);
  listeners.forEach(fn=>fn());
}
// The shared deck can be attached to a Web Audio graph only once.
export function connectOutput(ctx:AudioContext,deck:HTMLAudioElement){
  if(node)return;
  node=ctx.createGain();node.gain.value=level()/100;
  analyzer=ctx.createAnalyser();analyzer.fftSize=1024;analyzer.smoothingTimeConstant=.62;
  deckGain=ctx.createGain();
  ctx.createMediaElementSource(deck).connect(deckGain).connect(analyzer).connect(node).connect(ctx.destination);
}
export function output(ctx:BaseAudioContext){return analyzer?.context===ctx?analyzer:ctx.destination}
const samples = new Float32Array(1024);
export function liveSamples(){
  analyzer?.getFloatTimeDomainData(samples);
  return samples;
}
export function bands(){
  if(!analyzer)return [0,0,0,0,0];
  analyzer.getByteFrequencyData(bins);
  const unit=analyzer.context.sampleRate/analyzer.fftSize;
  const energy=(low:number,high:number)=>{
    const a=Math.round(low/unit),b=Math.min(bins.length,Math.ceil(high/unit));
    let total=0;
    for(let i=a;i<b;i++)total+=bins[i]*bins[i];
    return Math.min(1,Math.sqrt(total/Math.max(1,b-a))/235);
  };
  return [energy(30,130),energy(130,350),energy(350,1800),energy(1800,5000),energy(5000,12000)];
}
