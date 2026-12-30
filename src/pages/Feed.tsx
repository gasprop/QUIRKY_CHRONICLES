import { peek, remember, viewerEpoch, unchanged } from '../lib/snapshots';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Cover } from '../components/Cover';
import { Icon } from '../components/Icon';
import { SongStatBar } from '../components/SongStat';
import { compact } from '../lib/format';
import { loadSongStats, requireAccount, signedIn, useMe, useSessionReady } from '../lib/account';
import { playlistArtUrl, poolArtOf } from '../lib/playlistArt';
import { history } from '../lib/prefs';
import { inApp } from '../lib/router';
import { toast } from '../lib/ui';
import type { Song } from '../lib/types';
import { FounderBadge, ProfileBadges, type Badge } from './Users';
import { ArtLabel } from '../components/ArtLabel';

interface FeedPerson { username: string; name: string; isOfficial: boolean; avatar: number; badges?: Badge[] }
interface SuggestedUser extends FeedPerson { followers?: number; playlists?: number }
interface FeedPlaylist {
  id: string; name: string; cover: string | null; songs: number; likes: number; views: number;
  owner: FeedPerson | null; updatedAt: string | null;
}
interface FeedData {
  windowHours?: number;
  following: FeedPerson[];
  playlists: FeedPlaylist[];
  listens: { slug: string; seconds: number; ts: string | null; by: FeedPerson | null }[];
  songs?: { slug: string; plays: number; ts: string | null; by: FeedPerson | null }[];
}
type FeedTab = 'playlists' | 'songs' | 'listens' | 'following';
type FeedScope = 'foryou' | 'following' | 'history';

/** "just now", "5m ago", "3h ago", "2d ago"… from an ISO timestamp. */
function timeAgo(iso: string | null): string {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  if (s < 2592000) return `${Math.floor(s / 604800)}w ago`;
  return `${Math.floor(s / 2592000)}mo ago`;
}

/** "Last 7 days" / "Last 1 day" / "Last 12 hours" for the listening window caption. */
function windowLabel(hours: number): string {
  if (hours >= 48 && hours % 24 === 0) return `Last ${hours / 24} days`;
  if (hours === 24) return 'Last 1 day';
  return `Last ${Math.round(hours)} hours`;
}

export function FeedPage({ songs, navigate, onPlay }: {
  songs: Song[]; navigate: (path: string) => void; onPlay: (slug: string, context: string[]) => void;
}) {
  const me = useMe();
  const ready = useSessionReady();
  const [wantFollowing, setWantFollowing] = useState(false);
  const [feeds, setFeeds] = useState<Record<FeedScope, FeedData | null>>(()=>({ foryou:peek<FeedData>('feed','foryou'), following:peek<FeedData>('feed','following'), history:null }));
  const [failed, setFailed] = useState<Record<FeedScope, boolean>>({ foryou: false, following: false, history: false });
  const [scope, setScope] = useState<FeedScope>('foryou');
  const [tab, setTab] = useState<FeedTab>('playlists');

  const loadFeed = useCallback(async (s: FeedScope) => {
    const ticket=viewerEpoch()
    try {
      const res = await fetch(s === 'foryou' ? '/api/feed?scope=foryou' : '/api/feed', { credentials: 'same-origin' });
      if (res.status === 401) { setScope('foryou'); requireAccount(); return; }
      if (!res.ok) throw new Error('bad feed');
      const r = (await res.json().catch(() => ({}))) as FeedData;
      if (!r || !Array.isArray(r.playlists) || !Array.isArray(r.listens) || !Array.isArray(r.following)) throw new Error('bad feed');
      if (!Array.isArray(r.songs)) r.songs = [];
      if(ticket!==viewerEpoch())return
      remember('feed',s,r,ticket)
      setFeeds(prev=>unchanged(prev[s],r)?prev:{ ...prev,[s]:r });
      setFailed((prev) => (prev[s] ? { ...prev, [s]: false } : prev));
    } catch {
      setFailed((prev) => ({ ...prev, [s]: true }));
    }
  }, []);

  // For you is public, so it loads for guests too — once the session check has answered
  useEffect(() => { if (ready) void loadFeed('foryou'); }, [ready, me?.username, loadFeed]);
  // a guest who tapped Following gets taken there as soon as they sign in
  useEffect(() => {
    if (me && wantFollowing) { setScope('following'); setWantFollowing(false); }
  }, [me, wantFollowing]);
  useEffect(() => {
    if (me && scope === 'following') void loadFeed('following');
  }, [me, scope, loadFeed]);

  const songOf = useCallback((slug: string) => songs.find((s) => s.slug === slug), [songs]);
  // History is this device's own listening, so it works signed out too
  const heard = history.use();
  const heardSongs = useMemo(
    () => heard.map((slug) => songOf(slug)).filter((s): s is Song => !!s).slice(0, 30),
    [heard, songOf],
  );
  const data = scope === 'history' ? null : feeds[scope];
  // the Following content pill only exists in the Following scope
  const activeTab: FeedTab = scope === 'foryou' && tab === 'following' ? 'playlists' : tab;

  const scopePill = (value: FeedScope, label: string) => (
    <button type="button" className={`btn ${scope === value ? 'on' : ''}`} aria-pressed={scope === value}
      onClick={() => {
        if (value === 'following' && !me) { setWantFollowing(true); requireAccount(); return; }
        setScope(value);
      }}>{label}</button>
  );
  const scopeRow = (
    <div className="row wrap pills" role="tablist" aria-label="Feed scope">
      {scopePill('foryou', 'For you')}
      {scopePill('following', 'Following')}
      {scopePill('history', 'History')}
    </div>
  );

  // counts for the rows on screen: one request, cached across pages
  const statSlugs = useMemo(() => {
    if (scope === 'history') return heardSongs.map((s) => s.slug);
    if (!data) return [];
    return [...(data.songs ?? []).map((s) => s.slug), ...data.listens.map((l) => l.slug)];
  }, [scope, heardSongs, data]);
  useEffect(() => { if (statSlugs.length) void loadSongStats(statSlugs); }, [statSlugs]);

  // land on Listening when there are no playlists to show but listening exists
  useEffect(() => {
    if (!data) return;
    if (activeTab === 'playlists' && !data.playlists.length && data.listens.some((l) => songOf(l.slug))) setTab('listens');
  }, [data, activeTab, songOf]);

  if (scope === 'history') {
    return (
      <main className="page">
        <div className="page-head"><h1>Feed</h1></div>
        {scopeRow}
        {!heardSongs.length ? (
          <p className="muted">Nothing played on this device yet.</p>
        ) : (
          <ul className="rows">
            {heardSongs.map((song) => (
              <li key={song.slug}>
                <button type="button" className="track" onClick={() => onPlay(song.slug, heardSongs.map((s) => s.slug))}>
                  <Cover slug={song.slug} index={songs.indexOf(song)} stem={song.stem} />
                  <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
                </button>
                <SongStatBar slug={song.slug} />
              </li>
            ))}
          </ul>
        )}
      </main>
    );
  }
  if (!data && failed[scope]) {
    return (
      <main className="page">
        <div className="page-head"><h1>Feed</h1></div>
        {scopeRow}
        <p className="muted">Couldn't be loaded.</p>
        <button type="button" className="btn on"
          onClick={() => { setFailed((prev) => ({ ...prev, [scope]: false })); void loadFeed(scope); }}>Retry</button>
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

  const listens = data.listens.filter((l) => songOf(l.slug));
  const topSongs = (data.songs ?? []).filter((s) => songOf(s.slug));
  const quiet = !data.playlists.length && !listens.length && !topSongs.length;
  const followingPeople = feeds.following?.following ?? feeds.foryou?.following ?? [];
  const exclude = new Set([...followingPeople.map((u) => u.username), ...(me ? [me.username] : [])]);
  const pill = (value: FeedTab, label: string) => (
    <button type="button" className={`btn ${activeTab === value ? 'on' : ''}`} aria-pressed={activeTab === value}
      onClick={() => setTab(value)}>{label}</button>
  );

  const followingList = (
    <ul className="user-list">
      {data.following.map((u) => (
        <li key={u.username}>
          <a href={`/u/${u.username}`} className="user-row" onClick={(e) => inApp(e, () => navigate(`/u/${u.username}`))}>
            <Avatar user={u} size={53} />
            <span className="who">
              <strong>{u.name}</strong>
              <ProfileBadges badges={u.badges ?? []} compact />
              <small>@{u.username}</small>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );

  const suggested = (
    <Suggested navigate={navigate} exclude={exclude} onFollowed={() => { void loadFeed('foryou'); void loadFeed('following'); }} />
  );

  return (
    <main className="page">
      <div className="page-head"><h1>Feed</h1></div>
      {scopeRow}

      {scope === 'following' && !data.following.length ? (
        <>
          <p className="muted">Follow people to fill your feed with their playlists and listening.</p>
          {suggested}
        </>
      ) : quiet ? (
        <>
          <p className="muted">
            {scope === 'following'
              ? 'Quiet so far — nothing new from people you follow yet.'
              : 'Nothing here yet — public playlists and listening from everyone else will gather here.'}
          </p>
          {suggested}
          {scope === 'following' && (<><h2>Following</h2>{followingList}</>)}
        </>
      ) : (
        <>
          <div className="row wrap pills" role="tablist" aria-label="Feed">
            {pill('playlists', 'Playlists')}
            {pill('songs', 'Songs')}
            {pill('listens', 'Listening')}
            {scope === 'following' && pill('following', 'Following')}
          </div>

          {activeTab === 'playlists' && (
            !data.playlists.length ? (
              <p className="muted">{scope === 'following' ? 'No public playlists from people you follow yet.' : 'No public playlists from everyone else yet.'}</p>
            ) : (
              <ul className="songs playlist-grid">
                {data.playlists.map((p) => {
                  const path = `/p/${p.id}`;
                  const art = poolArtOf(p.cover);
                  const ago = timeAgo(p.updatedAt);
                  return (
                    <li key={p.id}>
                      <a className="song" href={path} onClick={(e) => inApp(e, () => navigate(path))}>
                        <span className="art">
                          {art ? <><img className="cover playlist-cover" src={playlistArtUrl(art)} alt="" loading="lazy" /><ArtLabel name={p.name} /></>
                            : <span className="cover playlist-cover empty-cover"><Icon name="playlist" size={40} /></span>}
                        </span>
                        <strong>{p.name}</strong>
                        {p.owner && (
                          <span className="feed-owner">
                            <Avatar user={p.owner} size={22} />
                            <span className="feed-owner-name">@{p.owner.username}</span>
                            {p.owner.isOfficial && <FounderBadge />}
                          </span>
                        )}
                        <span className="muted small">
                          {p.songs} songs{p.likes ? ` · ${p.likes} likes` : ''}
                          {p.views ? <> · <span className="eye-inline"><Icon name="eye" size={12} /></span>{compact(p.views)}</> : ''}
                          {ago ? ` · ${ago}` : ''}
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            )
          )}

          {activeTab === 'songs' && (
            <>
              {!topSongs.length ? <p className="muted">No songs played yet.</p> : (
                <ul className="rows">
                {topSongs.map((s) => {
                  const song = songOf(s.slug)!;
                  const ago = timeAgo(s.ts);
                  return (
                    <li key={s.slug}>
                      <button type="button" className="track" onClick={() => onPlay(song.slug, topSongs.map((x) => x.slug))}>
                        <Cover slug={song.slug} index={songs.indexOf(song)} stem={song.stem} />
                        <span className="who">
                          <strong>{song.title}</strong>
                          <small>{song.artist}</small>
                          {s.by && (
                            <small className="feed-byline">
                              <Avatar user={s.by} size={22} />@{s.by.username}{ago ? ` · ${ago}` : ''}
                            </small>
                          )}
                        </span>
                      </button>
                      <SongStatBar slug={s.slug} />
                    </li>
                  );
                })}
                </ul>
              )}
            </>
          )}

          {activeTab === 'listens' && (
            <>
              <p className="muted small feed-window">{windowLabel(data.windowHours ?? 168)}</p>
              {!listens.length ? <p className="muted">Nothing listened to yet.</p> : (
                <ul className="rows">
                {listens.map((l, i) => {
                  const song = songOf(l.slug)!;
                  const ago = timeAgo(l.ts);
                  return (
                    <li key={`${l.slug}-${i}`}>
                      <button type="button" className="track" onClick={() => onPlay(song.slug, listens.map((l) => l.slug))}>
                        <Cover slug={song.slug} index={songs.indexOf(song)} stem={song.stem} />
                        <span className="who">
                          <strong>{song.title}</strong>
                          <small>{song.artist}</small>
                          {(l.by || ago) && (
                            <small className="feed-byline">
                              {l.by && <><Avatar user={l.by} size={22} />@{l.by.username}</>}
                              {ago ? `${l.by ? ' · ' : ''}${ago}` : ''}
                            </small>
                          )}
                        </span>
                      </button>
                      <SongStatBar slug={l.slug} />
                    </li>
                  );
                })}
                </ul>
              )}
            </>
          )}

          {activeTab === 'following' && scope === 'following' && followingList}
        </>
      )}
    </main>
  );
}

/** People worth following — the official account first (the server pins it), then the rest. */
function Suggested({ navigate, exclude, onFollowed }: {
  navigate: (path: string) => void;
  exclude: Set<string>;
  onFollowed: () => void;
}) {
  const [users, setUsers] = useState<SuggestedUser[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/users', { credentials: 'same-origin' })
      .then((r) => r.json().catch(() => ({})))
      .then((r) => { if (alive && Array.isArray(r.users)) setUsers(r.users); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const follow = async (u: SuggestedUser) => {
    if (!signedIn()) { requireAccount(); return; }
    if (busy) return;
    setBusy(u.username);
    try {
      const res = await fetch('/api/user', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'follow', username: u.username }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'Couldn’t follow');
      toast(`Following @${u.username}`);
      onFollowed();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const shown = (users ?? []).filter((u) => !exclude.has(u.username)).slice(0, 6);
  if (users === null) return null;
  if (!shown.length) return null;

  return (
    <section>
      <h2>Suggested</h2>
      <ul className="user-list">
        {shown.map((u) => (
          <li key={u.username} className="user-row static suggest-row">
            <a href={`/u/${u.username}`} className="who-link" onClick={(e) => inApp(e, () => navigate(`/u/${u.username}`))}>
              <Avatar user={u} size={53} />
              <span className="who">
                <strong>{u.name}</strong>
                <ProfileBadges badges={u.badges ?? []} compact />
                <small>@{u.username} · {u.followers ?? 0} followers</small>
              </span>
            </a>
            <button type="button" className="btn on" disabled={busy === u.username}
              onClick={() => void follow(u)}>{busy === u.username ? '…' : 'Follow'}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
