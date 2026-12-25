import { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Cover } from '../components/Cover';
import { Icon } from '../components/Icon';
import { regenerateCode, requireAccount } from '../lib/account';
import { playlistArtUrl, poolArtOf } from '../lib/playlistArt';
import { inApp } from '../lib/router';
import { toast } from '../lib/ui';
import type { Playlist } from '../lib/prefs';
import type { Song } from '../lib/types';

interface PublicUser { username: string; name: string; isOfficial: boolean; avatar: number; followers?: number; playlists?: number; createdAt?: string | null }

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Couldn’t load');
  return data as T;
}

export function OfficialBadge() {
  return <span className="badge-official"><Icon name="check" size={12} />Official</span>;
}

function userRowPath(u: PublicUser) { return `/u/${u.username}`; }

export function UsersPage({ navigate }: { navigate: (path: string) => void }) {
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback((query: string) => {
    void getJson<{ users: PublicUser[] }>(`/api/users${query ? `?q=${encodeURIComponent(query)}` : ''}`)
      .then((r) => { setUsers(Array.isArray(r.users) ? r.users : []); setFailed(false); })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => { load(''); }, [load]);
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => load(q.trim()), 250);
  }, [q, load]);

  return (
    <main className="page">
      <div className="page-head"><h1>Users</h1><small>{users.length}</small></div>
      <div className="row wrap">
        <label className="grow">
          <span className="sr">Search people</span>
          <input type="search" placeholder="Search name or @username" aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      {failed ? <p className="muted">People couldn’t be loaded.</p> : !users.length ? (
        <p className="muted">{q ? 'No one matches that search.' : 'No accounts yet.'}</p>
      ) : (
        <ul className="user-list">
          {users.map((u) => (
            <li key={u.username}>
              <a href={userRowPath(u)} className="user-row" onClick={(e) => inApp(e, () => navigate(userRowPath(u)))}>
                <Avatar user={u} size={48} />
                <span className="who">
                  <strong>{u.name} {u.isOfficial && <OfficialBadge />}</strong>
                  <small>@{u.username} · {u.followers ?? 0} followers · {u.playlists ?? 0} public playlists</small>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function fmtHours(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s} sec`;
  if (s < 3600) return `${Math.round(s / 60)} min`;
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

interface ProfileData {
  user: PublicUser & { createdAt?: string | null };
  isMe: boolean; isFollowing: boolean;
  stats: { followers: number; following: number; plays: number; seconds: number; bySlug: Record<string, number> };
  playlists: (Playlist & { serverId?: string; likes?: number; views?: number; copies?: number })[];
}

export function UserPage({ username, songs, navigate }: {
  username: string; songs: Song[]; navigate: (path: string) => void;
  onPlay?: (slug: string, context: string[]) => void;
}) {
  const [data, setData] = useState<ProfileData | null>(null);
  const [failed, setFailed] = useState(false);
  const [following, setFollowing] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [newCode, setNewCode] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setFailed(false); setData(null);
    getJson<ProfileData>(`/api/user?username=${encodeURIComponent(username)}`)
      .then((r) => { if (!alive) return; if (!r.user || !r.stats) throw new Error('bad profile'); setData(r); setFollowing(r.isFollowing); setFollowers(r.stats.followers); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [username]);

  if (failed) return <main className="page notice"><h2>That profile isn’t here</h2><button className="btn" onClick={() => navigate('/users')}>All users</button></main>;
  if (!data) return <main className="page"><p className="muted">Loading…</p></main>;

  const { user, isMe, stats, playlists } = data;
  const since = user.createdAt ? new Date(user.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null;

  const topArtists = (() => {
    const byArtist = new Map<string, number>();
    for (const [slug, n] of Object.entries(stats.bySlug)) {
      const song = songs.find((s) => s.slug === slug);
      if (song) byArtist.set(song.artist, (byArtist.get(song.artist) ?? 0) + n);
    }
    return [...byArtist.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  })();

  const toggleFollow = async () => {
    if (!requireAccount()) return;
    try {
      const res = await fetch('/api/user', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'follow', username }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'Couldn’t update');
      setFollowing(r.following); setFollowers(r.followers);
    } catch (e) { toast((e as Error).message); }
  };

  return (
    <main className="page">
      <div className="profile-head">
        <Avatar user={user} size={104} />
        <div>
          <h1>{user.name} {user.isOfficial && <OfficialBadge />}</h1>
          <p className="muted">@{user.username}{since ? ` · Joined ${since}` : ''}</p>
          <p className="muted small">
            {followers} followers · {stats.following} following
            {stats.plays > 0 && <> · {stats.plays} plays · {fmtHours(stats.seconds)} listened</>}
          </p>
          <div className="row wrap">
            {isMe ? (
              <>
                <button type="button" className="btn ghost" onClick={() => void regenerateCode().then((c) => setNewCode(c)).catch((e) => toast((e as Error).message))}>
                  <Icon name="key" size={16} />New code
                </button>
                <button type="button" className="btn ghost" onClick={() => navigate('/login')}>
                  <Icon name="out" size={16} />Account
                </button>
              </>
            ) : (
              <button type="button" className={`btn ${following ? '' : 'on'}`} aria-pressed={following} onClick={() => void toggleFollow()}>
                {following ? 'Following' : 'Follow'}
              </button>
            )}
          </div>
          {newCode && (
            <p className="auth-code small-code">{newCode}
              <button type="button" className="btn ghost" onClick={() => void navigator.clipboard?.writeText(newCode).then(() => toast('Code copied')).catch(() => {})}>
                <Icon name="copy" size={14} />Copy
              </button>
            </p>
          )}
        </div>
      </div>

      {!!topArtists.length && (
        <section>
          <h2>Top artists</h2>
          <p className="muted small">{topArtists.map(([a, n]) => `${a} (${n})`).join(' · ')}</p>
        </section>
      )}

      <h2>{isMe ? 'Your playlists' : 'Public playlists'}</h2>
      {!playlists.length ? <p className="muted">Nothing public yet.</p> : (
        <ul className="songs">
          {playlists.map((p) => {
            const path = isMe ? `/playlist/${p.id}` : `/p/${p.serverId ?? p.id}`;
            const art = poolArtOf(p.cover);
            return (
              <li key={p.id}>
                <a className="song" href={path} onClick={(e) => inApp(e, () => navigate(path))}>
                  <span className="art">
                    {art ? <img className="cover playlist-cover" src={playlistArtUrl(art)} alt="" loading="lazy" />
                      : <Cover slug={p.slugs[0] ?? p.id} index={Math.max(0, songs.findIndex((s) => s.slug === p.slugs[0]))} />}
                  </span>
                  <strong>{p.name}{p.originBy ? <small className="origin"> · originally by @{p.originBy}</small> : null}</strong>
                  <span className="muted small">
                    {p.slugs.length} songs{p.likes ? ` · ${p.likes} likes` : ''}{p.views ? ` · ${p.views} views` : ''}
                    {isMe && p.visibility === 'private' ? ' · Private' : ''}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}

interface TopData {
  topPlaylists: { id: string; name: string; owner: string | null; cover: string | null; songs: number; likes: number; views: number; copies: number }[];
  topSongs: { slug: string; plays: number; likes: number }[];
  topUsers: (PublicUser & { followers: number })[];
}

export function TopPage({ songs, navigate, onPlay }: {
  songs: Song[]; navigate: (path: string) => void; onPlay: (slug: string, context: string[]) => void;
}) {
  const [data, setData] = useState<TopData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    getJson<TopData>('/api/top').then((r) => { if (!Array.isArray(r.topPlaylists)) throw new Error('bad top'); setData(r); }).catch(() => setFailed(true));
  }, []);

  if (failed) return <main className="page notice"><h2>Top couldn’t be loaded</h2></main>;
  if (!data) return <main className="page"><p className="muted">Loading…</p></main>;

  const songOf = (slug: string) => songs.find((s) => s.slug === slug);

  return (
    <main className="page">
      <div className="page-head"><h1>Top</h1></div>

      <section>
        <h2>Top playlists</h2>
        {!data.topPlaylists.length ? <p className="muted">No public playlists yet.</p> : (
          <ul className="songs">
            {data.topPlaylists.map((p) => {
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
                      {p.owner ? `@${p.owner} · ` : ''}{p.songs} songs · {p.likes} likes · {p.views} views{p.copies ? ` · ${p.copies} copies` : ''}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2>Top songs</h2>
        {!data.topSongs.length || !data.topSongs.some((t) => songOf(t.slug)) ? <p className="muted">Nothing heard yet.</p> : (
          <ul className="rows">
            {data.topSongs.filter((t) => songOf(t.slug)).map((t) => {
              const song = songOf(t.slug)!;
              const index = songs.indexOf(song);
              return (
                <li key={t.slug}>
                  <button type="button" className="track" onClick={() => onPlay(song.slug, songs.map((s) => s.slug))}>
                    <Cover slug={song.slug} index={index} />
                    <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
                  </button>
                  <span className="muted small">{t.plays} plays{t.likes ? ` · ${t.likes} likes` : ''}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2>Top users</h2>
        {!data.topUsers.length ? <p className="muted">No one yet.</p> : (
          <ul className="user-list">
            {data.topUsers.map((u) => (
              <li key={u.username}>
                <a href={`/u/${u.username}`} className="user-row" onClick={(e) => inApp(e, () => navigate(`/u/${u.username}`))}>
                  <Avatar user={u} size={48} />
                  <span className="who">
                    <strong>{u.name} {u.isOfficial && <OfficialBadge />}</strong>
                    <small>@{u.username} · {u.followers} followers</small>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
