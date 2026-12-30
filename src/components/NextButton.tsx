import {useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MutableRefObject} from 'react';
import {peekEntries, preparePeekSelection, useQueue, type PeekSelection} from '../lib/queue';
import type {Song} from '../lib/types';
import {Cover} from './Cover';
import {Icon} from './Icon';

const GRACE=180;
export interface PreviewFocus {slug:string;mini:boolean}
export function NextButton({songs,current,skip,select,focusRequest,mini=false}:{songs:Song[];current:string;skip:()=>void;select:(selection:PeekSelection,keyboard:boolean)=>void;focusRequest:MutableRefObject<PreviewFocus|null>;mini?:boolean}) {
  const queue = useQueue();
  const [open,setOpen] = useState(false);
  const wrap=useRef<HTMLSpanElement>(null), trigger=useRef<HTMLButtonElement>(null);
  const rows=useRef<HTMLButtonElement[]>([]), hover=useRef(false), timer=useRef<number|null>(null);
  const pendingFocus=useRef<number|null>(null), id=useId();
  const restoring=useRef(false);
  const all=useMemo(()=>songs.map(s=>s.slug),[songs]);
  const entries=open?peekEntries(queue,current,all):[];
  const clear=()=>{if(timer.current!==null)window.clearTimeout(timer.current);timer.current=null};
  const show=()=>{clear();setOpen(true)};
  const close=()=>{clear();pendingFocus.current=null;setOpen(false)};
  const hasKeyboardFocus=()=>Boolean(wrap.current?.contains(document.activeElement)&&document.activeElement?.matches(':focus-visible'));
  const leave=()=>{hover.current=false;clear();timer.current=window.setTimeout(()=>{timer.current=null;if(!hover.current&&!hasKeyboardFocus())close()},GRACE)};
  useLayoutEffect(()=>{
    const request=focusRequest.current;
    if(request?.slug===current&&request.mini===mini){
      focusRequest.current=null;
      restoring.current=true;trigger.current?.focus();restoring.current=false;
    }
  },[current,mini,focusRequest]);
  useEffect(()=>()=>{if(timer.current!==null)window.clearTimeout(timer.current)},[]);
  useEffect(()=>{
    if(open&&pendingFocus.current!==null){rows.current[pendingFocus.current]?.focus();pendingFocus.current=null}
  },[open]);
  useEffect(()=>{
    if(!open)return;
    const escape=(e:globalThis.KeyboardEvent)=>{
      if(e.key!=='Escape'||document.querySelector('dialog[open]')||(!hover.current&&!wrap.current?.contains(document.activeElement)))return;
      e.preventDefault();e.stopPropagation();
      if(wrap.current?.contains(document.activeElement))trigger.current?.focus();
      close();
    };
    window.addEventListener('keydown',escape,true);
    return ()=>window.removeEventListener('keydown',escape,true);
  },[open]);
  const arrows=(e:KeyboardEvent<HTMLSpanElement>)=>{
    if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
    const from=rows.current.indexOf(e.target as HTMLButtonElement);
    // Plain arrow shortcuts keep their meaning except while navigating the preview.
    if(!open&&e.target!==trigger.current)return;
    const count=peekEntries(queue,current,all).length;
    if(!count)return;
    const to=from<0?(e.key==='ArrowDown'?0:count-1):(from+(e.key==='ArrowDown'?1:-1)+count)%count;
    e.preventDefault();e.stopPropagation();
    if(open)rows.current[to]?.focus();else{pendingFocus.current=to;show()}
  };
  return <span ref={wrap} className={'next-button-wrap'+(mini?' mini-skip mini-next-wrap':'')}
    onPointerEnter={e=>{if(e.pointerType!=='touch'){hover.current=true;show()}}} onPointerLeave={leave}
    onFocus={()=>{if(!restoring.current)show()}}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null)&&!hover.current)close()}}
    onKeyDown={arrows}>
    <button ref={trigger} className={'icon next-button'+(mini?' mini-next-button':'')} aria-label="Next song"
      aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>{close();skip()}}><Icon name="next"/></button>
    {open&&<span className="queue-peek" id={id} role="group" aria-label="Up next">
      <span>Up next</span>
      {entries.map((entry,i)=>{
        const index=songs.findIndex(s=>s.slug===entry.slug), song=songs[index];
        return <button type="button" className="peek-song" key={i} ref={el=>{if(el)rows.current[i]=el}}
          aria-label={`Play ${song.title} by ${song.artist}, upcoming ${i+1}`}
          onClick={e=>{const selection=preparePeekSelection(current,all,i,entry,queue);const keyboard=e.detail===0;if(keyboard)trigger.current?.focus();close();if(selection)select(selection,keyboard)}}>
          <Cover slug={entry.slug} index={index}/>
          <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
        </button>
      })}
    </span>}
  </span>;
}
