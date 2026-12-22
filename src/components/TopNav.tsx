import { useEffect, useState } from 'react';
import { inApp, songPath, type Route } from '../lib/router';
import { Icon, type IconName } from './Icon';

export function TopNav({ route, nowSlug, navigate }: { route: Route; nowSlug: string | null; navigate: (path: string) => void }) {
  const items: { label: string; icon: IconName; path: string; on: boolean }[] = [
    { label: 'Home', icon: 'home', path: '/', on: route.page === 'home' },
    { label: 'Library', icon: 'library', path: '/library', on: route.page === 'library' },
    { label: 'Playlists', icon: 'playlist', path: '/playlists', on: route.page === 'playlists' || route.page === 'playlist' },
    { label: 'Art', icon: 'art', path: '/art', on: route.page === 'art' },
    ...(nowSlug ? [{ label: 'Listening', icon: 'listen' as const, path: songPath(nowSlug), on: route.page === 'song' }] : []),
  ];
  const [floating, setFloating] = useState(false);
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
          <a key={i.label} href={i.path} className={`${i.on ? 'on' : ''} to-${i.label.toLowerCase()}`} aria-current={i.on ? 'page' : undefined}
            onClick={(e) => inApp(e, () => (i.path === '/' ? home() : navigate(i.path)))}>
            <Icon name={i.icon} size={17} />
            {i.label}
          </a>
        ))}
      </nav>
    </header>
  );
}
