import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getQueue, setContext, switchList, useQueue } from '../lib/queue';
import type { Song } from '../lib/types';
import { Cover } from './Cover';
import { markSidebarSelection } from './motion';

// Remember the scroll position if the entire player is explicitly closed.
// During an ordinary track change this DOM and all warmed covers stay mounted.
let sideScrollTop = 0;

type RowProps = {
  song: Song; index: number; hidden: boolean; active: boolean; playing: boolean;
  onChoose: (slug: string, warmedArt: string) => void;
};
const SongRow = memo(function SongRow({ song: s, index, hidden, active, playing, onChoose }: RowProps) {
  return <li hidden={hidden}>
    <button aria-label={s.title+" — "+s.artist} title={s.title}
      className={active ? 'on' : ''} aria-current={active || undefined}
      onClick={e => onChoose(s.slug, e.currentTarget.querySelector<HTMLElement>('.cover')?.style.getPropertyValue('--art').trim() ?? '')}>
      <Cover slug={s.slug} index={index} stem={s.stem} />
      <span className="who"><strong>{s.title}</strong><small>{s.artist}</small></span>
      {playing && <span className="eq" aria-hidden="true"><i/><i/><i/></span>}
    </button>
  </li>;
});

type SidebarProps = {
  songs: Song[]; current: string; playing: boolean; full: boolean; minimized: boolean;
  onSelect: (slug: string, play: boolean) => void;
};

export const SongSidebar = memo(function SongSidebar({ songs, current, playing, full, minimized, onSelect }: SidebarProps) {
  const queue = useQueue();
  const scoped = !!queue.source && !queue.browseAll;
  const [find, setFind] = useState('');
  const sideList = useRef<HTMLUListElement>(null);
  const byId = useMemo(() => new Map(songs.map((s,i) => [s.slug,{s,i}])), [songs]);
  const all = useMemo(() => songs.map(s => s.slug), [songs]);
  const order = scoped ? (queue.shuffle ? queue.shuffled : queue.context) : null;
  const visibleSongs = useMemo(() => order ? order.flatMap(slug => byId.get(slug) ?? []) : Array.from(byId.values()), [order, byId]);
  const committed = useRef({ current, all, onSelect });
  useLayoutEffect(() => { committed.current = { current, all, onSelect }; }, [current, all, onSelect]);
  // Stable row callback; read the latest committed song and queue at click time.
  const choose = useCallback((slug: string, warmedArt: string) => {
    const latest = committed.current;
    const q = getQueue();
    if (!q.source || q.browseAll) setContext(latest.all, slug);
    if (slug !== latest.current) {
      markSidebarSelection(slug, warmedArt);
      latest.onSelect(slug, true);
    }
  }, []);

  useLayoutEffect(() => { if (sideList.current) sideList.current.scrollTop = sideScrollTop; }, []);
  useLayoutEffect(() => {
    if (full || minimized) return;
    const active = sideList.current?.querySelector<HTMLButtonElement>('.on');
    if (active && !active.closest('li')?.hidden) active.scrollIntoView({ block: 'nearest' });
  }, [current, full, scoped, minimized, queue.shuffle]);
  const needle = find.trim().toLowerCase();
  return <nav className="side" aria-label="Songs" hidden={full} inert={full}>
    {queue.source && <div className="source-tag"><small>{scoped ? <>Playing from: <b>{queue.source}</b></> : <>Showing: <b>All Songs</b></>}</small><button onClick={switchList}>{scoped ? 'All Songs' : 'This Playlist'} ⇄</button></div>}
    <input type="search" placeholder="Find a song" aria-label="Find a song" value={find} onChange={e => setFind(e.target.value)} />
    <ul ref={sideList} onScroll={e => { sideScrollTop = e.currentTarget.scrollTop; }}>
      {visibleSongs.map(({s,i}) => <SongRow key={s.slug} song={s} index={i}
        hidden={!!needle && !`${s.title} ${s.artist}`.toLowerCase().includes(needle)}
        active={s.slug === current} playing={s.slug === current && playing} onChoose={choose} />)}
    </ul>
  </nav>;
});
