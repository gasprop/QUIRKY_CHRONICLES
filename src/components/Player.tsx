import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject } from 'react';
import { audioContext, audioDeck, unlockAudio } from '../audio/context';
import { Engine } from '../audio/engine';
import { loadStems } from '../audio/load';
import { renderMix } from '../audio/mixdown';
import { USE_MOCK } from '../config';
import { songArt } from '../lib/art';
import { freshUrl, loadSongData, type SongData } from '../lib/catalog';
import { fmt, credit } from '../lib/format';
import { activeLine, cuesFor, groupLines, lineLoop, LYRIC_MODES, withSections, type LyricMode } from '../lib/lyrics';
import { useMediaSession } from '../lib/media';
import { nowPlaying } from '../lib/nowPlaying';
import { savedAudio, versionFor } from '../lib/offline';
import { bumpLikeCache, recordPlay, requireAccount, songLikeCount } from '../lib/account';
import { autoNext, readPref, readSong, saved, toggleFavourite, useFavourites, writePref, writeSong, session, lastHeard } from '../lib/prefs';
import { cycleRepeat, getQueue, nextSlug, prevSlug, toggleShuffle, useQueue } from '../lib/queue';
import { songPath } from '../lib/router';
import type { Song } from '../lib/types';
import { openMenu } from '../lib/ui';
import { Cover } from './Cover';
import { Downloads } from './Downloads';
import { EndCard } from './EndCard';
import { Icon, type IconName } from './Icon';
import { useEngine, useFrame, useIdle } from './hooks';
import { notePresence } from '../lib/social';
import { LivingArt } from './LivingArt';
import { LyricCard } from './LyricCard';
import { Lyrics, TEXT_SIZES } from './Lyrics';
import { Mixer } from './Mixer';
import { QueuePanel } from './QueuePanel';
import { SeekBar } from './SeekBar';
import { Shortcuts } from './Shortcuts';
import { SongSocial } from './SongSocial';
import { Listener } from './StemLoader';
import { Video } from './Video';
import { Waveform } from './Waveform';

const RATES = [0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5];
const touch = () => matchMedia('(pointer: coarse)').matches;
/** Where the song list was scrolled to. The player is rebuilt for every song, which used to
 *  throw the list back to the first song; it is restored straight after each rebuild instead. */
let sideScrollTop = 0;

export interface PlayerProps {
  song: Song;
  songs: Song[];
  minimized: boolean;
  /** true when the listener picked this song by tapping it, so it should start by itself */
  autoplay: MutableRefObject<boolean>;
  /** start from this moment (a lyric search result) */
  jump: { slug: string; at: number } | null;
  onJumped: () => void;
  onSelect: (slug: string, play: boolean) => void;
  onBack: () => void;
  onClose: () => void;
  onExpand: () => void;
  /** open a profile or a playlist from the social sheet */
  navigate: (path: string) => void;
}

export function Player(props: PlayerProps) {
  const { song, autoplay } = props;
  const [engine, setEngine] = useState<Engine | null>(null);
  useEffect(() => {
    const e = new Engine(audioContext(), audioDeck());
    e.duration = song.durationMs / 1000;
    // this song the way it was left: mix and speed
    const kept = readSong(song.slug);
    e.volume = kept.volume ?? {};
    e.mute = new Set(kept.mute);
    e.solo = new Set(kept.solo);
    if (RATES.includes(kept.rate ?? 0)) e.rate = kept.rate!;
    // a shared link can point at a moment: /song/name?t=83
    const at = Number(new URLSearchParams(location.search).get('t'));
    const left = session.get();
    if (at > 0 && location.pathname === songPath(song.slug)) e.seek(at);
    else if (!autoplay.current && left?.slug === song.slug) e.seek(left.pos); // carry on where the reload interrupted
    // the finished MP3 starts at once, while the stems are still on their way
    let gone = false;
    const urls: string[] = [];
    const local = (url: string) => { urls.push(url); if (!gone) e.setOriginal(url); };
    if (USE_MOCK) void import('../mock/mock').then((m) => local(URL.createObjectURL(m.mockMix(e.ctx, song))));
    else if (saved.get()[song.slug]) void savedAudio(song).then((url) => {
      if (url) local(url); else if (!gone && song.paths.mp3) e.setOriginal(freshUrl(song.paths.mp3, versionFor(song)));
    });
    else if (song.paths.mp3) e.setOriginal(freshUrl(song.paths.mp3, versionFor(song)));
    if (autoplay.current) e.play();
    setEngine(e);
    return () => { gone = true; e.dispose(); urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [song, autoplay]); // the song object carries its own version (see songVersion)
  return engine ? <PlayerView engine={engine} {...props} /> : null;
}

type Tab = 'lyrics' | 'video' | 'mixer' | 'practice' | 'files';
let lastTab: Tab = 'lyrics'; // the open tab stays put when the song changes

function PlayerView({ engine, song, songs, minimized, jump, onJumped, onSelect, onBack, onExpand, onClose, navigate }: PlayerProps & { engine: Engine }) {
  const [tab, setTab] = useState<Tab>(() => (lastTab === 'video' && !(song.hasVideo && song.paths.video) ? 'lyrics' : lastTab));
  useEffect(() => { lastTab = tab; }, [tab]);
  const [find, setFind] = useState('');
  const sideList = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => { if (sideList.current) sideList.current.scrollTop = sideScrollTop; }, []);
  useEngine(engine);
  const [data, setData] = useState<SongData>({ peaks: null, lyrics: [], checkpoints: [] });
  const [dataErrors, setDataErrors] = useState<string[]>([]);
  const [load, setLoad] = useState<{ progress: number; error?: string; fromCache?: number }>({ progress: 0 });
  const [attempt, setAttempt] = useState(0);
  const [mark, setMark] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const timeRef = useRef<HTMLSpanElement>(null);
  const duration = engine.duration || song.durationMs / 1000;
  /** The full mix is here; the stems are still being made, so there is nothing to separate. */
  const stemsPending = song.stem === 'partial' || song.stems.length === 0;
  const looping = !!engine.loop;
  const [mode, setMode] = useState<LyricMode>(() => { const m = readPref<LyricMode>('mode', 'pure'); return m in LYRIC_MODES ? m : 'pure'; });
  const raw = cuesFor(mode, data, song.paths, dataErrors);
  const clean = data.pure?.length ? data.pure : data.practice;
  const cues = useMemo(() => withSections(raw, clean), [raw, clean]);
  const lines = useMemo(() => groupLines(cues), [cues]);
  // lyric cards are always made from the clean words
  const cardLines = useMemo(() => groupLines(cuesFor('pure', data, song.paths, dataErrors)), [data, song.paths, dataErrors]);
  const pickMode = (next: LyricMode) => { writePref('mode', next); setMode(next); setLineMark(null); };
  const liked = useFavourites().has(song.slug);
  // favourites belong to an account; taking one away is always allowed
  const [likeCount, setLikeCount] = useState(0);
  useEffect(() => {
    let alive = true;
    void songLikeCount(song.slug).then((n) => { if (alive) setLikeCount(n); });
    return () => { alive = false; };
  }, [song.slug]);
  const toggleFavouriteGuarded = () => {
    if (!liked && !requireAccount()) return;
    toggleFavourite(song.slug);
    setLikeCount((n) => Math.max(0, n + (liked ? -1 : 1)));
    bumpLikeCache(song.slug, liked ? -1 : 1);
  };
  // one quiet beat every half minute while it plays, so "here now" means now
  useEffect(() => {
    if (!engine.playing || minimized) return;
    notePresence(song.slug);
    const id = setInterval(() => notePresence(song.slug), 30000);
    return () => clearInterval(id);
  }, [engine.playing, song.slug, minimized]);

  // quietly note seconds actually listened (flushed as the song changes)
  const engineRef = useRef(engine);
  useEffect(() => { engineRef.current = engine; }, [engine]);
  const heardRef = useRef(0);
  useEffect(() => {
    const id = setInterval(() => {
      if (engineRef.current?.playing) heardRef.current += 5;
      if (heardRef.current >= 30) { recordPlay(song.slug, heardRef.current); heardRef.current = 0; }
    }, 5000);
    return () => {
      clearInterval(id);
      if (heardRef.current >= 3) recordPlay(song.slug, heardRef.current);
      heardRef.current = 0;
    };
  }, [song.slug]);
  const help = useRef<HTMLDialogElement>(null);
  const [ended, setEnded] = useState(false);
  const idle = useIdle(engine.playing);
  // the home page's record turns, and names this song, only while there is music
  useEffect(() => {
    if (!engine.playing) return;
    lastHeard.set(song.slug);
    document.documentElement.dataset.playing = '';
    return () => { delete document.documentElement.dataset.playing; };
  }, [engine.playing, song.slug]);
  useEffect(() => {
    nowPlaying.current = { slug: song.slug, engine, peaks: data.peaks?.peaks ?? null, cues: data.pure?.length ? data.pure : data.lyrics, progress: load.progress };
    return () => { nowPlaying.current = null; };
  }, [engine, song.slug, data.peaks, data.pure, data.lyrics, load.progress]);
  const queue = useQueue();
  const [panel, setPanel] = useState<'queue' | 'card' | null>(null);
  const [living, setLiving] = useState(() => readPref('living', false));
  const [full, setFull] = useState(false);
  const [textSize, setTextSize] = useState(() => readPref('text', 1));
  const [lineMark, setLineMark] = useState<{ a: number; b: number } | null>(null);
  const [resume, setResume] = useState<number | null>(() => {
    const pos = readSong(song.slug).pos ?? 0;
    return pos > 10 && pos < song.durationMs / 1000 - 10 && !(engine.position() > 0) && jump?.slug !== song.slug ? pos : null;
  });

  // the time in a shared link is used once
  useEffect(() => { if (/[?&]t=/.test(location.search)) history.replaceState(history.state, '', location.pathname); }, []);

  // remember mix, speed and place
  useEffect(() => {
    const keepMix = () => writeSong(song.slug, { volume: engine.volume, mute: [...engine.mute], solo: [...engine.solo], rate: engine.rate });
    const keepPlace = () => {
      const pos = engine.position();
      if (session.get()?.slug === song.slug) session.set({ slug: song.slug, pos });
      if (pos > 10) writeSong(song.slug, { pos: pos < engine.duration - 10 ? Math.floor(pos) : 0 });
    };
    const off = engine.subscribe(() => { keepMix(); keepPlace(); });
    const id = setInterval(keepPlace, 3000);
    addEventListener('pagehide', keepPlace);
    return () => { off(); clearInterval(id); removeEventListener('pagehide', keepPlace); keepPlace(); };
  }, [engine, song.slug]);

  // keep the screen on while singing along, and wake the sound again after a call or app switch
  useEffect(() => {
    if (!engine.playing) return;
    let lock: { release: () => Promise<void> } | null = null;
    let over = false;
    const hold = () => {
      if (document.visibilityState !== 'visible') return;
      unlockAudio();
      void navigator.wakeLock?.request('screen').then((l) => { if (over) void l.release(); else lock = l; }).catch(() => {});
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => { over = true; document.removeEventListener('visibilitychange', hold); void lock?.release(); };
  }, [engine, engine.playing]);

  useEffect(() => {
    if (jump?.slug !== song.slug) return;
    unlockAudio();
    engine.seek(jump.at);
    engine.play();
    onJumped();
  }, [jump, engine, song.slug, onJumped]);

  // Phones silence Web Audio when the screen locks: hand over to the audio element, with a copy of a custom mix.
  useEffect(() => {
    if (!touch()) return;
    const visibility = () => engine.setHidden(document.visibilityState === 'hidden');
    visibility();
    document.addEventListener('visibilitychange', visibility);
    let mixed = '', url = '', timer: ReturnType<typeof setTimeout> | undefined, gone = false;
    const prepare = () => {
      const key = engine.ready && !engine.neutral ? JSON.stringify([engine.volume, [...engine.mute], [...engine.solo]]) : '';
      if (key === mixed) return;
      mixed = key;
      clearTimeout(timer);
      if (!key) return;
      timer = setTimeout(() => void renderMix(engine).then((blob) => {
        if (gone || mixed !== key || !blob) return;
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(blob);
        engine.setRendered(url);
      }).catch(() => {}), 700);
    };
    prepare();
    const off = engine.subscribe(prepare);
    return () => { gone = true; off(); clearTimeout(timer); document.removeEventListener('visibilitychange', visibility); if (url) URL.revokeObjectURL(url); };
  }, [engine]);

  useEffect(() => {
    let alive = true;
    void loadSongData(song, (part) => { if (alive) setData((d) => ({ ...d, ...part })); })
      .then((f) => { if (alive) setDataErrors(f); });
    return () => { alive = false; };
  }, [song]);

  useEffect(() => {
    const abort = new AbortController();
    // a partial song has no stems to fetch: the MP3 is the whole song, and the rest of the
    // page (words, waveform, loops, video) does not need them
    if (song.stem === 'partial' || song.stems.length === 0) {
      setLoad({ progress: 1 });
      return () => abort.abort();
    }
    setLoad({ progress: 0 });
    loadStems(engine.ctx, song, abort.signal, (progress) => setLoad({ progress }))
      .then(({ buffers, fromCache }) => {
        if (abort.signal.aborted) return;
        engine.setBuffers(buffers);
        writeSong(song.slug, { version: versionFor(song) });
        setLoad({ progress: 1, fromCache });
      })
      .catch((e) => {
        if (abort.signal.aborted) return;
        if (engine.output !== 'deck') engine.pause(); // the MP3 can carry on without stems
        setLoad({ progress: 0, error: e instanceof Error ? e.message : String(e) });
      });
    return () => abort.abort();
  }, [engine, song, attempt]);

  const toggle = () => {
    unlockAudio();
    if (engine.playing) engine.pause(); else engine.play();
  };

  const applyMarks = (a: number | null, b: number | null) => {
    if (a != null && b != null && a > b) [a, b] = [b, a];
    setMark({ a, b });
    engine.setLoop(a != null && b != null ? { a, b } : null);
  };
  const setA = () => {
    const p = engine.position();
    applyMarks(p, mark.b != null && mark.b > p ? mark.b : null);
  };
  const setB = () => {
    const p = engine.position();
    applyMarks(mark.a != null && mark.a < p ? mark.a : 0, p);
  };
  const toggleLoop = () => {
    if (looping) engine.setLoop(null);
    else if (mark.a != null && mark.b != null) engine.setLoop({ a: mark.a, b: mark.b });
  };

  const lineNow = () => activeLine(lines, engine.position() * 1000 + 1);
  const goLine = (by: -1 | 1) => {
    if (!lines.length) return;
    let i = lineNow();
    // "previous" first restarts the line being sung
    if (by < 0 && i >= 0 && engine.position() * 1000 - lines[i][0].startMs > 1500) i += 1;
    const to = Math.max(0, Math.min(lines.length - 1, i + by));
    engine.seek(lines[to][0].startMs / 1000);
  };
  const repeatingLine = !!lineMark && engine.loop?.a === lineMark.a && engine.loop?.b === lineMark.b;
  const repeatLine = () => {
    if (repeatingLine) { engine.setLoop(null); setMark({ a: null, b: null }); setLineMark(null); return; }
    if (!lines.length) return;
    const loop = lineLoop(lines, Math.max(0, lineNow()));
    setLineMark(loop);
    setMark(loop);
    engine.seek(loop.a);
    engine.setLoop(loop);
  };

  const all = songs.map((s) => s.slug);
  const go = (slug: string | null, play: boolean) => {
    if (!slug) return;
    if (slug === song.slug) { engine.seek(0); if (play) engine.play(); } else onSelect(slug, play);
  };
  const skip = () => go(nextSlug(getQueue(), song.slug, all, true), engine.playing);
  // like most players: "previous" first restarts the song, a second press goes to the one before
  const previous = () => { if (engine.position() > 3) engine.seek(0); else go(prevSlug(getQueue(), song.slug, all), engine.playing); };
  const toggleLiving = () => { writePref('living', !living); setLiving(!living); setTab('lyrics'); };
  const resizeText = () => { const next = (textSize + 1) % TEXT_SIZES.length; setTextSize(next); writePref('text', next); };
  const more = () => openMenu(song.slug, [
    { label: living ? 'Turn off living artwork' : 'Living artwork', icon: 'live', run: toggleLiving },
    { label: full ? 'Leave full screen' : 'Full screen', icon: full ? 'shrink' : 'expand', run: () => { setFull(!full); setTab('lyrics'); } },
    { label: `Lyrics text size (${textSize + 1} of ${TEXT_SIZES.length})`, icon: 'mic', run: resizeText },
    ...(cardLines.length ? [{ label: 'Lyric card', icon: 'files' as IconName, run: () => setPanel('card') }] : []),
    ...(touch() ? [] : [{ label: 'Keyboard shortcuts', icon: 'mixer' as IconName, run: () => help.current?.showModal() }]),
  ], () => engine.position());

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement;
    if (minimized || document.querySelector('dialog[open]')) return;
    if (t.closest('input, select, textarea, video, a')) return;
    const k = e.key.toLowerCase();
    if (k === ' ' && !t.closest('button')) toggle();
    else if (k === 'arrowleft') engine.seek(engine.position() - 5);
    else if (k === 'arrowright') engine.seek(engine.position() + 5);
    else if (k === 'a') setA();
    else if (k === 'b') setB();
    else if (k === 'l') toggleLoop();
    else if (k === ',') goLine(-1);
    else if (k === '.') goLine(1);
    else if (k === 'r') repeatLine();
    else if (k === 's') document.querySelector<HTMLButtonElement>('.sync')?.click();
    else if (k === 'f') toggleFavouriteGuarded();
    else if (k === '?') help.current?.showModal();
    else if (k === 'q') setPanel('queue');
    else if (k === 'v') toggleLiving();
    else if (k === 'escape' && full) setFull(false);
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  }, []);

  useFrame(() => {
    if (timeRef.current) timeRef.current.textContent = fmt(engine.position(), true);
    if (resume != null && engine.position() > 10) setResume(null); // already well into the song
  });

  const sectionLoop = (i: number) => {
    const a = data.checkpoints[i].timeMs / 1000;
    const b = data.checkpoints[i + 1] ? data.checkpoints[i + 1].timeMs / 1000 : duration;
    setMark({ a, b });
    engine.seek(a);
    engine.setLoop({ a, b });
  };

  const hasVideo = song.hasVideo && !!song.paths.video;
  const index = Math.max(0, songs.findIndex((s) => s.slug === song.slug));
  const art = songArt(song.slug, index);
  const artStyle = { '--art': art.image, '--deep': art.deep, '--accent': art.accent } as CSSProperties;
  useMediaSession(engine, song, art.url, previous, skip);
  engine.onEnded = () => {
    writeSong(song.slug, { pos: 0 });
    if (getQueue().repeat === 'one') { engine.seek(0); engine.play(); return; }
    const next = nextSlug(getQueue(), song.slug, all, false);
    // with the screen off there is nobody to show a countdown to
    if (next && autoNext.get() && document.visibilityState === 'hidden') go(next, true);
    else setEnded(true);
  };
  const atEnd = !engine.playing && engine.position() >= duration - 0.25;
  // replaying or moving back in the song puts the card away
  useEffect(() => { if (ended && !atEnd) setEnded(false); }, [ended, atEnd]);
  const following = ended ? nextSlug(queue, song.slug, all, true) : null;
  const followingAt = songs.findIndex((s) => s.slug === following);
  const needle = find.trim().toLowerCase();
  const pane = tab === 'practice' || tab === 'files' ? tab : 'mixer';
  const tabs: [Tab, string, IconName][] = [
    ['lyrics', 'Lyrics', 'mic'],
    ...(hasVideo ? [['video', 'Video', 'video'] as [Tab, string, IconName]] : []),
    ['mixer', 'Mixer', 'mixer'],
    ['practice', 'Practice', 'loop'],
    ['files', 'Downloads', 'files'],
  ];
  const tabButton = ([id, label, icon]: (typeof tabs)[number], active: boolean) => (
    <button key={id} className={active ? 'on' : ''} aria-current={active || undefined} onClick={() => setTab(id)}>
      <Icon name={icon} size={20} />
      <span>{label}</span>
    </button>
  );
  const playButton = (
    <button className={`play ${atEnd && !engine.playing ? 'again' : ''}`} onClick={toggle} aria-label={engine.playing ? 'Pause' : atEnd ? 'Replay' : 'Play'}>
      <Icon name={engine.playing ? 'pause' : atEnd ? 'replay' : 'play'} />
    </button>
  );
  const iconButton = (label: string, icon: IconName, run: () => void, on?: boolean, extra = '') => (
    <button className={`icon ${on ? 'on' : ''} ${extra}`} aria-label={label} title={label} aria-pressed={on} onClick={run}><Icon name={icon} /></button>
  );

  return (
    <>
      {minimized && (
        <div className="mini" style={artStyle} data-idle={idle || undefined}>
          <div className="mini-row">
          <button className="mini-open" onClick={onExpand} aria-label={`Open ${song.title}`}>
            <span className="cover">{!engine.ready && !stemsPending && !load.error && <Listener mini progress={load.progress} />}</span>
            <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
          </button>
          <button className="icon mini-skip" onClick={previous} aria-label="Previous song"><Icon name="prev" /></button>
          {playButton}
          <button className="icon mini-skip" onClick={skip} aria-label="Next song"><Icon name="next" /></button>
          <button className="icon mini-close" onClick={onClose} aria-label="Close player" title="Close player"><Icon name="close" size={18} /></button>
          </div>
          <SeekBar engine={engine} duration={duration} />
        </div>
      )}
      {ended && atEnd && (
        <EndCard song={song} mini={minimized} carriesOn={!!nextSlug(queue, song.slug, all, false)}
          next={followingAt < 0 ? null : { song: songs[followingAt], art: songArt(following!, followingAt).image }}
          onReplay={() => { setEnded(false); unlockAudio(); engine.seek(0); engine.play(); }}
          onNext={() => { setEnded(false); go(following, true); }} onClose={() => setEnded(false)} />
      )}
      <div className="shell" data-tab={tab} data-pane={pane} data-full={full || undefined} hidden={minimized} style={artStyle}>
        <nav className="side" aria-label="Songs">
          <input type="search" placeholder="Find a song" aria-label="Find a song" value={find} onChange={(e) => setFind(e.target.value)} />
          <ul ref={sideList} onScroll={(e) => { sideScrollTop = e.currentTarget.scrollTop; }}>
            {songs.map((s, i) => (
              <li key={s.slug} hidden={!!needle && !`${s.title} ${s.artist}`.toLowerCase().includes(needle)}>
                <button className={s.slug === song.slug ? 'on' : ''} onClick={() => { if (s.slug !== song.slug) onSelect(s.slug, true); }}>
                  <Cover slug={s.slug} index={i} stem={s.stem} />
                  <span className="who"><strong>{s.title}</strong><small>{s.artist}</small></span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <header className="np-top">
          <button className="icon back" onClick={onBack} aria-label="Back"><Icon name="down" /></button>
          <div className="who">
            <h1 className={song.title.length > 22 ? 'long' : ''} title={song.title}>{song.title}</h1>
            <small>{credit(song)}</small>
            <SongSocial slug={song.slug} navigate={navigate} />
          </div>
          <div className="np-actions">
            {iconButton('Favourite', liked ? 'heartFull' : 'heart', toggleFavouriteGuarded, liked)}
            {likeCount > 0 && <span className="like-count" aria-label={`${likeCount} likes`}>{likeCount}</span>}
            {iconButton('Living artwork', 'live', toggleLiving, living)}
            {iconButton('Full screen', full ? 'shrink' : 'expand', () => { setFull(!full); setTab('lyrics'); }, full, 'wide')}
            {iconButton('More', 'more', more)}
          </div>
        </header>

        <section className={`stage ${living ? 'is-living' : ''}`} aria-label="Lyrics" data-idle={idle || undefined}>
          {living && <LivingArt engine={engine} art={art} peaks={data.peaks?.peaks ?? null} />}
          <div className="modes" role="group" aria-label="Lyrics mode">
            {(Object.keys(LYRIC_MODES) as LyricMode[]).map((m) => (
              <button key={m} className={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => pickMode(m)}>{LYRIC_MODES[m]}</button>
            ))}
          </div>
          <Lyrics key={mode} engine={engine} cues={cues} practice={mode === 'practice'} size={textSize}>
            {resume != null && (
              <span className="chip">
                <button onClick={() => { unlockAudio(); engine.seek(resume); engine.play(); setResume(null); }}>Resume from {fmt(resume)}</button>
                <button aria-label="Dismiss resume" onClick={() => setResume(null)}>✕</button>
              </span>
            )}
          </Lyrics>
        </section>

        <aside className="aside">
          {hasVideo && <Video engine={engine} path={song.paths.video!} version={versionFor(song)} onToggle={toggle}
            stemsReady={engine.ready || !!load.error} stemProgress={load.progress} stemsPending={stemsPending} />}
          <div className="side-tabs">{tabs.filter(([id]) => id !== 'lyrics' && id !== 'video').map((t) => tabButton(t, pane === t[0]))}</div>
          <div className="pane pane-mixer">
            {stemsPending
              ? <p className="stems-pending">Full mix · Stems pending</p>
              : <Mixer engine={engine} stems={song.stems} />}
          </div>
          <div className="pane pane-practice">
            <section aria-label="A-B loop">
              <h2>A–B loop</h2>
              <div className="row loopbar" role="group" aria-label="A-B loop">
                <button className="btn" onClick={setA}>Set A {mark.a != null && <b>{fmt(mark.a, true)}</b>}</button>
                <button className="btn" onClick={setB}>Set B {mark.b != null && <b>{fmt(mark.b, true)}</b>}</button>
                <button className={`btn ${looping ? 'on' : ''}`} aria-pressed={looping} disabled={mark.a == null || mark.b == null} onClick={toggleLoop}>Loop A–B</button>
                <button className="btn" disabled={mark.a == null && mark.b == null} onClick={() => applyMarks(null, null)}>Clear</button>
              </div>
                          </section>
            {lines.length > 0 && (
              <section aria-label="Lyric lines">
                <h2>Line by line</h2>
                <div className="row">
                  <button className="btn" onClick={() => goLine(-1)}>‹ Previous line</button>
                  <button className={`btn ${repeatingLine ? 'on' : ''}`} aria-pressed={repeatingLine} onClick={repeatLine}>Repeat line</button>
                  <button className="btn" onClick={() => goLine(1)}>Next line ›</button>
                </div>
              </section>
            )}
            <section aria-label="Sections">
              <h2>Sections</h2>
              {!data.checkpoints.length && <p className="muted">No sections marked for this song.</p>}
              <div className="checkpoints">
                {data.checkpoints.map((c, i) => (
                  <span className="checkpoint" key={`${c.label}-${c.timeMs}`}>
                    <button onClick={() => engine.seek(c.timeMs / 1000)}>{c.label} <small>{fmt(c.timeMs / 1000)}</small></button>
                    <button title={`Loop ${c.label}`} aria-label={`Loop ${c.label}`} onClick={() => sectionLoop(i)}>⟲</button>
                  </span>
                ))}
              </div>
            </section>
          </div>
          <div className="pane pane-files"><Downloads song={song} /></div>
        </aside>

        <footer className="bar" data-idle={idle || undefined}>
          <div className="bar-song">
            <span className="cover" />
            <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
          </div>
          <div className="bar-wave">
            <Waveform
              engine={engine} peaks={data.peaks?.peaks ?? null} duration={duration}
              checkpoints={data.checkpoints} mark={mark} onMarks={applyMarks}
            />
            <span className="time"><span ref={timeRef}>0:00.0</span><span>{fmt(duration)}</span></span>
          </div>
          <div className="controls">
            {iconButton('Shuffle', 'shuffle', toggleShuffle, queue.shuffle)}
            <button className="icon" onClick={previous} aria-label="Previous song"><Icon name="prev" /></button>
            {playButton}
            <button className="icon" onClick={skip} aria-label="Next song"><Icon name="next" /></button>
            <button className={`icon ${queue.repeat !== 'off' ? 'on' : ''}`} aria-label={`Repeat: ${queue.repeat}`} title={`Repeat: ${queue.repeat}`} onClick={cycleRepeat}>
              <Icon name={queue.repeat === 'one' ? 'repeatOne' : 'repeat'} />
            </button>
          </div>
          <div className="tools">
            <label className="speed" title="Speed (pitch locked)">
              <span className="sr">Speed (pitch locked)</span>
              <select value={engine.rate} onChange={(e) => engine.setRate(Number(e.target.value))}>
                {RATES.map((r) => <option key={r} value={r}>{r}×</option>)}
              </select>
            </label>
            <button className="icon" onClick={() => engine.seek(engine.position() - 5)} aria-label="Back 5 seconds"><Icon name="back" size={20} /></button>
            <button className="icon" onClick={() => engine.seek(engine.position() + 5)} aria-label="Forward 5 seconds"><Icon name="forward" size={20} /></button>
            <button className={`icon ${looping && !repeatingLine ? 'on' : ''}`} aria-label="Loop" title="A–B loop" aria-pressed={looping}
              onClick={() => { if (mark.a != null && mark.b != null) toggleLoop(); else setTab('practice'); }}>
              <span className="ab">A–B</span>
            </button>
            {iconButton('Repeat this line', 'line', repeatLine, repeatingLine)}
            {iconButton('Queue', 'queue', () => setPanel('queue'))}
          </div>
          <div className={`status ${(engine.ready || stemsPending) && !load.error && !dataErrors.length ? 'sr' : ''}`} role="status">
            {stemsPending ? (
              <span>Full mix · Stems pending</span>
            ) : load.error ? (
              <>Couldn’t load the stems ({load.error}). <button className="btn" onClick={() => setAttempt((n) => n + 1)}>Retry</button></>
            ) : !engine.ready ? (
              <><Listener mini progress={load.progress} /><progress value={load.progress} max={1} /> {engine.output === 'deck' ? 'Playing the full mix · loading stems' : 'Loading stems…'} {Math.round(load.progress * 100)}%</>
            ) : (
              <span>{load.fromCache === song.stems.length ? 'Loaded from your device cache' : 'Stems ready'}</span>
            )}
            {dataErrors.length > 0 && <span> · Not available: {dataErrors.join(', ')}</span>}
          </div>
        </footer>

        <Shortcuts ref={help} />

        <nav className="tabs" aria-label="Views">{tabs.map((t) => tabButton(t, tab === t[0]))}</nav>
      </div>
      {panel === 'queue' && <QueuePanel songs={songs} current={song} onPlay={(slug) => { setPanel(null); go(slug, true); }} onClose={() => setPanel(null)} />}
      {panel === 'card' && <LyricCard song={song} index={index} lines={cardLines} start={activeLine(cardLines, engine.position() * 1000 + 1)} onClose={() => setPanel(null)} />}
    </>
  );
}
