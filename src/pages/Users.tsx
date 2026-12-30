import { PrivateIcon, setPrivate } from '../components/PrivateListening';
import { peek, remember, viewerEpoch, unchanged } from '../lib/snapshots';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { MutualMark } from '../components/MutualMark';
import { Cover } from '../components/Cover';
import { Icon, type IconName } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { SongStatBar } from '../components/SongStat';
import { loadSongStats, refreshMe, regenerateCode, requireAccount, useMe } from '../lib/account';
import { playlistArtUrl, poolArtOf } from '../lib/playlistArt';
import { discoverPath, inApp, type DiscoverTab } from '../lib/router';
import { ArtistsSection } from './Artists';
import { ArtistFace } from '../components/ArtistFace';
import { ArtLabel } from '../components/ArtLabel';
import { artistSlug, creditNames } from '../lib/artists';
import { toast } from '../lib/ui';
import { incognito, type Playlist } from '../lib/prefs';
import type { Song } from '../lib/types';

interface PublicUser {
  username: string; name: string; isOfficial: boolean; avatar: number;
  followers?: number; playlists?: number; createdAt?: string | null; badges?: Badge[];
  plays?: number; seconds?: number;
  /** That person follows the reader back. */
  followsMe?: boolean;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Couldn’t load');
  return data as T;
}

/** The founder's mark: the one badge that is meant to be loud. */
export function FounderBadge() {
  return <span className="badge-founder">Founder</span>;
}

const BADGE_ICONS: Record<string, IconName> = { listener: 'listen', maker: 'playlist', collector: 'heart' };
const BADGE_CLASS: Record<string, string> = {
  founder: 'badge-founder', listener: 'badge-listener', maker: 'badge-maker', collector: 'badge-collector',
};

export type Badge = { id: string; label: string };
const BADGE_TITLES: Record<string, string> = {
  founder: 'Founder',
  listener: 'Top listener',
  maker: 'Playlist maker',
  collector: 'Collector',
};

/**
 * Earned marks. `compact` is for rows: on a phone the quieter badges shrink to
 * their icon, so a name with several marks still fits; the founder keeps its word.
 */
export function ProfileBadges({ badges, compact }: { badges: Badge[]; compact?: boolean }) {
  if (!badges.length) return null;
  return (
    <div className={`row wrap profile-badges${compact ? ' is-compact' : ''}`}>
      {badges.map((b) => (
        <span key={b.id} className={`badge${BADGE_CLASS[b.id] ? ` ${BADGE_CLASS[b.id]}` : ''}`}
          title={BADGE_TITLES[b.id] ?? b.label} aria-label={BADGE_TITLES[b.id] ?? b.label}>
          {BADGE_ICONS[b.id] && <Icon name={BADGE_ICONS[b.id]} size={11} />}
          <span className="badge-label">{b.label}</span>
        </span>
      ))}
    </div>
  );
}

function SkeletonRows({ n = 5 }: { n?: number }) {
  return (
    <ul className="user-list" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <li key={i}><div className="bone" style={{ height: 68, borderRadius: 16 }} /></li>
      ))}
    </ul>
  );
}

/** People search + list — now lives inside Discover as the Users pill. */
export function UsersSection({ navigate }: { navigate: (path: string) => void }) {
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<PublicUser[] | null>(null);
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
    <>
      <div className="row wrap">
        <label className="grow">
          <span className="sr">Search people</span>
          <input type="search" placeholder="Search name or @username" aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      {failed ? <p className="muted">People couldn’t be loaded.</p>
        : users === null ? <SkeletonRows />
        : !users.length ? <p className="muted">{q ? 'No one matches that search.' : 'No accounts yet.'}</p>
        : (
          <ul className="user-list">
            {users.map((u) => (
              <li key={u.username}>
                <a href={`/u/${u.username}`} className="user-row" onClick={(e) => inApp(e, () => navigate(`/u/${u.username}`))}>
                  <Avatar user={u} size={58} />
                  <span className="who">
                    <strong>{u.name}{u.followsMe && <MutualMark />}</strong>
                    <ProfileBadges badges={u.badges ?? []} compact />
                    <small>@{u.username} · {u.followers ?? 0} followers · {u.playlists ?? 0} public playlists</small>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
    </>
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
  /** They follow you. */
  followsMe?: boolean;
  /** Days in a row with a listen, and whether today is one of them. */
  streak?: { days: number; today: boolean };
  /** Your own setting: keep your name off the "who liked this" lists. */
  hideLikes?: boolean;
  stats: { followers: number; following: number; plays: number; seconds: number; bySlug: Record<string, number> };
  followersList: PublicUser[];
  followingList: PublicUser[];
  badges: { id: string; label: string }[];
  playlists: (Playlist & { serverId?: string; likes?: number; views?: number; copies?: number })[];
}

type PeopleTab = 'followers' | 'following';

function Connections({profile, initial, close, navigate, onSelf}: {
  profile:ProfileData; initial:PeopleTab; close:()=>void; navigate:(path:string)=>void;
  onSelf:(data:ProfileData)=>void;
}) {
  const viewer = useMe();
  const [tab,setTab] = useState(initial);
  const [query,setQuery] = useState('');
  const [busy,setBusy] = useState('');
  const [self,setSelf] = useState<ProfileData|null>(()=>profile.isMe ? profile : peek('self', viewer?.username ?? ''));
  const [ticket] = useState(viewerEpoch);
  const source = profile.isMe && self ? self : profile;
  const followers = source.followersList ?? [];
  const following = source.followingList ?? [];
  const list = tab === 'followers' ? followers : following;
  const q = query.toLowerCase().trim().replace(/^@/,'');
  const rows = list.filter(person=>(person.name+' '+person.username).toLowerCase().includes(q));
  useEffect(()=>{
    if (!viewer || self) return;
    let live=true;
    getJson<ProfileData>('/api/user?username='+encodeURIComponent(viewer.username)).then(data=>{
      if(live && ticket===viewerEpoch() && data.isMe && data.user.username===viewer.username){
        setSelf(data);
        remember('self',viewer.username,data,ticket);
      }
    }).catch(()=>{});
    return ()=>{live=false};
  },[viewer,self,ticket]);
  async function toggle(person:PublicUser){
    if (!self || busy || !viewer || ticket!==viewerEpoch()) return;
    setBusy(person.username);
    try {
      const res=await fetch('/api/user',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'follow',username:person.username})});
      const result=await res.json();
      if(!res.ok || typeof result.following!=='boolean')throw Error('Couldn’t update following');
      if(ticket!==viewerEpoch())return;
      const old=self.followingList??[];
      const others=old.filter(u=>u.username!==person.username);
      const next=result.following?[person,...others]:others;
      const updated={...self,followingList:next,stats:{...self.stats,following:Math.max(0,self.stats.following+next.length-old.length)}};
      setSelf(updated);
      remember('self',viewer.username,updated,ticket);
      if(profile.isMe)onSelf(updated);
    }catch{toast('Couldn’t update following. Please try again.')}
    finally{setBusy('')}
  }
  return <Sheet title={profile.user.name} onClose={close}>
    <div className="connections">
      <div className="switch-list">
        {(['followers','following'] as const).map(t=><button key={t} aria-pressed={tab===t}
          onClick={()=>{setTab(t);setQuery('')}}>{t==='followers'?'Followers':'Following'} <span>{source.stats[t]}</span></button>)}
      </div>
      <input type="search" aria-label="Search connections" placeholder="Search names or @usernames" value={query} onChange={e=>setQuery(e.target.value)} />
      {source.stats[tab]>list.length && <small className="muted">Showing the latest {list.length} people</small>}
      <ul key={tab}>
        {rows.map(person=>{
          const joined=self?.followingList?.some(u=>u.username===person.username);
          const known=joined || (self && (self.followingList?.length??0)>=self.stats.following);
          const path='/u/'+person.username;
          return <li key={person.username}>
            <a className="who-link" href={path} onClick={e=>inApp(e,()=>{close();navigate(path)})}>
              <Avatar user={person} size={50} />
              <span className="who"><strong>{person.name}</strong><small>@{person.username}</small></span>
            </a>
            {viewer && viewer.username!==person.username && known && <button type="button" disabled={!!busy}
              className={'btn '+(joined?'ghost':'on')} aria-pressed={!!joined} onClick={()=>void toggle(person)}>
              {joined?'Following':'Follow'}
            </button>}
          </li>
        })}
        {!rows.length && <li className="no-people">{q?'No matching people':tab==='followers'?'No followers yet':'Nobody followed yet'}</li>}
      </ul>
    </div>
  </Sheet>;
}

function EditProfileSheet({ user, onClose, onSaved }: {
  user: PublicUser; onClose: () => void; onSaved: (u: PublicUser) => void;
}) {
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState(user.avatar);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/user', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'profile', name: name.trim(), avatar }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'Couldn’t save');
      await refreshMe();
      onSaved(r.user);
      onClose();
      toast('Saved');
    } catch (e) { toast((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <Sheet title="Edit profile" onClose={onClose}>
      <label className="field"><span>Name</span>
        <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
      </label>
      {user.isOfficial ? (
        <p className="muted small">The rhinoceros is the official avatar — it stays.</p>
      ) : (
        <>
          <p className="muted small">Picture</p>
          <div className="avatar-grid" role="radiogroup" aria-label="Profile picture">
            {Array.from({ length: 28 }, (_, i) => (
              <button key={i} type="button" role="radio" aria-checked={avatar === i}
                aria-label={`Artwork ${i + 1}`} className={`avatar-pick ${avatar === i ? 'on' : ''}`}
                onClick={() => setAvatar(i)}>
                <img src={`/avatars/p${String(i + 1).padStart(2, '0')}.jpg`} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        </>
      )}
      <div className="row wrap">
        <button type="button" className="btn on" disabled={busy || !name.trim()} onClick={() => void save()}>Save</button>
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  );
}

export function UserPage({ username, songs, navigate }: {
  username: string; songs: Song[]; navigate: (path: string) => void;
  onPlay?: (slug: string, context: string[]) => void;
}) {
  const viewer=useMe()
  const group=viewer?.username===username?'self':'people'
  const [data, setData] = useState<ProfileData | null>(()=>peek<ProfileData>(group,username));
  const [failed, setFailed] = useState(false);
  const [following, setFollowing] = useState(!!data?.isFollowing);
  const [followers, setFollowers] = useState(data?.stats.followers??0);
  const [newCode, setNewCode] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [openList, setOpenList] = useState<'followers' | 'following' | null>(null);
  const [hideLikes, setHideLikes] = useState(!!data?.hideLikes);
  // hooks must run on every render, so this stays above the early returns
  const privateListen = incognito.use();

  useEffect(() => {
    let alive = true;
    const ticket=viewerEpoch();
    getJson<ProfileData>(`/api/user?username=${encodeURIComponent(username)}`)
      .then((r) => {
        if (!alive) return;
        if (!r.user || !r.stats) throw new Error('bad profile');
        if(ticket!==viewerEpoch())return
        const {user,isMe,isFollowing,followsMe,streak,hideLikes,stats,followersList,followingList,badges,playlists}=r
        const snapshot={user,isMe,isFollowing,followsMe,streak,hideLikes,stats,followersList,followingList,badges,playlists}
        if(isMe===(group==='self'))remember(group,username,snapshot,ticket)
        setData(prev=>unchanged(prev,snapshot)?prev:snapshot); setFollowing(r.isFollowing); setFollowers(r.stats.followers); setHideLikes(!!r.hideLikes);
      })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [username,group]);

  if (failed && !data) return <main className="page notice"><h2>That profile isn’t here</h2><button className="btn" onClick={() => navigate('/discover')}>Discover people</button></main>;
  if (!data) return <main className="page"><SkeletonRows n={3} /></main>;

  const { user, isMe, stats, playlists, badges } = data;
  const since = user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : null;

  const topArtists = (() => {
    const byArtist = new Map<string, number>();
    for (const [slug, n] of Object.entries(stats.bySlug)) {
      const song = songs.find((s) => s.slug === slug);
      if (song) for (const name of creditNames(song.artist)) byArtist.set(name, (byArtist.get(name) ?? 0) + n);
    }
    return [...byArtist.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  })();

  /* One switch, and the switch is the setting: the next list reads the new answer. */
  const toggleHideLikes = async () => {
    const next = !hideLikes;
    setHideLikes(next);
    try {
      const res = await fetch('/api/user', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'profile', hideLikes: next }),
      });
      if (!res.ok) throw new Error('Could not save that');
      toast(next ? 'Your name is off the liked lists' : 'Your name shows on the liked lists');
    } catch (e) {
      setHideLikes(!next);
      toast((e as Error).message);
    }
  };

  const toggleFollow = async () => {
    if (!requireAccount()) return;
    const was = following;
    setFollowing(!was); // instantly — the server confirms after
    setFollowers((n) => Math.max(0, n + (was ? -1 : 1)));
    try {
      const res = await fetch('/api/user', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'follow', username }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'Couldn’t update');
      setFollowing(r.following); setFollowers(r.followers);
    } catch (e) {
      setFollowing(was); setFollowers((n) => Math.max(0, n + (was ? 1 : -1)));
      toast((e as Error).message);
    }
  };

  return (
    <main className="page">
      <div className="profile-head">
        <Avatar user={user} size={125} />
        <div>
          <h1>
            {user.name}
            {user.isOfficial && <FounderBadge />}
            {data.followsMe && !isMe && <MutualMark />}
          </h1>
          <p className="muted profile-handle"><span>@{user.username}</span>{since && <time dateTime={user.createdAt ?? undefined}>Joined {since}</time>}</p>
          <ProfileBadges badges={badges ?? []} />
          <p className="muted small profile-stats">
            <button type="button" className="stat-btn" aria-expanded={openList === 'followers'}
              onClick={() => setOpenList(openList === 'followers' ? null : 'followers')}>{followers} followers</button>
            {' · '}
            <button type="button" className="stat-btn" aria-expanded={openList === 'following'}
              onClick={() => setOpenList(openList === 'following' ? null : 'following')}>{stats.following} following</button>
            {stats.plays > 0 && <> · {stats.plays} plays · {fmtHours(stats.seconds)} listened</>}
            {(data.streak?.days ?? 0) > 1 && (
              <> · <span className="streak" title={data.streak?.today ? 'Listened today' : 'Listen today to keep it going'}>
                {data.streak!.days} days in a row
              </span></>
            )}
          </p>
        </div>
        <div className="profile-side">
          <div className="row wrap profile-actions">
            {isMe ? (
              <>
                <button type="button" className="btn ghost" onClick={() => setEditing(true)}>
                  <Icon name="edit" size={16} />Edit profile
                </button>
                <button type="button" className="btn ghost" onClick={() => void regenerateCode().then((c) => setNewCode(c)).catch((e) => toast((e as Error).message))}>
                  <Icon name="key" size={16} />New code
                </button>
                <button type="button" className="btn ghost" onClick={() => navigate('/login')}>
                  <Icon name="out" size={16} />Account
                </button>
                <button type="button" className={`btn ghost likes-toggle${hideLikes ? ' on' : ''}`}
                  aria-pressed={!hideLikes} title={hideLikes ? 'Your name is off the liked lists' : 'Your name shows on the liked lists'}
                  onClick={() => void toggleHideLikes()}>
                  <Icon name={hideLikes ? 'eyeOff' : 'eye'} size={16} />Name on likes
                </button>
                <button type="button" className={`btn ghost private-toggle${privateListen ? ' on' : ''}`}
                  aria-pressed={privateListen} title="Pause play history and live activity"
                  onClick={() => setPrivate(!privateListen)}>
                  <PrivateIcon />{privateListen ? 'Exit private listening' : 'Private listening'}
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

      {openList && <Connections profile={data} initial={openList} close={()=>setOpenList(null)}
        navigate={navigate} onSelf={setData} />}

      {!!topArtists.length && (
        <section>
          <h2>Top artists</h2>
          <ul className="artist-row">
            {topArtists.map(([name, plays]) => {
              const path = discoverPath('artists', { artist: artistSlug(name) });
              return (
                <li key={name}>
                  <a className="artist-card" href={path} onClick={(e) => inApp(e, () => navigate(path))}>
                    <ArtistFace name={name} size={85} />
                    <strong>{name}</strong>
                    <small className="muted">{plays} {plays === 1 ? 'play' : 'plays'}</small>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <h2>{isMe ? 'Your playlists' : 'Public playlists'}</h2>
      {!playlists.length ? <p className="muted">Nothing public yet.</p> : (
        <ul className="songs playlist-grid">
          {playlists.map((p) => {
            const path = isMe ? `/playlist/${p.id}` : `/p/${p.serverId ?? p.id}`;
            const art = poolArtOf(p.cover);
            return (
              <li key={p.id}>
                <a className="song" href={path} onClick={(e) => inApp(e, () => navigate(path))}>
                  <span className="art">
                    {art ? <><img className="cover playlist-cover" src={playlistArtUrl(art)} alt="" loading="lazy" /><ArtLabel name={p.name} /></>
                      : <Cover slug={p.slugs[0] ?? p.id} index={Math.max(0, songs.findIndex((s) => s.slug === p.slugs[0]))} />}
                  </span>
                  <strong>{p.name}{p.originBy ? <small className="origin"> · copied from @{p.originBy}</small> : null}</strong>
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

      {editing && isMe && (
        <EditProfileSheet user={user} onClose={() => setEditing(false)}
          onSaved={(u) => setData((d) => (d ? { ...d, user: { ...d.user, name: u.name, avatar: u.avatar } } : d))} />
      )}
    </main>
  );
}

interface ListenerRow extends PublicUser { plays: number; seconds: number }
interface TopData {
  topPlaylists: { id: string; name: string; owner: string | null; cover: string | null; songs: number; likes: number; views: number; copies: number }[];
  topSongs: { slug: string; plays: number; likes: number }[];
  topUsers: (PublicUser & { followers: number })[];
  topListeners?: ListenerRow[];
}


/** How far back Top listeners counts, in hours; 0 is all time. */
const LISTEN_RANGES: { key: string; label: string }[] = [
  { key: '24h', label: '24h' },
  { key: '7d', label: '7 days' },
  { key: '1m', label: '1 month' },
  { key: '3m', label: '3 months' },
  { key: '1y', label: '1 year' },
  { key: 'all', label: 'All time' },
];

export function DiscoverPage({ songs, navigate, onPlay, tab, range: askedRange, artist }: {
  songs: Song[]; navigate: (path: string) => void;
  onPlay: (slug: string, context: string[]) => void;
  tab: DiscoverTab;
  range?: string;
  artist?: string;
}) {
  // tab and period live in the address, so a view can be linked, refreshed and stepped back through
  const range = LISTEN_RANGES.some((r) => r.key === askedRange) ? askedRange! : '7d';
  const [data, setData] = useState<TopData | null>(()=>peek('discover','top'));
  const [failed, setFailed] = useState(false);
  const [listeners, setListeners] = useState<Record<string, ListenerRow[]>>({});
  const [listenersFailed, setListenersFailed] = useState(false);
  const me = useMe();

  useEffect(() => {
    if (tab !== 'listeners') return;
    const ticket=viewerEpoch()
    const cached=peek<ListenerRow[]>('discover',range)
    if(cached)setListeners(prev=>({...prev,[range]:cached}))
    let alive = true;
    getJson<TopData>(`/api/top?range=${range}`)
      .then((r) => {
        if (!alive) return;
        if (!Array.isArray(r.topListeners)) throw new Error('bad listeners');
        remember('discover',range,r.topListeners,ticket)
        setListeners(prev=>unchanged(prev[range],r.topListeners)?prev:{ ...prev, [range]: r.topListeners ?? [] });
        setListenersFailed(false);
      })
      .catch(() => { if (alive) setListenersFailed(true); });
    return () => { alive = false; };
  }, [tab, range]);

  useEffect(() => {
    if (tab === 'users' || tab === 'listeners' || tab === 'artists') return; // these fetch themselves
    let alive = true;
    const ticket=viewerEpoch()
    getJson<TopData>('/api/top')
      .then((r) => { if (!alive) return; if (!Array.isArray(r.topPlaylists)) throw new Error('bad top'); remember('discover','top',r,ticket); setData(prev=>unchanged(prev,r)?prev:r); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [tab]);

  // counts for the leaderboard rows, one request
  useEffect(() => {
    if (data && tab === 'songs') void loadSongStats(data.topSongs.map((t) => t.slug));
  }, [data, tab]);

  const songOf = (slug: string) => songs.find((s) => s.slug === slug);
  const pill = (value: DiscoverTab, label: string) => (
    <button type="button" className={`btn ${tab === value ? 'on' : ''}`} aria-pressed={tab === value}
      onClick={() => navigate(discoverPath(value, { range }))}>{label}</button>
  );

  return (
    <main className="page">
      <div className="page-head"><h1>Discover</h1></div>
      <div className="row wrap pills" role="tablist" aria-label="Discover">
        {pill('artists', 'Artists')}
        {pill('songs', 'Top songs')}
        {pill('playlists', 'Top playlists')}
        {pill('listeners', 'Top listeners')}
        {pill('users', 'Users')}
      </div>

      {tab === 'listeners' && (
        <div className="row wrap pills" role="tablist" aria-label="Listening period">
          {LISTEN_RANGES.map((r) => (
            <button key={r.key} type="button" className={`btn ${range === r.key ? 'on' : ''}`}
              aria-pressed={range === r.key} onClick={() => navigate(discoverPath('listeners', { range: r.key }))}>{r.label}</button>
          ))}
        </div>
      )}

      {tab === 'artists' ? <ArtistsSection songs={songs} artist={artist} navigate={navigate} onPlay={onPlay} />
        : tab === 'users' ? <UsersSection navigate={navigate} /> : tab === 'listeners' ? (
        listenersFailed && !listeners[range] ? <p className="muted">Couldn’t be loaded.</p>
          : !listeners[range] ? <SkeletonRows />
            : !listeners[range].length ? <p className="muted">Nobody has listened in this period yet.</p>
              : (
                <ul className="user-list">
                  {listeners[range].map((u) => (
                    <li key={u.username} className="user-row static">
                      <a className="who-link" href={`/u/${u.username}`} onClick={(e) => inApp(e, () => navigate(`/u/${u.username}`))}>
                        <Avatar user={u} size={53} />
                        <span className="who">
                          <strong>{u.name}</strong>
                          <ProfileBadges badges={u.badges ?? []} compact />
                          <small>@{u.username}{me?.username === u.username ? ' · You' : ''}</small>
                        </span>
                      </a>
                      <span className="muted small listener-figure">{u.plays} plays · {fmtHours(u.seconds)}</span>
                    </li>
                  ))}
                </ul>
              )
      ) : failed && !data ? (
        <p className="muted">Couldn’t be loaded.</p>
      ) : !data ? <SkeletonRows /> : tab === 'songs' ? (
        !data.topSongs.some((t) => songOf(t.slug)) ? <p className="muted">Nothing heard yet.</p> : (
          <ul className="rows">
            {data.topSongs.filter((t) => songOf(t.slug)).map((t) => {
              const song = songOf(t.slug)!;
              return (
                <li key={t.slug}>
                  <button type="button" className="track"
                    onClick={() => onPlay(song.slug, data.topSongs.filter((x) => songOf(x.slug)).map((x) => x.slug))}>
                    <Cover slug={song.slug} index={songs.indexOf(song)} stem={song.stem} />
                    <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
                  </button>
                  <SongStatBar slug={t.slug} />
                </li>
              );
            })}
          </ul>
        )
      ) : (
        !data.topPlaylists.length ? <p className="muted">No public playlists yet.</p> : (
          <ul className="songs playlist-grid">
            {data.topPlaylists.map((p) => {
              const path = `/p/${p.id}`;
              const art = poolArtOf(p.cover);
              return (
                <li key={p.id}>
                  <a className="song" href={path} onClick={(e) => inApp(e, () => navigate(path))}>
                    <span className="art">
                      {art ? <><img className="cover playlist-cover" src={playlistArtUrl(art)} alt="" loading="lazy" /><ArtLabel name={p.name} /></>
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
        )
      )}
    </main>
  );
}
