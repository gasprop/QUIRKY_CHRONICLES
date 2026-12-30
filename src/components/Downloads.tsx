import { USE_MOCK } from '../config';
import { downloadUrl } from '../lib/catalog';
import { versionFor } from '../lib/offline';
import { titleCase } from '../lib/format';
import type { Song } from '../lib/types';

/** Hosts serve small text files for reading in the browser, so subtitles are fetched and saved here. */
async function save(url: string, name: string) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await res.blob());
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

/** Plain links that open in a new tab, so the player keeps running. Nothing is requested until one is clicked. */
export function Downloads({ song }: { song: Song }) {
  const files: [string, string | null | undefined][] = [
    ['Full MP3', song.paths.mp3],
    ['Full WAV', song.paths.wav],
    ['Pure SRT', song.paths.srtPure],
    [song.paths.srtPure ? 'Stretched / Edit SRT' : 'Lyrics SRT', song.paths.srt],
    ['Video MP4', song.hasVideo ? song.paths.video : null],
    ...song.stems.map((n): [string, string] => [`${titleCase(n)} stem`, song.paths.stems[n]]),
  ];
  return (
    <section aria-label="Downloads">
      <BundleOptions song={song}/><h3>Download individual files</h3>
      <div className="downloads">
        {files.filter(([, p]) => p).map(([label, p]) => (
          <a key={label} className="btn" aria-disabled={USE_MOCK || undefined} href={USE_MOCK ? undefined : downloadUrl(p!, versionFor(song))} target="_blank" rel="noopener noreferrer"
            onClick={(e) => {
              if (USE_MOCK || !p!.endsWith('.srt')) return;
              e.preventDefault();
              void save(downloadUrl(p!, versionFor(song)), `${song.slug}-${p!.split('/').pop()}`);
            }}>
            ↓ {label}
          </a>
        ))}
      </div>
    </section>
  );
}

import {useState,useEffect} from 'react';
import {saved,tiers,type OfflineTier} from '../lib/prefs';
import {fileKey,eligible,removeOffline,tierNames} from '../lib/offline';
import {cacheGet} from '../lib/cache';
import {covered,enqueue,modes,useTransfer} from '../lib/transfers';
import {Sheet} from './Sheet';

export function useSavedVideo(song:Song){
  const version=saved.use()[song.slug],tier=tiers.use()[song.slug];
  const [file,setFile]=useState<{key:string;url:string}>();
  const key=version && tier && tier!=='lite' && song.paths.video ? fileKey(song.slug,version,song.paths.video):null;
  useEffect(()=>{
    if(!key)return;
    let live=true,url='';
    void cacheGet(key).then(bytes=>{
      if(!live||!bytes)return;
      url=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));
      setFile({key,url});
    });
    return ()=>{live=false;if(url)URL.revokeObjectURL(url)};
  },[key]);
  return file?.key===key?file?.url:undefined;
}

export function DownloadBadge({song}:{song:Song}){
  const version=saved.use()[song.slug],tier=tiers.use()[song.slug];
  return version?<small className="save-state">{tier?tierNames[tier]:'Saved'}</small>:null;
}
export function BatchProgress({id,slug}:{id:string;slug?:string}){
  const transfer=useTransfer(id,slug);
  if(!transfer)return null;
  const {job,status:p,cancel}=transfer;
  const total=job.songs.length;
  const complete=p?p.done+p.failed.length+p.skipped:0;
  return <div className="web-progress">
    <strong>{tierNames[job.tier]} · {p?p.active?.title:'Queued'}</strong>
    {p&&<>
      <div className="transfer-meter" role="progressbar" aria-label="Offline download" aria-valuemin={0} aria-valuemax={total} aria-valuenow={complete+p.fraction}>
        <i style={{width:(complete+p.fraction)/total*100+'%'}}/>
      </div>
      <small>{Math.round(p.fraction*100)}% · {p.file}</small>
      {total>1&&<small>{p.done} saved · {p.skipped} skipped · {p.failed.length} failed · {total} total</small>}
    </>}
    <button className="btn" onClick={cancel}>{total>1?'Cancel playlist':'Cancel'}</button>
  </div>;
}

function Options({songs,start}:{songs:Song[],start:(tier:OfflineTier)=>void}){
  saved.use(); tiers.use();
  return <div className="web-options">
    {modes.map(tier=>{
      const available=songs.filter(s=>eligible(s,tier)&&!covered(s,tier));
      if(!available.length)return null;
      const hasVideo=available.some(s=>s.hasVideo);
      const detail=tier==='lite'?'Audio, lyrics and waveform':tier==='video'?'Lite with video':'Lite, '+(hasVideo?'video and ':'')+'all stems';
      return <button key={tier} onClick={()=>start(tier)}>
        <span><strong>{tierNames[tier]}</strong><small>{detail}</small></span>
        {songs.length>1?available.length+' songs':'↓'}
      </button>
    })}
  </div>;
}
export function BundleOptions({song}:{song:Song}){
  const id='song:'+song.slug;
  const transfer=useTransfer(id,song.slug);
  const kept=saved.use()[song.slug];
  return <section className="offline-options">
    <h3>{kept?'Saved in this browser':'Save for offline'} <DownloadBadge song={song}/></h3>
    {transfer?<BatchProgress id={id} slug={song.slug}/>:<>
      <Options songs={[song]} start={tier=>enqueue(id,[song],tier)}/>
      {kept&&<button className="btn" onClick={()=>void removeOffline(song.slug)}>Remove offline copy</button>}
    </>}
  </section>;
}
export function PlaylistDownload({id,name,songs}:{id:string;name:string;songs:Song[]}){
  const [open,setOpen]=useState(false);
  const busy=useTransfer(id);
  saved.use();tiers.use();
  const available=songs.some(s=>modes.some(t=>eligible(s,t)&&!covered(s,t)));
  return <>
    <button className="btn" disabled={!available||!!busy} onClick={()=>setOpen(true)}>{busy?'Saving…':available?'Download playlist':'Saved offline'}</button>
    {open&&<Sheet title={name} onClose={()=>setOpen(false)}>
      <p>Save for offline listening in this browser. Songs already saved or unavailable at this level are skipped.</p>
      <Options songs={songs} start={tier=>{setOpen(false);enqueue(id,songs,tier)}}/>
    </Sheet>}
  </>;
}
