/** Things any part of the app can ask for: a short message, or the menu of one song. */
import { useSyncExternalStore } from 'react';
import type { IconName } from '../components/Icon';
import { fmt } from './format';
import { songPath } from './router';
import type { Song } from './types';

function signal<T>(initial: T) {
  let value = initial;
  const subs = new Set<() => void>();
  const sub = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
  return {
    set(next: T) { value = next; subs.forEach((f) => f()); },
    use: () => useSyncExternalStore(sub, () => value),
  };
}

export interface MenuItem { label: string; icon: IconName; run: () => void }
export const menu = signal<{ slug: string; extras: MenuItem[]; at?: () => number } | null>(null);

/** The sign-in sheet, opened when a guest reaches for something that needs an account. */
export const authSheet = signal(false);
export const openMenu = (slug: string, extras: MenuItem[] = [], at?: () => number) => menu.set({ slug, extras, at });

export interface Toast { text: string; actionLabel?: string; onAction?: () => void }
export const toastText = signal<Toast | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
/** A short message; with an action it stays a little longer (Undo after a deletion, say). */
export function toast(message: string, action?: { label: string; run: () => void }) {
  clearTimeout(timer);
  toastText.set({ text: message, actionLabel: action?.label, onAction: action?.run });
  timer = setTimeout(() => toastText.set(null), action ? 6000 : 2600);
}

/** Phone share sheet where there is one, otherwise the link goes to the clipboard. */
export async function shareSong(song: Song, at = 0) {
  const start = Math.floor(at);
  const url = `${location.origin}${songPath(song.slug)}${start > 3 ? `?t=${start}` : ''}`;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: `${song.title} — ${song.artist}`, url });
    else { await navigator.clipboard.writeText(url); toast(start > 3 ? `Link copied, starts at ${fmt(start)}` : 'Link copied'); }
  } catch (e) {
    if ((e as Error).name !== 'AbortError') toast(url);
  }
}

const undoStack: Array<()=>void>=[];
export function clearUndo(){undoStack.length=0}
export function undoEdit(){undoStack.at(-1)?.()}
export function editToast(message:string,action:{label:string;run:()=>void}){
  const run=()=>{
    if(undoStack.at(-1)!==run)return;
    undoStack.pop();action.run();toast('Edit undone');
  };
  undoStack.push(run);
  if(undoStack.length>30)undoStack.shift();
  toast(message,{label:'Undo',run});
}
