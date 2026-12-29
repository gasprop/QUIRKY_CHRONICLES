/** What plays after this song: your queue first, then the list you started from (shuffled if you like). */
import { useSyncExternalStore } from 'react';
import { incognito, noteHeard, readPref, writePref } from './prefs';

export type Repeat = 'off' | 'all' | 'one';
export interface Queue {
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
const subs = new Set<() => void>();
const set = (patch: Partial<Queue>) => { state = { ...state, ...patch }; subs.forEach((f) => f()); };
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

export const setContext = (context: string[], anchor: string) => set({ context, shuffled: shuffled(context), anchor });
export const addNext = (slug: string) => set({ upNext: [slug, ...state.upNext] });
export const addLast = (slug: string) => set({ upNext: [...state.upNext, slug] });
export const removeQueued = (i: number) => set({ upNext: state.upNext.filter((_, k) => k !== i) });
export const toggleShuffle = () => { writePref('shuffle', !state.shuffle); set({ shuffle: !state.shuffle, shuffled: shuffled(state.context) }); };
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

/** Call when playback moves to a song, to use up its queue entry or remember the place in the list. */
export function arrived(slug: string) {
  if (!incognito.get()) noteHeard(slug);
  const i = state.upNext.indexOf(slug);
  if (i === 0) set({ upNext: state.upNext.slice(1) });
  else set({ anchor: slug });
}
