import { useEffect, useRef, useState } from 'react';
import { prefetch, useMe, useUnread } from '../lib/account';
import { incognito } from '../lib/prefs';
import { inApp, songPath, type Route } from '../lib/router';
import { Avatar } from './Avatar';
import { Icon, type IconName } from './Icon';

export function TopNav({ route, nowSlug, navigate }: { route: Route; nowSlug: string | null; navigate: (path: string) => void }) {
  const me = useMe();
  const unread = useUnread();
  const privateListen = incognito.use();
  const warm = (path: string) => {
    if (path === '/discover') prefetch('/api/top');
    else if (path === '/feed') prefetch('/api/feed');
    else if (me) prefetch(`/api/user?username=${me.username}`);
  };
  const items: { label: string; icon: IconName; path: string; on: boolean }[] = [
    { label: 'Home', icon: 'home', path: '/', on: route.page === 'home' },
    { label: 'Library', icon: 'library', path: '/library', on: route.page === 'library' },
    { label: 'Playlists', icon: 'playlist', path: '/playlists', on: route.page === 'playlists' || route.page === 'playlist' },
    { label: 'Feed', icon: 'live', path: '/feed', on: route.page === 'feed' },
    { label: 'Discover', icon: 'search', path: '/discover', on: route.page === 'discover' },
    { label: 'Art', icon: 'art', path: '/art', on: route.page === 'art' },
    { label: 'Apps', icon: 'device', path: '/apps', on: route.page === 'apps' || route.page === 'app' },
    ...(nowSlug ? [{ label: 'Listening', icon: 'listen' as const, path: songPath(nowSlug), on: route.page === 'song' }] : []),
  ];
  const [floating, setFloating] = useState(false);
  // on a phone the strip can be scrolled: keep the page you're on in view
  const activeItem = useRef<HTMLAnchorElement | null>(null);
  useEffect(() => {
    activeItem.current?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [route]);
  useEffect(() => {
    const look = () => setFloating(scrollY > 16);
    look();
    addEventListener('scroll', look, { passive: true });
    return () => removeEventListener('scroll', look);
  }, [route.page]);
  // already home: glide back up to the hero
  const home = () => {
    const there = location.pathname === '/';
    navigate('/');
    if (there) scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  return (
    <header className="nav" data-floating={floating || undefined}>
      <a className="brand" href="/" onClick={(e) => inApp(e, home)} aria-label="Stem Vault home">
        <img src="/favicon.svg" alt="" width="28" height="28" />
        <span>Stem Vault</span>
      </a>
      <nav aria-label="Main">
        {items.map((i) => (
          <a key={i.label} href={i.path} ref={i.on ? activeItem : undefined}
            className={`${i.on ? 'on' : ''} to-${i.label.toLowerCase()}`} aria-current={i.on ? 'page' : undefined}
            onMouseEnter={() => warm(i.path)} onFocus={() => warm(i.path)}
            onClick={(e) => inApp(e, () => (i.path === '/' ? home() : navigate(i.path)))}>
            <Icon name={i.icon} size={17} />
            {i.label}
          </a>
        ))}
      </nav>
      {me && privateListen && (
        <button type="button" className="nav-private" title="Private listening is on — nothing is recorded"
          aria-label="Private listening is on, turn it off" onClick={() => incognito.set(false)}>
          <Icon name="eyeOff" size={16} />
        </button>
      )}
      {me ? (
        <a className="nav-account" href={`/u/${me.username}`} aria-label={`Your profile, ${me.name}`}
          onMouseEnter={() => warm(`/u/${me.username}`)} onFocus={() => warm(`/u/${me.username}`)}
          onClick={(e) => inApp(e, () => navigate(`/u/${me.username}`))}>
          <Avatar user={me} size={30} /><span className="nav-account-label">@{me.username}</span>
          {unread > 0 && <span className="unread-dot" role="img" aria-label={`${unread} unread notes`} />}
        </a>
      ) : (
        <a className="nav-account" href="/login" aria-label="Log in"
          onClick={(e) => inApp(e, () => navigate('/login'))}>
          <Icon name="user" size={17} /><span className="nav-account-label">Log in</span>
        </a>
      )}
    </header>
  );
}
