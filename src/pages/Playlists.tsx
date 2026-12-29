import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { Avatar } from '../components/Avatar';
import { Cover } from '../components/Cover';
import { ArtLabel } from '../components/ArtLabel';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { INK_TOTAL, TOTAL, songArt } from '../lib/art';
import {
  createPlaylist, duplicatePlaylist, emptyTrash, history, playlists, purgeTrash, removePlaylist,
  restoreFromTrash, restorePlaylist, saved, setPlaylistPinned, setPlaylistSlugs, toggleFavourite,
  trash, updatePlaylist, useFavourites, type Playlist,
} from '../lib/prefs';
import { requireAccount } from '../lib/account';
import { PLAYLIST_ART, playlistArtCover, playlistArtUrl, poolArtOf, poolIndexFor, randomPoolArt } from '../lib/playlistArt';
import { addLast, addNext, shuffled } from '../lib/queue';
import { inApp } from '../lib/router';
import { openMenu, toast } from '../lib/ui';
import type { Song } from '../lib/types';

/** The lists that fill themselves. */
const FAVOURITES = 'favourites';
const RECENT = 'recent';
const DOWNLOADED = 'downloaded';
const SMART = new Set([FAVOURITES, RECENT, DOWNLOADED]);
const ART_COUNT = TOTAL + INK_TOTAL;

function useLists(songs: Song[]): Playlist[] {
  const own = playlists.use();
  const liked = useFavourites();
  const heard = history.use();
  const kept = saved.use();
  const known = new Set(songs.map((s) => s.slug));
  const smart = (id: string, name: string, slugs: string[]): Playlist => ({ id, name, slugs });
  const smartLists = [
    smart(FAVOURITES, 'Favourites', songs.filter((s) => liked.has(s.slug)).map((s) => s.slug)),
    smart(RECENT, 'Recently played', heard.filter((s) => known.has(s))),
    smart(DOWNLOADED, 'Downloaded', songs.filter((s) => kept[s.slug]).map((s) => s.slug)),
  ];
  // pinned playlists lead (newest pin first); then Favourites/Downloaded holding
  // songs; then your own; Recently played always after your own; empty lists last
  const pinned = own.filter((p) => p.pinnedAt).sort((a, b) => (b.pinnedAt || 0) - (a.pinnedAt || 0));
  const rest = own.filter((p) => !p.pinnedAt);
  const favDl = smartLists.filter((l) => l.id !== RECENT && l.slugs.length);
  const recent = smartLists.filter((l) => l.id === RECENT);
  const emptyRest = smartLists.filter((l) => l.id !== RECENT && !l.slugs.length);
  return [...pinned, ...favDl, ...rest, ...recent, ...emptyRest];
}

const tracks = (list: Playlist, songs: Song[]) =>
  list.slugs.flatMap((slug) => { const index = songs.findIndex((s) => s.slug === slug); return index < 0 ? [] : [{ song: songs[index], index }]; });

/** “48 min”, “1 hr 12 min” — how long the whole list runs. */
function totalTime(items: { song: Song }[]): string {
  const sec = items.reduce((a, t) => a + t.song.durationMs / 1000, 0);
  if (sec >= 3600) { const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return `${h} hr${m ? ` ${m} min` : ''}`; }
  return `${Math.round(sec / 60)} min`;
}
const metaLine = (items: { song: Song }[]) => `${items.length} ${items.length === 1 ? 'song' : 'songs'} · ${totalTime(items)}`;

/** A stable number from an id, so a playlist's artwork is its own and never changes by itself. */
function hashId(id: string): number {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
const designIndex = (list: Playlist): number => {
  const stored = list.cover?.startsWith('design:') ? Number(list.cover.slice(7)) : NaN;
  return Number.isFinite(stored) ? stored % ART_COUNT : hashId(list.id) % ART_COUNT;
};

/**
 * A playlist's picture. Own playlists carry their own artwork (one of the catalogue's designs,
 * full-strength and grained on the big view); the automatic lists show their first songs as a
 * collage. The owner can switch between artwork, collage and first song on the playlist page.
 */
function PlaylistCover({ list, items, detailed = false, label, onShuffle }: { list: Playlist; items: { song: Song; index: number }[]; detailed?: boolean; label?: string | null; onShuffle?: () => void }) {
  // every playlist's cover carries its name, the automatic lists included: the purpose-made
  // artworks, the catalogue designs and the four-song collages all get the same printed label.
  // A list with nothing in it keeps the bare place-holder icon; `label={null}` opts a cover out.
  const caption = label === undefined ? list.name : label;
  const pool = poolArtOf(list.cover) ?? (!SMART.has(list.id) && !list.cover?.startsWith('design:') && list.cover !== 'collage' && list.cover !== 'first'
    ? PLAYLIST_ART[poolIndexFor(list.id)] : null);
  const kind = pool ? 'pool' : SMART.has(list.id) ? 'collage' : list.cover === 'collage' || list.cover === 'first' ? list.cover : 'design';
  let face: ReactNode;
  if (kind === 'pool' && pool) {
    face = <img className="cover playlist-cover" src={playlistArtUrl(pool)} alt="" loading="lazy" />;
  } else if (kind === 'collage' && items.length) {
    const four = items.slice(0, 4);
    face = (
      <span className={`cover playlist-cover collage n${four.length}`} aria-hidden="true">
        {four.map((t) => <span key={t.song.slug} style={{ '--art': songArt(t.song.slug, t.index).flat } as CSSProperties} />)}
      </span>
    );
  } else if (kind === 'first' && items.length) {
    face = <span className="cover playlist-cover" style={{ '--art': songArt(items[0].song.slug, items[0].index).flat } as CSSProperties} />;
  } else if (kind === 'design') {
    const art = songArt(list.id, designIndex(list));
    face = <span className="cover playlist-cover" style={{ '--art': detailed ? art.image : art.flat } as CSSProperties} />;
  } else {
    face = <span className="cover playlist-cover empty-cover"><Icon name="playlist" size={44} /></span>;
  }
  return (
    <span className="playlist-cover-wrap">
      {face}
      {caption && (kind === 'pool' || items.length > 0) && <ArtLabel name={caption} />}
      {onShuffle && (
        <button type="button" className="cover-shuffle" aria-label="Choose a different artwork" title="Choose a different artwork" onClick={onShuffle}>
          <Icon name="shuffle" size={15} />
        </button>
      )}
    </span>
  );
}

function downloadFile(filename: string, body: string, type: string): void {
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([body], { type }));
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const safeName = (n: string) => n.replace(/[\\/:*?"<>|]/g, '-').trim() || 'playlist';

export function Playlists({ songs, navigate }: { songs: Song[]; navigate: (path: string) => void }) {
  const lists = useLists(songs);
  const [name, setName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const importFile = async (file: File) => {
    if (!requireAccount()) return;
    try {
      const data = JSON.parse(await file.text()) as { name?: unknown; slugs?: unknown };
      const known = new Set(songs.map((s) => s.slug));
      const wanted = Array.isArray(data?.slugs) ? data.slugs.filter((s): s is string => typeof s === 'string') : [];
      const slugs = [...new Set(wanted.filter((s) => known.has(s)))];
      const title = typeof data?.name === 'string' && data.name.trim() ? data.name.trim().slice(0, 60) : 'Imported playlist';
      const id = createPlaylist(title);
      if (slugs.length) setPlaylistSlugs(id, [...slugs]);
      toast(`Imported “${title}” (${slugs.length} ${slugs.length === 1 ? 'song' : 'songs'})`);
      navigate(`/playlist/${id}`);
    } catch {
      toast('That file is not a playlist');
    }
  };

  return (
    <main className="page">
      <div className="page-head"><h1>Playlists</h1><small>{lists.filter((l) => !SMART.has(l.id)).length} of your own</small></div>
      <div className="row wrap create-row">
        <form className="row grow" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; if (!requireAccount()) return; const id = createPlaylist(name); setName(''); navigate(`/playlist/${id}`); }}>
          <input type="text" placeholder="New playlist name" aria-label="New playlist name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          <button className="btn" disabled={!name.trim()}>Create</button>
        </form>
        <button className="btn ghost" onClick={() => fileRef.current?.click()}><Icon name="download" size={16} />Import</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden aria-label="Import a playlist file"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f); }} />
      </div>
      <ul className="songs playlist-grid">
        {lists.map((l) => {
          const items = tracks(l, songs);
          const path = `/playlist/${l.id}`;
          const edited = l.updatedAt ? new Date(l.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : null;
          return (
            <li key={l.id} className={!SMART.has(l.id) ? 'own-row' : undefined}>
              <a className="song" href={path} onClick={(e) => inApp(e, () => navigate(path))}>
                <span className="art"><PlaylistCover list={l} items={items} /></span>
                <strong>{l.name}</strong>
                <span className="muted small">{metaLine(items)}{edited ? ` · Edited ${edited}` : ''}{!SMART.has(l.id) && l.visibility === 'private' ? ' · Private' : ''}{l.originBy ? ` · copied from @${l.originBy}` : ''}</span>
              </a>
              {!SMART.has(l.id) && (
                <button type="button" className={`pin-toggle${l.pinnedAt ? ' on' : ''}`}
                  aria-label={l.pinnedAt ? `Unpin ${l.name}` : `Pin ${l.name} to top`}
                  title={l.pinnedAt ? 'Unpin' : 'Pin to top'}
                  onClick={() => setPlaylistPinned(l.id, !l.pinnedAt)}>
                  <Icon name="pin" size={17} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <TrashSection />
    </main>
  );
}

/**
 * Deleted playlists wait here instead of vanishing: a playlist is a name and a handful of song
 * slugs, so keeping every one of them costs almost nothing and a wrong tap costs nothing at all.
 */
function TrashSection() {
  const gone = trash.use();
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  if (!gone.length) return null;
  const ago = (ts: number) => {
    const days = Math.floor((Date.now() - ts) / 86400000);
    if (days <= 0) return 'today';
    return days === 1 ? 'yesterday' : `${days} days ago`;
  };
  return (
    <section className="trash">
      <div className="row wrap trash-head">
        <h2>Trash</h2>
        <small className="muted">{gone.length} {gone.length === 1 ? 'playlist' : 'playlists'} · restorable</small>
        <span className="grow" />
        {confirmEmpty ? (
          <span className="row">
            <button type="button" className="btn ghost" onClick={() => setConfirmEmpty(false)}>Keep them</button>
            <button type="button" className="btn" onClick={() => { emptyTrash(); setConfirmEmpty(false); toast('Trash emptied'); }}>
              <Icon name="trash" size={15} />Empty the trash
            </button>
          </span>
        ) : (
          <button type="button" className="btn ghost" onClick={() => setConfirmEmpty(true)}>Empty the trash</button>
        )}
      </div>
      <ul className="rows">
        {gone.map((p) => (
          <li key={p.id} className="trash-row">
            <span className="who">
              <strong>{p.name}</strong>
              <small className="muted">
                {p.slugs.length} {p.slugs.length === 1 ? 'song' : 'songs'} · deleted {ago(p.deletedAt)}
              </small>
            </span>
            <span className="row trash-actions">
              <button type="button" className="btn ghost" onClick={() => { restoreFromTrash(p.id); toast(`Restored “${p.name}”`); }}>
                <Icon name="back" size={15} />Restore
              </button>
              <button type="button" className="btn ghost" aria-label={`Delete ${p.name} for good`}
                onClick={() => { purgeTrash(p.id); toast('Deleted for good'); }}>
                <Icon name="trash" size={15} />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Sort = 'mine' | 'title' | 'artist';

export function PlaylistPage({ id, songs, onPlay, current, navigate }: { id: string; songs: Song[]; onPlay: (slug: string, context: string[]) => void; current: string | null; navigate: (path: string) => void }) {
  const list = useLists(songs).find((l) => l.id === id);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('mine');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // who saved a copy — the server only answers this for the playlist's owner
  const [copiedBy, setCopiedBy] = useState<{ username: string; name: string; avatar: number; isOfficial: boolean }[]>([]);
  const drag = useRef<{ slug: string; startY: number; lastY: number; rowH: number; row: HTMLElement } | null>(null);

  const pubId = list?.pub;
  useEffect(() => {
    setCopiedBy([]);
    if (!pubId) return;
    let alive = true;
    fetch(`/api/playlist?id=${encodeURIComponent(pubId)}`, { credentials: 'same-origin' })
      .then((r) => r.json().catch(() => ({})))
      .then((r) => { if (alive && Array.isArray(r.copiedBy)) setCopiedBy(r.copiedBy); })
      .catch(() => { /* the credit line simply stays hidden */ });
    return () => { alive = false; };
  }, [pubId]);
  if (!list) {
    const inTrash = trash.get().find((t) => t.id === id);
    return (
      <main className="page notice">
        {inTrash ? (
          <>
            <h2>“{inTrash.name}” is in the trash</h2>
            <p className="muted">
              {inTrash.slugs.length} {inTrash.slugs.length === 1 ? 'song' : 'songs'} · deleted
              {' '}{new Date(inTrash.deletedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
            </p>
            <div className="row wrap">
              <button className="btn on" onClick={() => { restoreFromTrash(inTrash.id); toast(`Restored “${inTrash.name}”`); }}>
                <Icon name="back" size={16} />Restore it
              </button>
              <button className="btn ghost" onClick={() => navigate('/playlists')}>Go to playlists</button>
            </div>
          </>
        ) : (
          <>
            <h2>That playlist isn’t on this device</h2>
            <button className="btn" onClick={() => navigate('/playlists')}>Go to playlists</button>
          </>
        )}
      </main>
    );
  }
  const own = !SMART.has(id);
  const items = tracks(list, songs);
  const q = query.trim().toLowerCase();
  const visible = items
    .filter((t) => !q || `${t.song.title} ${t.song.artist}`.toLowerCase().includes(q))
    .sort((a, b) => sort === 'title' ? a.song.title.localeCompare(b.song.title) : sort === 'artist' ? a.song.artist.localeCompare(b.song.artist) || a.song.title.localeCompare(b.song.title) : 0);
  const shownSlugs = visible.map((t) => t.song.slug);
  const playSlugs = shownSlugs.length ? shownSlugs : items.map((t) => t.song.slug);
  const canDrag = own && sort === 'mine' && !q;
  const removable = own || id === FAVOURITES;

  const reorder = (from: number, to: number) => {
    const next = [...list.slugs];
    const [s] = next.splice(from, 1);
    next.splice(to, 0, s);
    setPlaylistSlugs(id, next);
  };
  const moveBy = (slug: string, by: number) => {
    const from = list.slugs.indexOf(slug);
    const to = Math.min(list.slugs.length - 1, Math.max(0, from + by));
    if (from >= 0 && to !== from) reorder(from, to);
  };

  /** Removes songs, with Undo: a mistaken tap must never cost the listener their list. */
  const removeSongs = (victims: string[]) => {
    if (!victims.length) return;
    const label = `Removed ${victims.length} ${victims.length === 1 ? 'song' : 'songs'}`;
    if (id === FAVOURITES) {
      victims.forEach(toggleFavourite);
      toast(label, { label: 'Undo', run: () => victims.forEach(toggleFavourite) });
      return;
    }
    if (!own) return;
    const before = [...list.slugs];
    const gone = victims.flatMap((s) => { const i = before.indexOf(s); return i >= 0 ? [{ s, i }] : []; }).sort((a, b) => a.i - b.i);
    setPlaylistSlugs(id, before.filter((s) => !gone.some((g) => g.s === s)));
    toast(label, {
      label: 'Undo',
      run: () => {
        const next = [...(playlists.get().find((p) => p.id === id)?.slugs ?? [])];
        for (const { s, i } of gone) next.splice(Math.min(i, next.length), 0, s);
        setPlaylistSlugs(id, next);
      },
    });
  };

  const commitRename = () => {
    setEditing(false);
    const name = draft.trim();
    if (name && name !== list.name) { updatePlaylist(id, (p) => ({ ...p, name: name.slice(0, 60) })); toast('Renamed'); }
  };

  const deleteThis = () => {
    setMenuOpen(false);
    const removed = removePlaylist(id);
    navigate('/playlists');
    if (removed) toast(`Deleted “${removed.playlist.name}”`, { label: 'Undo', run: () => restorePlaylist(removed.playlist, removed.index) });
  };

  const queueAll = () => {
    playSlugs.forEach(addLast);
    toast(`Added ${playSlugs.length} ${playSlugs.length === 1 ? 'song' : 'songs'} to the queue`);
  };

  // drag a row by its handle: it follows the finger/pointer and swaps past its neighbours.
  // Pointer moves are batched through requestAnimationFrame so the row tracks the
  // finger exactly, with no lag between events.
  const dragFrame = useRef(0);
  const dragStart = (e: RPointerEvent, slug: string) => {
    if (e.button > 0) return;
    const row = (e.currentTarget as HTMLElement).closest('li') as HTMLElement | null;
    if (!row) return;
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* the move may be lost; the list is unharmed */ }
    e.preventDefault();
    drag.current = { slug, startY: e.clientY, lastY: e.clientY, rowH: row.offsetHeight || 56, row };
    row.classList.add('dragging');
    row.style.transition = 'none';
    row.style.willChange = 'transform';
    row.closest('ul')?.classList.add('dragging-rows');
  };
  const applyDrag = () => {
    dragFrame.current = 0;
    const d = drag.current;
    if (!d) return;
    let dy = d.lastY - d.startY;
    let guard = 0;
    while (guard++ < 8) {
      const from = list.slugs.indexOf(d.slug);
      if (dy > d.rowH / 2 && from < list.slugs.length - 1) { reorder(from, from + 1); d.startY += d.rowH; dy = d.lastY - d.startY; }
      else if (dy < -d.rowH / 2 && from > 0) { reorder(from, from - 1); d.startY -= d.rowH; dy = d.lastY - d.startY; }
      else break;
    }
    d.row.style.transform = `translateY(${dy}px) scale(1.015)`;
  };
  const dragMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    d.lastY = e.clientY;
    if (!dragFrame.current) dragFrame.current = requestAnimationFrame(applyDrag);
  };
  const dragEnd = () => {
    const d = drag.current;
    if (dragFrame.current) { cancelAnimationFrame(dragFrame.current); dragFrame.current = 0; }
    if (!d) return;
    d.row.style.transition = '';
    d.row.style.willChange = '';
    d.row.style.transform = '';
    d.row.classList.remove('dragging');
    d.row.closest('ul')?.classList.remove('dragging-rows');
    drag.current = null;
  };

  const rowExtras = (slug: string) => [
    { label: 'Play from here', icon: 'play' as const, run: () => onPlay(slug, shownSlugs.slice(Math.max(0, shownSlugs.indexOf(slug)))) },
    { label: 'Play next', icon: 'next' as const, run: () => { addNext(slug); toast('Plays next'); } },
    { label: 'Add to queue', icon: 'queue' as const, run: () => { addLast(slug); toast('Added to the queue'); } },
    ...(canDrag ? [
      { label: 'Move up', icon: 'up' as const, run: () => moveBy(slug, -1) },
      { label: 'Move down', icon: 'down' as const, run: () => moveBy(slug, 1) },
    ] : []),
    ...(removable ? [
      { label: id === FAVOURITES ? 'Remove from Favourites' : 'Remove from playlist', icon: 'trash' as const, run: () => removeSongs([slug]) },
    ] : []),
  ];

  const coverMode = list.cover === 'collage' || list.cover === 'first' ? list.cover : 'pool';
  const poolDefault = playlistArtCover(PLAYLIST_ART[poolIndexFor(list.id)]);
  const setCover = (cover: string) => updatePlaylist(id, (p) => ({ ...p, cover }));
  const shuffleCover = () => setCover(playlistArtCover(randomPoolArt(poolArtOf(list.cover))));

  return (
    <main className="page">
      <div className="playlist-head">
        {/* while the name is being edited the artwork follows the typing, so you see the
            printed title change before you commit it */}
        <PlaylistCover list={list} items={items} detailed label={editing ? draft : undefined} onShuffle={own ? shuffleCover : undefined} />
        <div className="playlist-titles">
          {editing ? (
            <form className="row" onSubmit={(e) => { e.preventDefault(); commitRename(); }}>
              <input type="text" aria-label="Playlist name" value={draft} maxLength={60} autoFocus
                onChange={(e) => setDraft(e.target.value)} onBlur={commitRename}
                onKeyDown={(e) => { if (e.key === 'Escape') { setDraft(list.name); setEditing(false); } }} />
              <button className="btn" type="submit">Done</button>
            </form>
          ) : (
            <span className="title-row">
              <h1>{list.name}</h1>
              {own && (
                <button type="button" className="icon" aria-label="Rename playlist" title="Rename"
                  onClick={() => { setDraft(list.name); setEditing(true); }}>
                  <Icon name="edit" size={17} />
                </button>
              )}
            </span>
          )}
          <p className="muted small">{metaLine(items)}{current && items.some((t) => t.song.slug === current) ? ' · Playing now' : ''}{own && list.visibility === 'private' ? ' · Private' : ''}{list.originBy ? <> · Copied from <a href={`/u/${list.originBy}`} onClick={(e) => inApp(e, () => navigate(`/u/${list.originBy}`))}>@{list.originBy}</a></> : ''}</p>
          {copiedBy.length > 0 && (
            <div className="saved-by">
              <span className="muted small">Saved by</span>
              {copiedBy.slice(0, 5).map((u) => (
                <a key={u.username} className="saved-by-who" href={`/u/${u.username}`}
                  onClick={(e) => inApp(e, () => navigate(`/u/${u.username}`))}>
                  <Avatar user={u} size={22} />@{u.username}
                </a>
              ))}
              {copiedBy.length > 5 && <span className="muted small">+{copiedBy.length - 5}</span>}
            </div>
          )}
          <div className="row wrap">
            <button className="btn on" disabled={!items.length} onClick={() => onPlay(playSlugs[0], playSlugs)}><Icon name="play" size={16} />Play</button>
            <button className="btn" disabled={items.length < 2} onClick={() => { const mixed = shuffled(playSlugs); onPlay(mixed[0], mixed); }}><Icon name="shuffle" size={16} />Shuffled</button>
            <button className="btn ghost" disabled={!items.length} aria-label="Add playlist to queue" onClick={queueAll}><Icon name="queue" size={16} />Queue</button>
            {own && <button className="btn ghost" onClick={() => { if (requireAccount()) setAdding(true); }}><Icon name="plus" size={16} />Add songs</button>}
            {items.length > 1 && (
              <button className={`btn ghost ${selecting ? 'on' : ''}`} aria-pressed={selecting} aria-label="Select songs" onClick={() => { setSelecting((s) => !s); setSelected([]); }}>
                <Icon name="check" size={16} />Select
              </button>
            )}
            <button className="icon" aria-label="Playlist options" onClick={() => setMenuOpen(true)}><Icon name="more" /></button>
          </div>
        </div>
      </div>

      {items.length > 0 && (
        <div className="row wrap playlist-tools">
          <label className="grow">
            <span className="sr">Search this playlist</span>
            <input type="search" placeholder="Search this playlist" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <label>
            <span className="sr">Sort</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
              <option value="mine">My order</option>
              <option value="title">Title A–Z</option>
              <option value="artist">Artist A–Z</option>
            </select>
          </label>
        </div>
      )}

      {!items.length && (
        <p className="muted">
          {id === FAVOURITES ? 'No favourites yet. Tap the heart while a song is open.'
            : id === RECENT ? 'Nothing played yet. Songs you listen to gather here.'
            : id === DOWNLOADED ? 'Nothing saved yet. Use ⋯ on a song, then “Save for offline”.'
            : 'Empty so far. Tap “Add songs”, or open the library and use ⋯ on a song to add it here.'}
        </p>
      )}

      <ul className="rows tracks">
        {visible.map(({ song, index }) => (
          <li key={song.slug} className={current === song.slug ? 'playing' : undefined}>
            {canDrag && (
              <button type="button" className="icon grip" aria-label={`Drag to reorder ${song.title}`}
                onPointerDown={(e) => dragStart(e, song.slug)} onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={dragEnd}>
                <Icon name="grip" size={18} />
              </button>
            )}
            {selecting && (
              <input type="checkbox" className="row-check" aria-label={`Select ${song.title}`} checked={selected.includes(song.slug)}
                onChange={(e) => setSelected((s) => e.target.checked ? [...s, song.slug] : s.filter((x) => x !== song.slug))} />
            )}
            <button
              className="track"
              onClick={() => selecting ? setSelected((s) => s.includes(song.slug) ? s.filter((x) => x !== song.slug) : [...s, song.slug]) : onPlay(song.slug, shownSlugs)}
            >
              <Cover slug={song.slug} index={index} stem={song.stem} />
              <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
            </button>
            {current === song.slug && <span className="eq" aria-label="Playing now"><i /><i /><i /></span>}
            {removable && !selecting && (
              <button className="icon" aria-label={`Remove ${song.title}`} onClick={() => removeSongs([song.slug])}><Icon name="trash" size={18} /></button>
            )}
            <button className="icon" aria-label={`More for ${song.title}`} onClick={() => openMenu(song.slug, rowExtras(song.slug))}><Icon name="more" /></button>
          </li>
        ))}
      </ul>
      {items.length > 0 && !visible.length && <p className="muted">Nothing in this playlist matches “{query}”.</p>}

      {selecting && (
        <div className="select-bar" role="toolbar" aria-label="Selected songs">
          <span>{selected.length} selected</span>
          <button className="btn" disabled={!selected.length} onClick={() => { selected.forEach(addLast); toast(`Added ${selected.length} to the queue`); }}>Add to queue</button>
          <button className="btn" disabled={!selected.length} onClick={() => { removeSongs(selected); setSelected([]); }}>Remove</button>
          <button className="btn ghost" onClick={() => { setSelecting(false); setSelected([]); }}>Done</button>
        </div>
      )}

      {adding && own && (
        <AddSongs
          songs={songs}
          existing={new Set(list.slugs)}
          title={`Add to ${list.name}`}
          onClose={() => setAdding(false)}
          onAdd={(picked) => {
            const before = [...list.slugs];
            const ordered = songs.map((s) => s.slug).filter((s) => picked.includes(s));
            setPlaylistSlugs(id, [...before, ...ordered]);
            setAdding(false);
            toast(`Added ${ordered.length} ${ordered.length === 1 ? 'song' : 'songs'}`, { label: 'Undo', run: () => setPlaylistSlugs(id, before) });
          }}
        />
      )}

      {confirmDelete && own && (
        <Sheet title="Delete playlist?" onClose={() => setConfirmDelete(false)}>
          <p className="muted">“{list.name}” will be removed from your playlists. You can undo right after it’s gone — just be sure.</p>
          <div className="row wrap">
            <button type="button" className="btn danger-btn" onClick={deleteThis}><Icon name="trash" size={16} />Delete</button>
            <button type="button" className="btn ghost" onClick={() => setConfirmDelete(false)}>Keep it</button>
          </div>
        </Sheet>
      )}

      {menuOpen && (
        <Sheet title={list.name} onClose={() => setMenuOpen(false)}>
          <div className="menu">
            {own && <button onClick={() => { setMenuOpen(false); setDraft(list.name); setEditing(true); }}><Icon name="edit" size={18} />Rename</button>}
            {own && (
              <button onClick={() => { setMenuOpen(false); const nid = duplicatePlaylist(id); if (nid) toast('Playlist duplicated', { label: 'Open', run: () => navigate(`/playlist/${nid}`) }); }}>
                <Icon name="copy" size={18} />Duplicate playlist
              </button>
            )}
            {own && (
              <button onClick={() => { setPlaylistPinned(id, !list.pinnedAt); setMenuOpen(false); toast(list.pinnedAt ? 'Unpinned' : 'Pinned to top'); }}>
                <Icon name="pin" size={18} />{list.pinnedAt ? 'Unpin from top' : 'Pin to top'}
              </button>
            )}
            {own && coverMode === 'pool' && <button onClick={() => { setMenuOpen(false); shuffleCover(); }}><Icon name="shuffle" size={18} />New artwork</button>}
            {own && <button onClick={() => { setCover(coverMode === 'collage' ? poolDefault : 'collage'); setMenuOpen(false); }}><Icon name={coverMode === 'collage' ? 'check' : 'art'} size={18} />Collage cover</button>}
            {own && <button onClick={() => { setCover(coverMode === 'first' ? poolDefault : 'first'); setMenuOpen(false); }}><Icon name={coverMode === 'first' ? 'check' : 'play'} size={18} />First song cover</button>}
            {own && (
              <button onClick={() => {
                const next = list.visibility === 'private' ? 'public' : 'private';
                updatePlaylist(id, (p) => ({ ...p, visibility: next }));
                setMenuOpen(false);
                toast(next === 'private' ? 'Only you can see this playlist' : 'Public — anyone with the link can open it');
              }}>
                <Icon name={list.visibility === 'private' ? 'lock' : 'globe'} size={18} />{list.visibility === 'private' ? 'Make public' : 'Make private'}
              </button>
            )}
            {own && list.visibility !== 'private' && list.pub && (
              <button onClick={() => {
                setMenuOpen(false);
                void navigator.clipboard?.writeText(`${location.origin}/p/${list.pub}`).then(() => toast('Link copied')).catch(() => toast(`/p/${list.pub}`));
              }}>
                <Icon name="share" size={18} />Copy link
              </button>
            )}
            <button onClick={() => { setMenuOpen(false); downloadFile(`${safeName(list.name)}.json`, JSON.stringify({ app: 'quirky-chronicles', kind: 'playlist', name: list.name, slugs: list.slugs, cover: list.cover }, null, 2), 'application/json'); toast('Playlist file saved'); }}>
              <Icon name="download" size={18} />Export as file
            </button>
            <button onClick={() => { setMenuOpen(false); downloadFile(`${safeName(list.name)}.txt`, items.map((t) => `${t.song.title} — ${t.song.artist}`).join('\n') + '\n', 'text/plain'); toast('Song list saved'); }}>
              <Icon name="files" size={18} />Export song list
            </button>
            {own && (
              <button className="danger" onClick={() => { setMenuOpen(false); setConfirmDelete(true); }}><Icon name="trash" size={18} />Delete playlist</button>
            )}
          </div>
        </Sheet>
      )}
    </main>
  );
}

/** Pick many songs at once and add them to a playlist. */
function AddSongs({ songs, existing, title, onClose, onAdd }: { songs: Song[]; existing: Set<string>; title: string; onClose: () => void; onAdd: (picked: string[]) => void }) {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const indexOf = useMemo(() => new Map(songs.map((s, i) => [s.slug, i])), [songs]);
  const needle = q.trim().toLowerCase();
  const pool = songs
    .filter((s) => !existing.has(s.slug) && (!needle || `${s.title} ${s.artist}`.toLowerCase().includes(needle)))
    .slice(0, 200);
  const toggle = (slug: string) => setPicked((p) => p.includes(slug) ? p.filter((x) => x !== slug) : [...p, slug]);
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="row">
        <input type="search" placeholder="Search all songs" aria-label="Search all songs" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="pick-list">
        {pool.map((s) => (
          <label key={s.slug} className="pick-row">
            <input type="checkbox" checked={picked.includes(s.slug)} onChange={() => toggle(s.slug)} />
            <Cover slug={s.slug} index={indexOf.get(s.slug) ?? 0} stem={s.stem} />
            <span className="who"><strong>{s.title}</strong><small>{s.artist}</small></span>
          </label>
        ))}
        {!pool.length && <p className="muted">No more songs to add{needle ? ` matching “${q}”` : ''}.</p>}
      </div>
      <div className="row wrap pick-actions">
        <button className="btn on" disabled={!picked.length} onClick={() => onAdd(picked)}>
          Add {picked.length ? `${picked.length} ` : ''}{picked.length === 1 ? 'song' : 'songs'}
        </button>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  );
}
