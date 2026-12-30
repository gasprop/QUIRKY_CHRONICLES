/** What plays after this song: your queue first, then the list you started from (shuffled if you like). */
import { useSyncExternalStore } from 'react';
import { playlists, incognito, noteHeard, readPref, writePref } from './prefs';

export type Repeat = 'off' | 'all' | 'one';
export interface Queue {
  source?:string; sourceId?:string; browseAll?:boolean;
  upNext: string[];
  /** the list playback started from */
  context: string[];
  shuffled: string[];
  shuffle: boolean;
  repeat: Repeat;
  /** last song played from the list, so the list carries on after queued songs */
  anchor: string | null;
}

let state: Queue = {
  upNext: [], context: [], shuffled: [], anchor: null,
  shuffle: readPref('shuffle', false),
  repeat: readPref<Repeat>('repeat', 'off'),
};
const restored=readPref<Queue|null>('playOrder',null);
if(restored && !incognito.get() && [restored.context,restored.upNext,restored.shuffled].every(Array.isArray))state=restored;
const subs = new Set<() => void>();
const set = (patch: Partial<Queue>) => { state = { ...state, ...patch }; if(!incognito.get())writePref("playOrder",state); subs.forEach((f) => f()); };
export const getQueue = () => state;
export const useQueue = () => useSyncExternalStore((fn) => { subs.add(fn); return () => { subs.delete(fn); }; }, getQueue);

export function shuffled<T>(list: readonly T[], random = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function anchoredShuffle(list:string[],anchor:string|null){
  return anchor && list.includes(anchor)?[anchor,...shuffled(list.filter(s=>s!==anchor))]:shuffled(list);
}
export const setContext = (context: string[], anchor: string,source?:string,sourceId?:string) => set({ context, shuffled: anchoredShuffle(context,anchor), anchor,source,sourceId,browseAll:false });
export const switchList=()=>set({browseAll:!state.browseAll});
export const clearQueue=()=>set({upNext:[]});
export const resetOrder=()=>{setContext([], '');clearQueue();writePref('playOrder',null)};
export function moveQueue(from:number,to:number){
  const upNext=state.upNext.slice();upNext.splice(to,0,...upNext.splice(from,1));set({upNext});
}
// Compare the underlying playlist, not a filtered, sorted or shuffled playback selection.
let previousLists=playlists.get();
playlists.subscribe(()=>{
  const previous=previousLists.find(p=>p.id===state.sourceId);
  previousLists=playlists.get();
  if(!state.sourceId)return;
  const list=previousLists.find(p=>p.id===state.sourceId);
  if(!list){
    if(previous)setContext([],state.anchor ?? '');
    return;
  }
  const before=previous?.slugs ?? state.context;
  if(before.length===list.slugs.length&&list.slugs.every((s,i)=>s===before[i])){
    if(state.source!==list.name)set({source:list.name});
    return;
  }
  const ids=new Set(list.slugs),inShuffle=new Set(state.shuffled);
  const kept=state.shuffled.filter(s=>ids.has(s));
  set({context:list.slugs,source:list.name,shuffled:[...kept,...list.slugs.filter(s=>!inShuffle.has(s))]});
});
export const addNext = (slug: string) => set({ upNext: [slug, ...state.upNext] });
export const appendMany=(slugs:string[])=>set({upNext:[...state.upNext,...slugs]});
export const addLast = (slug: string) => set({ upNext: [...state.upNext, slug] });
export const removeQueued = (i: number) => set({ upNext: state.upNext.filter((_, k) => k !== i) });
export const toggleShuffle = (current=state.anchor) => { writePref('shuffle', !state.shuffle); set({ shuffle: !state.shuffle, shuffled: anchoredShuffle(state.context,current) }); };
export const cycleRepeat = () => {
  const repeat: Repeat = state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off';
  writePref('repeat', repeat);
  set({ repeat });
};

/** The list in play order. Songs that are no longer in the catalog are skipped. */
function order(q: Queue, current: string, all: string[]): { list: string[]; at: number } {
  const known = new Set(all);
  const pick = (q.shuffle ? q.shuffled : q.context).filter((s) => known.has(s));
  const inList = (s: string | null) => (s ? pick.indexOf(s) : -1);
  if (inList(current) >= 0 || inList(q.anchor) >= 0) return { list: pick, at: inList(current) >= 0 ? inList(current) : inList(q.anchor) };
  const list = q.shuffle ? [current, ...all.filter((s) => s !== current)] : all;
  return { list, at: list.indexOf(current) };
}

export function upcoming(q: Queue, current: string, all: string[], count = 20): string[] {
  const { list, at } = order(q, current, all);
  const rest = list.slice(at + 1);
  if (q.repeat === 'all') rest.push(...list.slice(0, at + 1));
  return rest.slice(0, count);
}

/** `manual`: the next button was pressed, which wraps around even with repeat off. */
export function nextSlug(q: Queue, current: string, all: string[], manual: boolean): string | null {
  const queued = q.upNext.find((s) => all.includes(s));
  if (queued) return queued;
  const { list, at } = order(q, current, all);
  return list[at + 1] ?? (manual || q.repeat === 'all' ? list[0] ?? null : null);
}

export function prevSlug(q: Queue, current: string, all: string[]): string {
  const { list, at } = order(q, current, all);
  return list[(at - 1 + list.length) % list.length] ?? current;
}

export interface PeekEntry { slug:string; queueIndex:number|null }
export interface PeekSelection { entry:PeekEntry; queue:readonly string[] }

/** Call when playback moves to a song, to use up its queue entry or remember the place in the list. */
export function arrived(slug: string, preview?:PeekSelection) {
  if (!incognito.get()) noteHeard(slug);
  if (preview?.entry.slug === slug) {
    const at = preview.entry.queueIndex;
    if (at === null) set({anchor:slug});
    // Never consume a different occurrence if the queue changed during navigation.
    else if (preview.queue === state.upNext && state.upNext[at] === slug) removeQueued(at);
    return;
  }
  const i = state.upNext.indexOf(slug);
  if (i === 0) set({ upNext: state.upNext.slice(1) });
  else set({ anchor: slug });
}

/** Simulate manual skips while retaining the exact indices of explicit queued occurrences. */
export function peekEntries(q:Queue,current:string,all:string[]):PeekEntry[] {
  let cursor = q, offset=0;
  const result:PeekEntry[] = [];
  for (let i=0;i<3;i++) {
    const next = nextSlug(cursor,current,all,true);
    if (!next) break;
    const at = cursor.upNext.indexOf(next);
    result.push({slug:next,queueIndex:at<0?null:offset+at});
    if(at>=0){offset+=at+1;cursor={...cursor,upNext:cursor.upNext.slice(at+1)}}
    else cursor={...cursor,anchor:next};
    current = next;
  }
  return result;
}
export function peek(q:Queue,current:string,all:string[]):string[] {
  return peekEntries(q,current,all).map(entry=>entry.slug);
}
/** A stale popup cannot accidentally select a newly reordered queue entry. */
export function preparePeekSelection(current:string,all:string[],position:number,expected:PeekEntry,shownQueue:Queue):PeekSelection|null {
  if (shownQueue !== state) return null;
  const entry = peekEntries(state,current,all)[position];
  return entry && entry.slug===expected.slug && entry.queueIndex===expected.queueIndex ? {entry,queue:state.upNext} : null;
}
