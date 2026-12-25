import { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Cover } from '../components/Cover';
import { Icon } from '../components/Icon';
import { requireAccount, useMe } from '../lib/account';
import { playlistArtUrl, poolArtOf } from '../lib/playlistArt';
import { inApp } from '../lib/router';
import type { Song } from '../lib/types';
import { OfficialBadge } from './Users';

interface FeedPerson { username: string; name: string; isOfficial: boolean; avatar: number }
interface FeedData {
  following: FeedPerson[];
  playlists: { id: string; name: string; cover: string | null; songs: number; likes: number; views: number; owner: FeedPerson | null }[];
  listens: { slug: string; seconds: number; ts: string | null; by: FeedPerson | null }[];
}

export function FeedPage({ songs, navigate, onPlay }: {
  songs: Song[]; navigate: (path: string) => void; onPlay: (slug: string, context: string[]) => void;
}) {
  const me = useMe();
  const [data, setData] = useState<FeedData | null>(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    fetch('/api/feed', { credentials: 'same-origin' })
      .then(async (res) => {
        if (res.status === 401) { if (alive) setDenied(true); return null; }
        const r = (await res.json().catch(() => ({}))) as FeedData;
        if (alive && r && Array.isArray(r.playlists)) setData(r);
        return r;
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [me]);

  if (!me || denied) {
    return (
      <main className="page notice">
        <h2>Your feed</h2>
        <p className="muted">Playlists and listening from people you follow.</p>
        <button type="button" className="btn on" onClick={() => requireAccount()}>Sign in</button>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="page" aria-busy="true">
        <div className="page-head"><h1>Feed</h1></div>
        <ul className="user-list" aria-hidden="true">
          {[0, 1, 2].map((i) => <li key={i}><div className="bone" style={{ height: 68, borderRadius: 16 }} /></li>)}
        </ul>
      </main>
    );
  }

  const songOf = (slug: string) => songs.find((s) => s.slug === slug);

  return (
    <main className="page">
      <div className="page-head"><h1>Feed</h1><small>{data.following.length} following</small></div>

      {!data.following.length ? (
        <>
          <p className="muted">You’re not following anyone yet.</p>
          <button type="button" className="btn on" onClick={() => navigate('/users')}>Find people</button>
        </>
      ) : (
        <>
          {!!data.playlists.length && (
            <section>
              <h2>From people you follow</h2>
              <ul className="songs">
                {data.playlists.map((p) => {
                  const path = `/p/${p.id}`;
                  const art = poolArtOf(p.cover);
                  return (
                    <li key={p.id}>
                      <a className="song" href={path} onClick={(e) => inApp(e, () => navigate(path))}>
                        <span className="art">
                          {art ? <img className="cover playlist-cover" src={playlistArtUrl(art)} alt="" loading="lazy" />
                            : <span className="cover playlist-cover empty-cover"><Icon name="playlist" size={40} /></span>}
                        </span>
                        <strong>{p.name}</strong>
                        <span className="muted small">
                          {p.owner ? `@${p.owner.username} · ` : ''}{p.songs} songs{p.likes ? ` · ${p.likes} likes` : ''}{p.views ? ` · ${p.views} views` : ''}
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {!!data.listens.filter((l) => songOf(l.slug)).length && (
            <section>
              <h2>Recently listened</h2>
              <ul className="rows">
                {data.listens.filter((l) => songOf(l.slug)).map((l, i) => {
                  const song = songOf(l.slug)!;
                  return (
                    <li key={`${l.slug}-${i}`}>
                      <button type="button" className="track" onClick={() => onPlay(song.slug, songs.map((s) => s.slug))}>
                        <Cover slug={song.slug} index={songs.indexOf(song)} />
                        <span className="who">
                          <strong>{song.title}</strong>
                          <small>{song.artist}{l.by ? ` · listened by @${l.by.username}` : ''}</small>
                        </span>
                      </button>
                      {l.by && <Avatar user={l.by} size={26} />}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {!data.playlists.length && !data.listens.length && (
            <p className="muted">Quiet so far — playlists and listens from people you follow will gather here.</p>
          )}

          <section>
            <h2>Following</h2>
            <ul className="user-list">
              {data.following.map((u) => (
                <li key={u.username}>
                  <a href={`/u/${u.username}`} className="user-row" onClick={(e) => inApp(e, () => navigate(`/u/${u.username}`))}>
                    <Avatar user={u} size={44} />
                    <span className="who">
                      <strong>{u.name} {u.isOfficial && <OfficialBadge />}</strong>
                      <small>@{u.username}</small>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}
