import { cancelFlight, Spring, reduced } from './motion';
import { useLayoutEffect, useEffect, useRef, useState } from 'react';
import { useLibraryStatus, useMe, useUnread } from '../lib/account';
import { PrivateIndicator } from './PrivateListening';
import { inApp, songPath, type Route } from '../lib/router';
import { Avatar } from './Avatar';
import { Icon, type IconName } from './Icon';

export function TopNav({ route, nowSlug, navigate }: { route: Route; nowSlug: string | null; navigate: (path: string) => void }) {
  const me = useMe();const sync=useLibraryStatus();
  const unread = useUnread();
  const items: { label: string; icon: IconName; path: string; on: boolean }[] = [
    { label: 'Home', icon: 'home', path: '/', on: route.page === 'home' },
    { label: 'Library', icon: 'library', path: '/library', on: route.page === 'library' },
    { label: 'Playlists', icon: 'playlist', path: '/playlists', on: route.page === 'playlists' || route.page === 'playlist' },
    { label: 'Feed', icon: 'live', path: '/feed', on: route.page === 'feed' },
    { label: 'Discover', icon: 'search', path: '/discover', on: route.page === 'discover' },
    { label: 'Art', icon: 'art', path: '/art', on: route.page === 'art' },
    ...(nowSlug ? [{ label: 'Listening', icon: 'listen' as const, path: songPath(nowSlug), on: route.page === 'song' }] : []),
  ];
  const [floating, setFloating] = useState(false);
  // on a phone the strip can be scrolled: keep the page you're on in view
  const activeItem = useRef<HTMLAnchorElement | null>(null);
  const pill = useRef<HTMLSpanElement>(null)
  const motion = useRef<{ x: Spring; width: Spring; stripLeft: number } | null>(null)
  useLayoutEffect(() => {
    if (route.page !== 'song') cancelFlight()
    const layer = pill.current!
    const target = activeItem.current
    if (!target) { layer.style.opacity='0'; motion.current=null; return }
    const strip = target.parentElement!
    const stripLeft = strip.getBoundingClientRect().left
    const left = target.offsetLeft, width = target.offsetWidth
    const state = motion.current ??= { x:new Spring(left), width:new Spring(width), stripLeft }
    const { x, width: span } = state
    // Account for Listening being added to the centered strip.
    x.value += state.stripLeft - stripLeft
    state.stripLeft = stripLeft
    x.target = left
    span.target = width
    let frame = 0, last = performance.now()
    function paint() {
      const stretch = Math.min(23, Math.abs(x.velocity) * .008)
      const edge = x.value - (x.velocity < 0 ? stretch : 0)
      layer.style.transform = 'translate3d('+edge+'px,0,0) scaleX('+((span.value+stretch)/100)+')'
    }
    function tick(time: number) {
      const dt = Math.max(0, (time-last)/1000)
      last = time
      const moving = x.step(dt, 25)
      const sizing = span.step(dt, 24)
      paint()
      if (moving || sizing) frame = requestAnimationFrame(tick)
    }
    function align() {
      cancelAnimationFrame(frame)
      x.snap(target!.offsetLeft)
      span.snap(target!.offsetWidth)
      state.stripLeft = strip.getBoundingClientRect().left
      paint()
    }
    layer.style.opacity='1'
    if (reduced()) align()
    else tick(last)
    if (strip.scrollWidth > strip.clientWidth) strip.scrollTo({
      left: left + (width - strip.clientWidth) / 2,
      behavior: reduced() ? 'instant' : 'smooth',
    })
    const observer=new ResizeObserver(()=>{
      if (target.offsetLeft!==x.target || target.offsetWidth!==span.target) align()
      else state.stripLeft = strip.getBoundingClientRect().left
    })
    for(const item of strip.children) observer.observe(item,{box:'border-box'})
    window.addEventListener('resize',align)
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);window.removeEventListener('resize',align)}
  }, [route,nowSlug])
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
      <div className="nav-start">
        <a className="brand" href="/" onClick={(e) => inApp(e, home)} aria-label="Stem Vault home">
          <img src="/favicon.svg" alt="" width="28" height="28" />
          <span>Stem Vault</span>
        </a>
      </div>
      <nav aria-label="Main">
        <span className="nav-pill" aria-hidden="true" ref={pill} />
        {items.map((i) => (
          <a aria-label={i.label} key={i.label} href={i.path} ref={i.on ? activeItem : undefined}
            className={`${i.on ? 'on' : ''} to-${i.label.toLowerCase()}`} aria-current={i.on ? 'page' : undefined}
            onClick={(e) => inApp(e, () => (i.path === '/' ? home() : navigate(i.path)))}>
            <Icon name={i.icon} size={17} />
            <span>{i.label}</span>
          </a>
        ))}
      </nav>
      <div className="nav-end">
        {sync==="offline"&&!navigator.onLine&&<small className="offline-pill" title="Feed, Discover, likes and sync are paused">Offline</small>}
        <PrivateIndicator />
        <button className="icon nav-settings" title="Settings" aria-label="Settings"
          onClick={() => window.dispatchEvent(new Event('vault-settings'))}>
          <Icon name="settings" size={22} />
        </button>
        {me ? (
          <a className="nav-account" href={`/u/${me.username}`} aria-label={`Your profile, ${me.name}`}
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
      </div>
    </header>
  );
}
