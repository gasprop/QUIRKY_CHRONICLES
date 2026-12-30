/** "Save for offline": everything a song needs for the selected tier goes into this browser's storage. */
import { USE_MOCK } from '../config';
import { cacheForget, cacheGet, cachePut, stemKey, saving, touchMedia } from './cache';
import { mediaUrl } from './catalog';
import { saved, tiers, type OfflineTier } from './prefs';
import type { Song } from './types';

export const fileKey = (slug: string, version: string, path: string) => `${slug}:${version}:file:${path}`;

/**
 * The cache key for one song's audio, built from that song alone — its own files, stem names,
 * length and whether the stems are ready. A new song, or an edit to another one, leaves this
 * untouched, so nobody re-downloads a library because one track was added. If the catalogue
 * gives a song its own `updatedAt`, that stamp leads, so audio replaced under the same name
 * still refreshes.
 */
export function songVersion(song: Song): string {
  const parts = [
    song.updatedAt ?? '', song.slug, String(song.durationMs), song.hasVideo ? 'v' : '-',
    song.stem ?? '', song.stems.join('+'), JSON.stringify(song.paths.stems),
    song.paths.mp3 ?? '', song.paths.video ?? '',
  ];
  const s = parts.join('|');
  let a = 2166136261;
  let b = 5381;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619) >>> 0;
    b = (Math.imul(b, 33) ^ c) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}

/** Without a connection, use the copy that was saved even if the song has moved on since. */
export const versionFor = (song: Song): string => {
  const held = saved.get()[song.slug];
  if (typeof navigator !== 'undefined' && !navigator.onLine && held) return held;
  return songVersion(song);
};

export const tierNames = {lite:'Lite',video:'+ Video',full:'Full Vault'};
export function eligible(song: Song, tier: OfflineTier) {
  if (tier==='video' && (!song.hasVideo || !song.paths.video)) return false;
  if (tier==='full' && (!song.stems.length || !song.stems.every(key=>song.paths.stems[key]))) return false;
  return tier==='full' || !!song.paths.mp3;
}

export function plan(song: Song, tier: OfflineTier) {
  const version=songVersion(song), p=song.paths;
  const files = new Map<string,string>();
  for (const path of [p.mp3,p.lyrics,p.lyricsPure,p.lyricsPractice,p.lyricsLines,p.peaks,p.checkpoints,
      tier!=='lite' && song.hasVideo && p.video]) {
    if(path)files.set(fileKey(song.slug,version,path),path);
  }
  if(tier==='full')for(const name of song.stems)files.set(stemKey(song.slug,version,name),p.stems[name]);
  return Array.from(files);
}

export async function saveOffline(song: Song, onProgress: (done:number,file:string)=>void, tier:OfflineTier='full', cancel?:AbortSignal) {
  if(!eligible(song,tier))throw Error('This version is unavailable');
  const version=songVersion(song);
  const tasks=plan(song,tier);
  touchMedia(song.slug);
  const controller=new AbortController();
  const signal=controller.signal;
  const stop=()=>controller.abort();
  cancel?.throwIfAborted();
  cancel?.addEventListener('abort',stop,{once:true});
  let index=0, done=0;
  const space=await navigator.storage?.estimate?.().catch(()=>undefined);
  let remaining=(space?.quota??Infinity)-(space?.usage??0);
  async function worker(){
    while(index<tasks.length){
      signal.throwIfAborted();
      const [key,path]=tasks[index++];
      const file=path.split('/').pop()!;
      onProgress(done/tasks.length,file);
      if(!USE_MOCK && !(await cacheGet(key))){
        const res=await fetch(mediaUrl(path),{signal,cache:'no-cache'});
        if(!res.ok)throw Error(file+' · HTTP '+res.status);
        const size=Number(res.headers.get('content-length'))||0;
        if(size>remaining)throw Error('Not enough browser storage');
        remaining-=size;
        const bytes=await res.arrayBuffer();
        signal.throwIfAborted();
        if(!bytes.byteLength)throw Error(file+' is empty');
        if(path.endsWith('.json'))JSON.parse(new TextDecoder().decode(bytes));
        await cachePut(key,bytes);
        if(!(await cacheGet(key)))throw Error('Couldn’t save '+file+' in this browser');
      }
      onProgress(++done/tasks.length,file);
    }
  }
  try {
    saving.add(song.slug);
    const workers=[worker(),worker(),worker()];
    try { await Promise.all(workers); }
    catch(error){stop();await Promise.allSettled(workers);throw error}
    signal.throwIfAborted();
    tiers.set({...tiers.get(),[song.slug]:tier});
    saved.set({...saved.get(),[song.slug]:version});
    void navigator.storage?.persist?.().catch(()=>{});
  } finally { saving.delete(song.slug); cancel?.removeEventListener('abort',stop); }
}

export async function removeOffline(slug: string) {
  const next = {...saved.get()}, modes={...tiers.get()};
  delete next[slug]; delete modes[slug];
  saved.set(next); tiers.set(modes);
  await cacheForget(slug);
}

export async function savedMix(song: Song) {
  const version=saved.get()[song.slug];
  return version && song.paths.mp3 ? cacheGet(fileKey(song.slug,version,song.paths.mp3)) : null;
}
export async function savedAudio(song: Song): Promise<string | null> {
  const bytes=await savedMix(song);
  return bytes ? URL.createObjectURL(new Blob([bytes], {type:'audio/mpeg'})) : null;
}
