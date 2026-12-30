import { useSyncExternalStore } from 'react';
import { eligible, saveOffline, songVersion, tierNames } from './offline';
import { tiers, saved, type OfflineTier } from './prefs';
import { toast } from './ui';
import type { Song } from './types';

export const modes=Object.keys(tierNames) as OfflineTier[];
export function covered(song:Song,tier:OfflineTier){
  if(saved.get()[song.slug]!==songVersion(song))return false;
  const current=tiers.get()[song.slug];
  // Older browser saves included stems, but did not include video.
  if(!current)return tier==='lite' || (tier==='full' && !song.hasVideo);
  return modes.indexOf(current)>=modes.indexOf(tier);
}
type Job={id:string; songs:Song[]; tier:OfflineTier; controller:AbortController};
type Progress={active?:Song; done:number; skipped:number; failed:Song[]; error?:string; fraction:number; file:string};
const jobs:Job[]=[];
const watchers=new Set<()=>void>();
let progress:Progress;
let revision=0;
function notify(){revision++;watchers.forEach(fn=>fn())}
function subscribe(fn:()=>void){watchers.add(fn);return ()=>{watchers.delete(fn)}}
export function useTransfer(id:string,slug?:string){
  useSyncExternalStore(subscribe,()=>revision);
  const job=jobs.find(j=>j.id===id || (slug && j.songs.some(s=>s.slug===slug)));
  if(!job)return;
  return {job,status:job===jobs[0]?progress:null,cancel:()=>{
    job.controller.abort();
    const index=jobs.indexOf(job);
    if(index>0){jobs.splice(index,1);notify()}
  }};
}
export function enqueue(id:string,songs:Song[],tier:OfflineTier){
  if(!navigator.onLine){toast('Connect to save songs for offline listening');return}
  if(!songs.length || jobs.some(j=>j.id===id))return;
  jobs.push({id,songs,tier,controller:new AbortController()});
  if(jobs.length===1)void run(); else notify();
}
async function run(){
  while(jobs.length){
    const {id,songs,tier,controller}=jobs[0], signal=controller.signal;
    progress={done:0,skipped:0,failed:[],fraction:0,file:''};
    for(const song of songs){
      if(signal.aborted || !navigator.onLine)break;
      if(!eligible(song,tier)||covered(song,tier)){progress.skipped++;continue}
      progress.active=song; progress.fraction=0; progress.file='Preparing';notify();
      try{
        await saveOffline(song,(fraction,file)=>{progress.fraction=fraction;progress.file=file;notify()},tier,signal);
        progress.done++;
      }catch(e){
        if(!signal.aborted){progress.failed.push(song);progress.error=(e as Error).message}
      }
    }
    const {done,failed,error,skipped}=progress;
    jobs.shift();notify();
    if(signal.aborted)toast('Cancelled · '+done+' saved');
    else if(!navigator.onLine)toast('Offline · '+done+' saved');
    else if(failed.length)toast(done+' saved · '+failed.length+' failed · '+error,{label:'Retry',run:()=>enqueue(id,failed,tier)});
    else toast(done+' saved for offline'+(skipped?' · '+skipped+' already saved or unavailable':''));
  }
}
