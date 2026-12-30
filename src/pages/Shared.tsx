import { setPrivate } from '../components/PrivateListening';
import { peek, remember, viewerEpoch, unchanged } from '../lib/snapshots';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { Cover } from '../components/Cover';
import { ArtLabel } from '../components/ArtLabel';
import { Icon } from '../components/Icon';
import { logOut, pushLibraryNow, refreshUnread, requireAccount, useMe } from '../lib/account';
import { songArt } from '../lib/art';
import { playlistArtUrl, poolArtOf } from '../lib/playlistArt';
import { incognito, playlists, type Playlist } from '../lib/prefs';
import { inApp } from '../lib/router';
import { toast } from '../lib/ui';
import type { Song } from '../lib/types';
import { AuthForm } from '../components/AuthForm';
import { FounderBadge } from './Users';

interface SharedData {
  playlist: {
    id: string; name: string; slugs: string[]; cover: string | null;
    originBy: string | null; likes: number; likedByMe: boolean;
    views: number; copies: number; createdAt: string | null;
  };
  owner: { username: string; name: string; isOfficial: boolean; avatar: number } | null;
  mine: boolean;
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Couldn’t load');
  return data as T;
}
const post = <T,>(path: string, body: unknown) => apiJson<T>(path, { method: 'POST', body: JSON.stringify(body) });

function SharedCover({ cover, slugs, songs }: { cover: string | null; slugs: string[]; songs: Song[] }) {
  const art = poolArtOf(cover);
  if (art) return <img className="cover playlist-cover" src={playlistArtUrl(art)} alt="" />;
  const found = slugs.flatMap((slug) => {
    const index = songs.findIndex((s) => s.slug === slug);
    return index < 0 ? [] : [{ song: songs[index], index }];
  });
  if (cover === 'collage' && found.length) {
    const four = found.slice(0, 4);
    return (
      <span className={`cover playlist-cover collage n${four.length}`} aria-hidden="true">
        {four.map((t) => <span key={t.song.slug} style={{ '--art': songArt(t.song.slug, t.index).flat } as CSSProperties} />)}
      </span>
    );
  }
  if (cover === 'first' && found.length) {
    return <span className="cover playlist-cover" style={{ '--art': songArt(found[0].song.slug, found[0].index).flat } as CSSProperties} />;
  }
  if (cover?.startsWith('design:') && found.length) {
    const n = Number(cover.slice(7));
    return <span className="cover playlist-cover" style={{ '--art': songArt(found[0].song.slug, Number.isFinite(n) ? n : found[0].index).image } as CSSProperties} />;
  }
  return <span className="cover playlist-cover empty-cover"><Icon name="playlist" size={44} /></span>;
}

export function SharedPlaylistPage({ id, songs, onPlay, current, navigate }: {
  id: string; songs: Song[]; onPlay: (slug: string, context: string[],name?:string) => void;
  current: string | null; navigate: (path: string) => void;
}) {
  const [data, setData] = useState<SharedData | null>(null);
  const [failed, setFailed] = useState(false);
  const [likes, setLikes] = useState(0);
  const [liked, setLiked] = useState(false);
  const viewed = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    setFailed(false); setData(null);
    apiJson<SharedData>(`/api/playlist?id=${encodeURIComponent(id)}`)
      .then((r) => {
        if (!alive) return;
        if (!r.playlist) throw new Error('bad playlist');
        setData(r); setLikes(r.playlist.likes); setLiked(r.playlist.likedByMe);
        if (viewed.current !== id) {
          viewed.current = id;
          void post<{ views: number }>('/api/playlist', { action: 'view', id }).catch(() => {});
        }
      })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [id]);

  if (failed) return <main className="page notice"><h2>That playlist isn’t public</h2><button className="btn" onClick={() => navigate('/playlists')}>Go to playlists</button></main>;
  if (!data) return <main className="page"><p className="muted">Loading…</p></main>;

  const { playlist, owner, mine } = data;
  const items = playlist.slugs.flatMap((slug) => {
    const index = songs.findIndex((s) => s.slug === slug);
    return index < 0 ? [] : [{ song: songs[index], index }];
  });

  const toggleLike = async () => {
    if (!requireAccount()) return;
    const was = liked;
    setLiked(!was); setLikes((n) => Math.max(0, n + (was ? -1 : 1))); // instantly; the server confirms after
    try {
      const r = await post<{ likes: number; liked: boolean }>('/api/playlist', { action: 'like', id });
      setLikes(r.likes); setLiked(r.liked);
    } catch (e) {
      setLiked(was); setLikes((n) => Math.max(0, n + (was ? 1 : -1)));
      toast((e as Error).message);
    }
  };

  const saveCopy = async () => {
    if (!requireAccount()) return;
    try {
      const r = await post<{ playlist: Playlist & { serverId?: string } }>('/api/playlist', { action: 'copy', id });
      const copy: Playlist = {
        id: r.playlist.id, name: r.playlist.name, slugs: r.playlist.slugs, cover: r.playlist.cover,
        visibility: r.playlist.visibility, pub: r.playlist.serverId, originBy: r.playlist.originBy,
        updatedAt: r.playlist.updatedAt,
      };
      playlists.set([...playlists.get(), copy]);
      void pushLibraryNow();
      toast('Saved to your playlists');
      navigate('/playlists');
    } catch (e) { toast((e as Error).message); }
  };

  const sharedArt = poolArtOf(playlist.cover);

  return (
    <main className="page">
      <div className="playlist-head">
        <span className="playlist-cover-wrap">
          <SharedCover cover={playlist.cover} slugs={playlist.slugs} songs={songs} />
          {sharedArt && <ArtLabel name={playlist.name} />}
        </span>
        <div className="playlist-titles">
          <h1>{playlist.name}</h1>
          {owner && (
            <p className="muted small">
              by <a href={`/u/${owner.username}`} onClick={(e) => inApp(e, () => navigate(`/u/${owner.username}`))}>
                <Avatar user={owner} size={22} /> @{owner.username}
              </a>
              {owner.isOfficial && <> <FounderBadge /></>}
              {playlist.originBy && playlist.originBy !== owner.username ? <> · Copied from <a href={`/u/${playlist.originBy}`} onClick={(e) => inApp(e, () => navigate(`/u/${playlist.originBy}`))}>@{playlist.originBy}</a></> : null}
            </p>
          )}
          <p className="muted small">
            {items.length} songs · {likes} likes · {playlist.views} views{playlist.copies ? ` · ${playlist.copies} copies` : ''}
          </p>
          <div className="row wrap">
            <button className="btn on" disabled={!items.length} onClick={() => onPlay(items[0].song.slug, items.map((t) => t.song.slug),playlist.name)}>
              <Icon name="play" size={16} />Play
            </button>
            <button type="button" className={`btn ${liked ? 'on' : ''}`} aria-pressed={liked} onClick={() => void toggleLike()}>
              <Icon name={liked ? 'heartFull' : 'heart'} size={16} />{likes || ''}
            </button>
            {!mine && <button type="button" className="btn ghost" onClick={() => void saveCopy()}><Icon name="copy" size={16} />Save a copy</button>}
            {mine && <span className="muted small"><Icon name="check" size={14} />Yours</span>}
          </div>
        </div>
      </div>

      {!items.length ? <p className="muted">Nothing in here yet.</p> : (
        <ul className="rows tracks">
          {items.map(({ song, index }) => (
            <li key={song.slug} className={current === song.slug ? 'playing' : undefined}>
              <button type="button" className="track" onClick={() => onPlay(song.slug, items.map((t) => t.song.slug),playlist.name)}>
                <Cover slug={song.slug} index={index} stem={song.stem} />
                <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
              </button>
              {current === song.slug && <span className="eq" aria-label="Playing now"><i /><i /><i /></span>}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

interface Note { type: string; actor: string; avatar?: number; refId: string | null; read: boolean; ts: string | null }
const noteText = (n: Note) =>
  n.type === 'follow' ? 'started following you'
  : n.type === 'like' ? 'liked your playlist'
  : n.type === 'copy' ? 'saved a copy of your playlist'
  : 'something happened';

function Notifications() {
  const [notes, setNotes] = useState<Note[] | null>(()=>peek('notes','items'));
  useEffect(() => {
    let alive = true;
    const ticket=viewerEpoch()
    void apiJson<{ items: Note[] }>('/api/notifications')
      .then((r) => {
        if (!alive) return;
        const items=Array.isArray(r.items)?r.items:[]
        remember('notes','items',items,ticket)
        setNotes(prev=>unchanged(prev,items)?prev:items)
        void post('/api/notifications', { action: 'read' }).then(() => refreshUnread()).catch(() => {});
      })
      .catch(() => { if (alive) setNotes(prev=>prev??[]); });
    return () => { alive = false; };
  }, []);
  return (
    <section>
      <h2>Notes</h2>
      {notes === null ? <p className="muted">Loading…</p>
        : !notes.length ? <p className="muted">Nothing yet.</p>
        : (
          <ul className="note-list">
            {notes.map((n, i) => (
              <li key={i} className={`note ${n.read ? '' : 'fresh'}`}>
                <Avatar user={{ username: n.actor, avatar: n.avatar }} size={46} />
                <span className="who">
                  <strong>@{n.actor}</strong>
                  <small>{noteText(n)}{n.ts ? ` · ${new Date(n.ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}</small>
                </span>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}

export function LoginPage({ navigate }: { navigate: (path: string) => void }) {
  const me = useMe();
  const privateListen = incognito.use();
  return (
    <main className="page auth-page">
      {me ? (
        <>
          <div className="page-head"><h1>Account</h1></div>
          <div className="user-row static">
            <Avatar user={me} size={67} />
            <span className="who">
              <strong>{me.name} {me.isOfficial && <FounderBadge />}</strong>
              <small>@{me.username}</small>
            </span>
          </div>
          <div className="row wrap">
            <button type="button" className="btn" onClick={() => navigate(`/u/${me.username}`)}>View profile</button>
            <button type="button" className="btn ghost" onClick={() => void logOut().then(() => navigate('/'))}>
              <Icon name="out" size={16} />Log out
            </button>
          </div>
          <label className="private-row">
            <Icon name="eyeOff" size={18} />
            <span className="who">
              <strong>Private listening</strong>
              <small className="muted">Nothing you play is recorded or shown.</small>
            </span>
            <input type="checkbox" checked={privateListen} onChange={(e) => setPrivate(e.target.checked)} />
            <span className="switch" aria-hidden="true" />
          </label>
          <Notifications />
        </>
      ) : (
        <>
          <div className="page-head"><h1>Account</h1></div>
          <AuthForm onSuccess={() => navigate('/playlists')} />
        </>
      )}
    </main>
  );
}
