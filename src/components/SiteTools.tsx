import {useEffect,useState} from 'react';
import {Sheet} from './Sheet';
import {undoEdit} from '../lib/ui';
import type {Song} from '../lib/types';
import {Cover} from './Cover';

import {Settings} from './Settings';

export function SiteTools({songs,open}:{songs:Song[];open:(slug:string)=>void}){
  const [panel,setPanel]=useState<'search'|'settings'|null>(null);
  const [query,setQuery]=useState('');
  useEffect(()=>{
    const settings=()=>setPanel('settings');
    window.addEventListener('vault-settings',settings);
    const keys=(e:KeyboardEvent)=>{
      if(!(e.metaKey||e.ctrlKey)||e.altKey||e.shiftKey)return;
      if(e.key.toLowerCase()==='k' && !document.querySelector('dialog[open]')){e.preventDefault();setQuery('');setPanel('search')}
      if(e.key.toLowerCase()==='z'&&!document.querySelector('dialog[open],[aria-modal=true],[role=alertdialog],[role=menu]')&&!(e.target as HTMLElement).closest('input,textarea,[contenteditable]')){e.preventDefault();undoEdit()}
    };
    window.addEventListener('keydown',keys,true);
    return ()=>{window.removeEventListener('vault-settings',settings);window.removeEventListener('keydown',keys,true)};
  },[]);
  if(!panel)return null;
  const matches=songs.filter(s=>(s.title+' '+s.artist).toLowerCase().includes(query.trim().toLowerCase())).slice(0,40);
  const play=(s:Song)=>{setPanel(null);open(s.slug)};
  return <Sheet title={panel==='settings'?'Settings':'Find a song'} onClose={()=>setPanel(null)}>
    {panel==='settings'?<Settings/>:<>
      <input autoFocus type="search" placeholder="Song or artist" value={query} onKeyDown={e=>{if(e.key==='Enter'&&matches[0])play(matches[0])}} onChange={e=>setQuery(e.target.value)}/>
      <ul className="rows">{matches.map(s=><li key={s.slug}><button className="track" onClick={()=>play(s)}><Cover slug={s.slug} stem={s.stem} index={songs.indexOf(s)}/><span className="who"><strong>{s.title}</strong><small>{s.artist}</small></span></button></li>)}</ul>
      {!matches.length&&<p>No matching songs</p>}
    </>}
  </Sheet>;
}
