import { useEffect, useRef, useState } from 'react';
import { incognito } from '../lib/prefs';
import { toast } from '../lib/ui';

export function PrivateIcon() {
  return <svg width="23" height="20" aria-hidden="true" viewBox="0 0 28 22" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" fill="none" strokeLinecap="round">
    <path d="M2 11h24M7 10l3-8 4 1 4-1 3 8Z" fill="currentColor" />
    <circle cx="8" cy="17" r="4" /><circle cx="20" cy="17" r="4" /><path d="M12 17q2-2 4 0"/>
  </svg>;
}

export function setPrivate(enabled: boolean) {
  incognito.set(enabled);
  toast(enabled ? 'Private listening on · Play history and live activity paused' : 'Private listening off · Activity sharing resumed');
}

export function PrivateIndicator() {
  const active = incognito.use();
  const [open,setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if (!open) return;
    function outside(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function key(e: KeyboardEvent) {
      if (e.key==='Escape') { e.stopPropagation(); setOpen(false); trigger.current?.focus(); }
    }
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',key,true);
    return ()=>{ document.removeEventListener('pointerdown',outside); document.removeEventListener('keydown',key,true); };
  },[open]);
  if (!active) return null;
  return <div className="private-anchor" ref={ref} onBlur={e=>{if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)}}>
    <button ref={trigger} type="button" className="private-pill" aria-expanded={open} aria-label="Private listening" onClick={()=>setOpen(!open)}>
      <PrivateIcon /><span>Private listening</span>
    </button>
    {open && <div className="private-info">
      <strong><PrivateIcon /> Private listening</strong>
      <p>New plays stay out of your history, listening stats and live activity. Likes and follows still work.</p>
      <button className="btn" onClick={()=>{setOpen(false);setPrivate(false)}}>Exit private listening</button>
    </div>}
  </div>;
}
