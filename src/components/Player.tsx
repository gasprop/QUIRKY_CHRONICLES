import {makeEngine,useTransition} from '../audio/transition';
import {scene,chromatic,transition} from '../lib/prefs';
import {ScenePicker,useLighting} from './Listening';
import {NextButton, type PreviewFocus} from './NextButton';
import { arriveCover } from './motion';
import { localPeaks } from '../audio/peaks';
import {Volume} from './Volume';
import {changeVolume,level} from '../audio/output';
import {Sheet} from './Sheet';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import { unlockAudio } from '../audio/context';
import type { Engine } from '../audio/engine';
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
import { autoNext, incognito, livingArtwork, lyricSize, lyricMode, readSong, saved, toggleFavourite, useFavourites, writeSong, session, lastHeard } from '../lib/prefs';
import { arrived, cycleRepeat, getQueue, nextSlug, prevSlug, toggleShuffle, useQueue, type PeekSelection } from '../lib/queue';
import { songPath } from '../lib/router';
import type { Song } from '../lib/types';
import { openMenu,toast } from '../lib/ui';
import { SongSidebar } from './SongSidebar';
import { tiers } from '../lib/prefs';
import { useSavedVideo } from './Downloads';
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
import { Listener, StemProgress } from './StemLoader';
import { Video } from './Video';
import { Waveform } from './Waveform';

const RATES = [0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5];
const touch = () => matchMedia('(pointer: coarse)').matches;

export interface PlayerProps {
  song: Song;
  songs: Song[];
  minimized: boolean;

  handover:MutableRefObject<{slug:string;engine:Engine}|null>;
  full:boolean;
  quiet:boolean;
  toggleFull:()=>void;
  /** true when the listener picked this song by tapping it, so it should start by itself */
  autoplay: MutableRefObject<boolean>;
  /** start from this moment (a lyric search result) */
  jump: { slug: string; at: number } | null;
  onJumped: () => void;
  onSelect: (slug: string, play: boolean, preview?:PeekSelection) => void;
  onBack: () => void;
  onClose: () => void;
  onExpand: () => void;
  /** open a profile or a playlist from the social sheet */
  navigate: (path: string) => void;
}

// The Listening shell and sidebar belong to the listening session. The existing
// per-song runtime still owns Engine creation/disposal, all media/UI effects and
// the track-dependent grid content. Portal children use the SAME grid and DOM
// hierarchy; only their stable host and sidebar outlive the track key.
export function Player({ trackKey, ...props }: PlayerProps & { trackKey: string }) {
  const [shell, setShell] = useState<HTMLDivElement | null>(null);
  // Pointer-acquired button focus belongs to the listening session, not to a
  // track runtime: clicking a persistent sidebar row replaces that runtime.
  const pointerButton = useRef<HTMLButtonElement | null>(null);
  const previewFocus = useRef<PreviewFocus|null>(null);
  useLayoutEffect(()=>{
    const request=previewFocus.current;
    if(request&&(request.slug!==props.song.slug||request.mini!==props.minimized))previewFocus.current=null;
  },[props.song.slug,props.minimized]);
  useLayoutEffect(() => {
    const pointer = (e: PointerEvent) => {
      const button = e.isTrusted && e.button === 0 && e.target instanceof Element
        ? e.target.closest('button') : null;
      // A minimized player must not steal Space from ordinary Library,
      // navigation or other application buttons outside its own surfaces.
      pointerButton.current = button?.closest('.shell, .mini, .endcard') ? button : null;
    };
    const focus = (e: FocusEvent) => { if (e.target !== pointerButton.current) pointerButton.current = null; };
    const keyboard = (e: KeyboardEvent) => {
      // Explicit keyboard navigation or activation returns the button to its
      // native keyboard behavior, including Tab/Shift+Tab and Enter.
      if (e.key === 'Tab' || e.key === 'Enter') pointerButton.current = null;
    };
    const click = (e: MouseEvent) => {
      // Assistive/programmatic activation has no pointer click count. Let it
      // activate the button normally and discard any prior pointer provenance.
      if (e.detail === 0) pointerButton.current = null;
    };
    const blur = () => { pointerButton.current = null; };
    window.addEventListener('pointerdown', pointer, true);
    window.addEventListener('focusin', focus, true);
    window.addEventListener('keydown', keyboard, true);
    window.addEventListener('click', click, true);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('pointerdown', pointer, true);
      window.removeEventListener('focusin', focus, true);
      window.removeEventListener('keydown', keyboard, true);
      window.removeEventListener('click', click, true);
      window.removeEventListener('blur', blur);
    };
  }, []);
  const [transport, setTransport] = useState<{ key: string; playing: boolean } | null>(null);
  const reportPlaying = useCallback((key: string, playing: boolean) => {
    setTransport(previous => previous?.key === key && previous.playing === playing ? previous : { key, playing });
  }, []);
  return <>
    {/* Keep the mini player and EndCard before the shell in DOM/tab order. */}
    {shell && <TrackRuntime key={trackKey} {...props} shell={shell}
      trackKey={trackKey} reportPlaying={reportPlaying} pointerButton={pointerButton} previewFocus={previewFocus} />}
    <div ref={setShell} className="shell" data-full={props.full || undefined}
      data-quiet={props.full && props.quiet || undefined} hidden={props.minimized}>
      <SongSidebar songs={props.songs} current={props.song.slug}
        playing={transport?.key === trackKey && transport.playing} full={props.full}
        minimized={props.minimized} onSelect={props.onSelect} />
    </div>
  </>;
}

type RuntimeProps = PlayerProps & {
  shell: HTMLDivElement;
  trackKey: string;
  reportPlaying: (key: string, playing: boolean) => void;
  pointerButton: MutableRefObject<HTMLButtonElement | null>;
  previewFocus: MutableRefObject<PreviewFocus|null>;
};

const TrackRuntime = memo(function TrackRuntime(props: RuntimeProps) {
  const { song, autoplay, handover } = props;
  const [engine, setEngine] = useState<Engine | null>(null);
  // Dispose the old transport and mount its successor in the same paint.
  useLayoutEffect(() => {
    const transfer=handover.current;
    handover.current=null;
    if(transfer && transfer.slug!==song.slug)transfer.engine.dispose();
    const e=transfer?.slug===song.slug ? transfer.engine : makeEngine(song);
    // a shared link can point at a moment: /song/name?t=83
    const at = Number(new URLSearchParams(location.search).get('t'));
    const left = session.get();
    if (at > 0 && location.pathname === songPath(song.slug)) e.seek(at);
    else if (!autoplay.current && left?.slug === song.slug) e.seek(left.pos); // carry on where the reload interrupted
    // the finished MP3 starts at once, while the stems are still on their way
    let gone = false;
    const urls: string[] = [];
    const local = (url: string) => { if(gone){URL.revokeObjectURL(url);return} urls.push(url); e.setOriginal(url); };
    if (USE_MOCK) void import('../mock/mock').then((m) => local(URL.createObjectURL(m.mockMix(e.ctx, song))));
    else if (saved.get()[song.slug]) void savedAudio(song).then((url) => {
      if (url) local(url); else if (!gone && song.paths.mp3) e.setOriginal(freshUrl(song.paths.mp3, versionFor(song)));
    });
    else if (song.paths.mp3) e.setOriginal(freshUrl(song.paths.mp3, versionFor(song)));
    if (autoplay.current) e.play();
    setEngine(e);
    return () => { gone = true;e.dispose(); urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [song, autoplay,handover]); // the song object carries its own version (see songVersion)
  return engine ? <PlayerView engine={engine} {...props} /> : null;
});

type Tab = 'lyrics' | 'video' | 'mixer' | 'practice' | 'files';
let lastTab: Tab = 'lyrics'; // the open tab stays put when the song changes

function PlayerView({ engine, handover, full, quiet, toggleFull, song, songs, minimized, jump, onJumped, onSelect, onBack, onExpand, onClose, navigate, shell, trackKey, reportPlaying, pointerButton, previewFocus }: RuntimeProps & { engine: Engine }) {
  const videoFile = useSavedVideo(song);
  const [connected, setOnline] = useState(navigator.onLine);
  const online=connected;
  useEffect(() => {
    const changed = (event:Event) => setOnline(event.type==='online');
    window.addEventListener('online', changed);
    window.addEventListener('offline', changed);
    return () => {
      window.removeEventListener('online', changed);
      window.removeEventListener('offline', changed);
    };
  }, []);
  const hasVideo = song.hasVideo && !!song.paths.video;
  const [tab, setTab] = useState<Tab>(() => lastTab === 'video' && !hasVideo ? 'lyrics' : lastTab);
  useEffect(() => { if (!hasVideo && tab === 'video') setTab('lyrics'); }, [hasVideo, tab]);
  useEffect(() => { lastTab = tab; }, [tab]);
  const [lyricsFind,setLyricsFind]=useState<string|null>(null);
  useEngine(engine);
  // Send only the authoritative playing boolean to the persistent sidebar.
  // The key prevents a late report from a superseded track lighting its row.
  useLayoutEffect(() => reportPlaying(trackKey, engine.playing), [trackKey, engine.playing, reportPlaying]);
  const [data, setData] = useState<SongData>({ peaks: null, lyrics: [], checkpoints: [] });
  const [loadingLyrics,setLoadingLyrics]=useState(true);
  const [dataErrors, setDataErrors] = useState<string[]>([]);
  const [load, setLoad] = useState<{ progress: number; error?: string; fromCache?: number }>({ progress: 0 });
  const [attempt, setAttempt] = useState(0);
  const [mark, setMark] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const timeRef = useRef<HTMLSpanElement>(null);
  const duration = engine.duration || song.durationMs / 1000;
  const kept = saved.use()[song.slug];
  const localStems = (tiers.use()[song.slug] ?? 'full') === 'full' && !!kept;
  const skipStems = !online && !localStems;
  const mixOnly = !online && !engine.ready && (skipStems || !!load.error);
  const stemsPending = mixOnly || song.stem === 'partial' || song.stems.length === 0;
  const mixStatus = mixOnly ? 'Offline · Full mix only' : 'Full mix · Stems pending';
  const looping = !!engine.loop;
  const mode = lyricMode.use();
  const raw = cuesFor(mode, data, song.paths, dataErrors);
  const clean = data.pure?.length ? data.pure : data.practice;
  const cues = useMemo(() => withSections(raw, clean), [raw, clean]);
  const lines = useMemo(() => groupLines(cues), [cues]);
  // lyric cards are always made from the clean words
  const cardLines = useMemo(() => groupLines(cuesFor('pure', data, song.paths, dataErrors)), [data, song.paths, dataErrors]);
  const pickMode = lyricMode.set;
  const liked = useFavourites().has(song.slug);
  // favourites belong to an account; taking one away is always allowed
  const [likeCount, setLikeCount] = useState(0);
  useEffect(() => {
    let alive = true;
    void songLikeCount(song.slug).then((n) => { if (alive) setLikeCount(n); });
    return () => { alive = false; };
  }, [song.slug]);
  const toggleFavouriteGuarded = () => {
    if (!online) { toast('Likes are paused offline');return }
    if(!requireAccount())return;
    toggleFavourite(song.slug);
    setLikeCount((n) => Math.max(0, n + (liked ? -1 : 1)));
    bumpLikeCache(song.slug, liked ? -1 : 1);
  };
  const privateMode = incognito.use();
  // one quiet beat every half minute while it plays, so "here now" means now
  useEffect(() => {
    if (!engine.playing || minimized || privateMode) return;
    notePresence(song.slug);
    const id = setInterval(() => notePresence(song.slug), 30000);
    return () => clearInterval(id);
  }, [engine.playing, song.slug, minimized, privateMode]);

  // quietly note seconds actually listened (flushed as the song changes)
  const engineRef = useRef(engine);
  useEffect(() => { engineRef.current = engine; }, [engine]);
  const heardRef = useRef(0);
  useEffect(() => {
    if (privateMode) return;
    const id = setInterval(() => {
      if (!incognito.get() && engineRef.current?.playing) heardRef.current += 5;
      if (heardRef.current >= 30) { recordPlay(song.slug, heardRef.current); heardRef.current = 0; }
    }, 5000);
    return () => {
      clearInterval(id);
      if (heardRef.current >= 3) recordPlay(song.slug, heardRef.current);
      heardRef.current = 0;
    };
  }, [song.slug, privateMode]);
  const help = useRef<HTMLDialogElement>(null);
  const [ended, setEnded] = useState(false);
  const idle = useIdle(!full && engine.playing);
  // the home page's record turns, and names this song, only while there is music
  useEffect(() => {
    if (!engine.playing) return;
    if (!incognito.get()) lastHeard.set(song.slug);
    document.documentElement.dataset.playing = '';
    return () => { delete document.documentElement.dataset.playing; };
  }, [engine.playing, song.slug]);
  useEffect(() => {
    nowPlaying.current = { slug: song.slug, engine, peaks: data.peaks?.peaks ?? null, cues: data.pure?.length ? data.pure : data.lyrics, progress: load.progress };
    return () => { nowPlaying.current = null; };
  }, [engine, song.slug, data.peaks, data.pure, data.lyrics, load.progress]);
  const queue = useQueue();
  const byId=useMemo(()=>new Map(songs.map((s,i)=>[s.slug,{s,i}])),[songs]);
  const [panel, setPanel] = useState<'queue' | 'card' | null>(null);
  const living = livingArtwork.use();
  const layout=scene.use();
  const lights=chromatic.use();
  const textSize = lyricSize.use();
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
    const controller = new AbortController();
    const { signal } = controller;
    let found = false;
    void loadSongData(song, part => {
      if (signal.aborted) return;
      if ('peaks' in part) {
        if (!part.peaks?.peaks.length) return;
        found = true;
      }
      setData(d => ({ ...d, ...part }));
    }).then(async errors => {
      if (signal.aborted) return;
      setLoadingLyrics(false);
      if (!found) {
        const peaks = await localPeaks(song, signal).catch(() => null);
        if (peaks && !signal.aborted) {
          setData(d => ({ ...d, peaks }));
          errors = errors.filter(name => name !== song.paths.peaks?.split('/').pop());
        }
      }
      if (!signal.aborted) setDataErrors(errors);
    });
    return () => controller.abort();
  }, [song,online,kept]);

  useEffect(() => {
    const abort = new AbortController();
    // a partial song has no stems to fetch: the MP3 is the whole song, and the rest of the
    // page (words, waveform, loops, video) does not need them
    if(engine.ready){setLoad({progress:1});return;}
    if (skipStems||song.stem==='partial'||!song.stems.length) {
      setLoad({ progress: 1 });
      return () => abort.abort();
    }
    setLoad({ progress: 0 });
    let percent = -1;
    loadStems(engine.ctx, song, abort.signal, (progress) => {
      const value = Math.floor(progress * 100);
      if (value === percent || abort.signal.aborted) return;
      percent = value;
      setLoad({ progress });
    })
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
  }, [engine, song, attempt,online,skipStems,localStems]);

  useEffect(()=>{
    const pause=()=>engine.pause();
    const devices=navigator.mediaDevices;
    devices?.addEventListener('devicechange',pause);
    return ()=>{devices?.removeEventListener('devicechange',pause);stop?.()};
  },[engine]);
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
  useEffect(()=>setLineMark(null),[mode]);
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

  const all = useMemo(()=>songs.map(s=>s.slug),[songs]);
  const go = (slug: string | null, play: boolean) => {
    if (!slug) return;
    if (slug !== song.slug) { onSelect(slug,play); return; }
    if (getQueue().upNext[0]===slug) arrived(slug);
    engine.seek(0);
    if (play) engine.play();
  };
  const skip = () => go(nextSlug(getQueue(), song.slug, all, true), engine.playing);
  const selectPreview = (preview:PeekSelection,keyboard:boolean) => {
    const slug=preview.entry.slug;
    unlockAudio();
    if(slug!==song.slug){previewFocus.current=keyboard?{slug,mini:minimized}:null;onSelect(slug,true,preview);return}
    arrived(slug,preview);
    engine.seek(0);
    engine.play();
  };
  // like most players: "previous" first restarts the song, a second press goes to the one before
  const previous = () => { if (engine.position() > 3) engine.seek(0); else go(prevSlug(getQueue(), song.slug, all), engine.playing); };
  const toggleLiving = () => { livingArtwork.set(!living); setTab('lyrics'); };
  const resizeText = () => { const next = (textSize + 1) % TEXT_SIZES.length; lyricSize.set(next); };
  const more = () => openMenu(song.slug, [
    { label: living ? 'Turn off living artwork' : 'Living artwork', icon: 'live', run: toggleLiving },
    { label: full ? 'Leave full screen' : 'Full screen', icon: full ? 'shrink' : 'expand', run: () => { toggleFull(); setTab('lyrics'); } },
    { label: `Lyrics text size (${textSize + 1} of ${TEXT_SIZES.length})`, icon: 'mic', run: resizeText },
    ...(cardLines.length ? [{ label: 'Lyric card', icon: 'files' as IconName, run: () => setPanel('card') }] : []),
    ...(touch() ? [] : [{ label: 'Keyboard shortcuts', icon: 'mixer' as IconName, run: () => help.current?.showModal() }]),
  ], () => engine.position());

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (document.querySelector('dialog[open]')) return;
    if(!minimized&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='f'){e.preventDefault();setLyricsFind('');return}
    if (e.defaultPrevented||e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement;
    const button = t.closest('button');
    // Space is the transport shortcut after a mouse/trackpad click. A button
    // focused by keyboard or assistive technology keeps native Space/Enter.
    if (button && (e.key==='Enter' || (e.key===' ' && pointerButton.current !== button))) return;
    if (t.closest('input:not([type=range]), select, textarea, video, a, [contenteditable=true]')) return;
    const k = e.key.toLowerCase();
    if (k === ' '){if(!e.repeat)toggle()}
    else if(k==='m')changeVolume();
    else if(k==='arrowup'||k==='arrowdown')changeVolume(level()+(k==='arrowup'?5:-5));
    else if(minimized)return;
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
    else if (k === 'escape' && full) toggleFull();
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  }, []);

  useFrame(() => {
    const time = fmt(engine.position(), true);
    if (timeRef.current && timeRef.current.textContent !== time) timeRef.current.textContent = time;
  },engine.playing&&!minimized&&!quiet);

  const sectionLoop = (i: number) => {
    const a = data.checkpoints[i].timeMs / 1000;
    const b = data.checkpoints[i + 1] ? data.checkpoints[i + 1].timeMs / 1000 : duration;
    setMark({ a, b });
    engine.seek(a);
    engine.setLoop({ a, b });
  };

  const index = Math.max(0, songs.findIndex((s) => s.slug === song.slug));
  const art = songArt(song.slug, index);
  const [glow,reflection]=useLighting(art,lights||full);
  const artStyle = { '--glow':glow, '--reflection':reflection, '--art': art.flat, '--deep': art.deep, '--accent': art.accent } as CSSProperties;
  const pane = tab === 'practice' || tab === 'files' ? tab : 'mixer';
  // The track owns these shell-only presentation values, as before. Apply them
  // before the browser paints the portal and before arriveCover measures its
  // destination. No song-specific state or styles migrate into the sidebar.
  useLayoutEffect(() => {
    shell.dataset.tab = tab;
    shell.dataset.pane = pane;
    if (lights) shell.dataset.chromatic = 'true'; else delete shell.dataset.chromatic;
    if (full) shell.dataset.scene = layout; else delete shell.dataset.scene;
    shell.style.setProperty('--glow', glow);
    shell.style.setProperty('--reflection', reflection);
    shell.style.setProperty('--art', art.flat);
    shell.style.setProperty('--deep', art.deep);
    shell.style.setProperty('--accent', art.accent);
  }, [shell, tab, pane, lights, full, layout, glow, reflection, art.flat, art.deep, art.accent]);
  useLayoutEffect(() => arriveCover(song.slug, art.flat, art.thumb, minimized), [song.slug, art.flat, art.thumb, minimized]);
  const upNext = nextSlug(queue, song.slug, all, false);
  useMediaSession(engine, song, art.thumb, previous, skip);
  engine.onEnded = () => {
    writeSong(song.slug, { pos: 0 });
    if (getQueue().repeat === 'one') { engine.seek(0); engine.play(); return; }
    if(continuous && upNext && !dismissed) {
      const prepared=takeNext();
      if(prepared)handover.current={slug:upNext,engine:prepared};
      go(upNext,true);
      return;
    }
    setEnded(true);
  };
  const atEnd = !engine.playing && engine.position() >= duration - 0.25;
  const auto = autoNext.use();
  const [remaining, setRemaining] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const advance = auto && !!upNext && queue.repeat !== 'one' && !looping;
  const modeAtEnd=transition.use();
  const continuous=advance && modeAtEnd!=='standard';
  const takeNext=useTransition(engine,continuous && !dismissed && upNext!==song.slug && upNext ? byId.get(upNext)?.s : undefined,modeAtEnd);
  useEffect(() => {
    if (ended && !atEnd) setEnded(false);
    if (!advance || !engine.playing) {
      setRemaining(null);
      if (!atEnd && duration - engine.position() > 3 * engine.rate) setDismissed(false);
      return;
    }
    // Stay tied to playback, including rate changes, seeks, stalls and hidden windows.
    function tick() {
      const seconds = engine.secondsLeft;
      setRemaining(seconds <= 3 ? Math.max(1, Math.ceil(seconds)) : null);
      if (seconds > 3) setDismissed(false);
    }
    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [advance,engine,engine.playing,engine.rate,duration,ended,atEnd]);
  const finished = ended && atEnd;
  const showEnd = !dismissed && (finished || (advance && engine.playing && remaining !== null));
  const following = upNext ?? (finished ? nextSlug(queue, song.slug, all, true) : null);
  const followingAt = songs.findIndex((s) => s.slug === following);
  const preload = showEnd && advance && !continuous && online;
  useEffect(()=>{
    if(!preload||followingAt<0)return;
    const next=songs[followingAt];
    if(!next.paths.mp3||saved.get()[next.slug])return;
    const controller=new AbortController();
    void fetch(freshUrl(next.paths.mp3,versionFor(next)),{signal:controller.signal}).then(async r=>{
      const reader=r.body?.getReader(); if(reader)while(!(await reader.read()).done){}
    }).catch(()=>{});
    return ()=>controller.abort();
  },[preload,upNext,followingAt,songs]);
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
        <div className="mini" data-chromatic={lights || undefined} style={artStyle} data-idle={idle || undefined}>
          <div className="mini-row">
          <button className="mini-open" onClick={onExpand} aria-label={`Open ${song.title}`}>
            <span className="art-slot"><span className="cover">{!engine.ready && !stemsPending && !load.error && <Listener mini progress={load.progress} />}</span></span>
            <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
          </button>
          <button className="icon mini-skip" onClick={previous} aria-label="Previous song"><Icon name="prev" /></button>
          {playButton}
          <NextButton mini songs={songs} current={song.slug} skip={skip} select={selectPreview} focusRequest={previewFocus}/>
          <Volume/>
          <button className="icon mini-close" onClick={onClose} aria-label="Close player" title="Close player"><Icon name="close" size={18} /></button>
          </div>
          <SeekBar engine={engine} duration={duration} />
        </div>
      )}
      {showEnd && (
        <EndCard song={song} mini={minimized} carriesOn={!!upNext} remaining={finished ? null : remaining}
          secondsToEnd={() => engine.secondsLeft}
          next={followingAt < 0 ? null : { song: songs[followingAt], art: songArt(following!, followingAt).flat }}
          onReplay={() => { setEnded(false); unlockAudio(); engine.seek(0); engine.play(); }}
          onNext={() => { setEnded(false); go(following, true); }} onClose={() => setDismissed(true)} />
      )}
      {createPortal(<>
        <header className="np-top">
          <button className="icon back" onClick={onBack} aria-label="Back"><Icon name="down" /></button>
          <div className="who">
            <h1 className={song.title.length > 22 ? 'long' : ''} title={song.title}>{song.title}</h1>
            <small>{credit(song)}</small>
            {!full && <div className="song-context"><SongSocial slug={song.slug} navigate={navigate} /></div>}
          </div>
          {full && <ScenePicker/>}
          <div className="np-actions">
            {iconButton('Favourite', liked ? 'heartFull' : 'heart', toggleFavouriteGuarded, liked)}
            {likeCount > 0 && <span className="like-count" aria-label={`${likeCount} likes`}>{likeCount}</span>}
            {iconButton('Living artwork', 'live', toggleLiving, living)}
            {iconButton(full ? 'Leave full screen' : 'Full screen', full ? 'shrink' : 'expand', () => { toggleFull(); setTab('lyrics'); }, full, 'wide')}
            {iconButton('More', 'more', more)}
          </div>
        </header>

        <section className={`stage ${living ? 'is-living' : ''}`} aria-label="Lyrics" data-idle={idle || undefined}>
          {living && !minimized && <LivingArt engine={engine} art={art} peaks={data.peaks?.peaks ?? null} />}
          {full && <div className="scene-sleeve" aria-hidden="true"><span style={{backgroundImage:art.flat}}/></div>}
          <div className="scene-words" aria-busy={loadingLyrics} inert={full && layout==='Artwork'}>
          <div className="modes" role="group" aria-label="Lyrics mode">
            {(Object.keys(LYRIC_MODES) as LyricMode[]).map((m) => (
              <button key={m} className={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => pickMode(m)}>{LYRIC_MODES[m]}</button>
            ))}
            <button className="size-cycle" onClick={resizeText}
              aria-label={`Cycle lyric size, currently ${Math.round(TEXT_SIZES[textSize]*100)}%`}
              title={`Lyrics ${Math.round(TEXT_SIZES[textSize]*100)}% · Click for ${Math.round(TEXT_SIZES[(textSize+1)%TEXT_SIZES.length]*100)}%`}>A±</button>
          </div>
          <Lyrics minimized={minimized || (full && layout==='Artwork')} key={mode} engine={engine} cues={cues} practice={mode === 'practice'} size={textSize}>
            {engine.undoPosition!=null&&<span className="chip"><button onClick={()=>{const at=engine.undoPosition!;engine.undoPosition=null;engine.seek(at)}}>↶ Back to {fmt(engine.undoPosition)}</button></span>}
            {resume != null && (
              <span className="chip">
                <button onClick={() => { unlockAudio(); engine.seek(resume); engine.play(); setResume(null); }}>Resume from {fmt(resume)}</button>
                <button aria-label="Dismiss resume" onClick={() => setResume(null)}>✕</button>
              </span>
            )}
          </Lyrics>
          </div>
        </section>

        <aside className="aside">
          {hasVideo && <Video active={!minimized&&!full} engine={engine} local={videoFile} path={song.paths.video!} version={versionFor(song)} onToggle={toggle}
            stemsReady={engine.ready || !!load.error} stemProgress={load.progress} stemsPending={stemsPending} />}
          <div className="side-tabs">{tabs.filter(([id]) => id !== 'lyrics' && id !== 'video').map((t) => tabButton(t, pane === t[0]))}</div>
          <div className="pane pane-mixer">
            {stemsPending
              ? <p className="stems-pending">{mixStatus}</p>
              : <Mixer active={!minimized&&!full&&pane==='mixer'} engine={engine} stems={song.stems} />}
          </div>
          <div className="pane pane-practice">
            <section aria-label="A-B loop">
              <h2>A–B loop</h2><p className="small muted">Shift-drag the waveform to loop. Drag A or B to adjust. {!engine.ready&&'Sample-accurate looping needs stems.'}</p>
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
          <div className="pane pane-files"><Downloads song={song}  /></div>
        </aside>

        <footer className="bar" data-idle={idle || undefined}>
          <div className="bar-song">
            <span className="art-slot"><span className="cover" /></span>
            <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
          </div>
          <div className="bar-wave">
            <Waveform
              minimized={minimized || quiet} engine={engine} peaks={data.peaks?.peaks ?? null} duration={duration}
              checkpoints={data.checkpoints} mark={mark} onMarks={applyMarks}
            />
            <span className="time"><span ref={timeRef}>0:00.0</span><span>{fmt(duration)}</span></span>
          </div>
          <div className="controls">
            {iconButton('Shuffle', 'shuffle', ()=>toggleShuffle(song.slug), queue.shuffle)}
            <button className="icon" onClick={previous} aria-label="Previous song"><Icon name="prev" /></button>
            {playButton}
            <NextButton songs={songs} current={song.slug} skip={skip} select={selectPreview} focusRequest={previewFocus}/>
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
            <button className="icon" onClick={() => engine.seek(engine.position() - 5)} title="Back 5 seconds (←)" aria-label="Back 5 seconds"><Icon name="back" size={20} /></button>
            <button className="icon" onClick={() => engine.seek(engine.position() + 5)} title="Forward 5 seconds (→)" aria-label="Forward 5 seconds"><Icon name="forward" size={20} /></button>
            <button className={`icon ${looping && !repeatingLine ? 'on' : ''}`} aria-label="Loop" title="A–B loop" aria-pressed={looping}
              onClick={() => { if (mark.a != null && mark.b != null) toggleLoop(); else setTab('practice'); }}>
              <span className="ab">A–B</span>
            </button>
            {iconButton('Repeat this line', 'line', repeatLine, repeatingLine)}
            <Volume/>
            {iconButton('Queue', 'queue', () => setPanel('queue'))}
          </div>
          <StemProgress loading={!engine.ready && !stemsPending && !load.error} ready={engine.ready} progress={load.progress} deck={engine.output==='deck'} />
          <div className={`status ${!engine.failed && !load.error && !dataErrors.length ? 'sr' : ''}`} role="status">
            {engine.failed && !engine.ready&&<button className="btn" onClick={()=>{engine.setOriginal(freshUrl(song.paths.mp3!,versionFor(song)));engine.play()}}>Retry audio</button>}
            {stemsPending ? (
              <span>{mixStatus}</span>
            ) : load.error ? (
              <>Couldn’t load the stems ({load.error}). <button className="btn" onClick={() => setAttempt((n) => n + 1)}>Retry</button></>
            ) : !engine.ready ? (
              <span>Loading stems…</span>
            ) : (
              <span>{load.fromCache === song.stems.length ? 'Loaded from your device cache' : 'Stems ready'}</span>
            )}
            {dataErrors.length > 0 && <span> · Not available: {dataErrors.join(', ')}</span>}
          </div>
        </footer>

        <Shortcuts ref={help} />

        <nav className="tabs" aria-label="Views">{tabs.map((t) => tabButton(t, tab === t[0]))}</nav>
      </>, shell)}
      {lyricsFind!==null&&<Sheet title="Find in lyrics" onClose={()=>setLyricsFind(null)}>
        <input autoFocus type="search" placeholder="Find a line" value={lyricsFind} onChange={e=>setLyricsFind(e.target.value)}/>
        <div className="menu">{lines.map(line=>({at:line[0].startMs,text:line.map(w=>w.text).join(' ')})).filter(l=>l.text.toLowerCase().includes(lyricsFind.trim().toLowerCase())).map((l,i)=><button key={i} onClick={()=>{engine.jump(l.at/1000);setLyricsFind(null);setTab('lyrics')}}>{fmt(l.at/1000)} · {l.text}</button>)}</div>
      </Sheet>}
      {panel === 'queue' && <QueuePanel songs={songs} current={song} onPlay={(slug) => { setPanel(null); go(slug, true); }} onClose={() => setPanel(null)} />}
      {panel === 'card' && <LyricCard song={song} index={index} lines={cardLines} start={activeLine(cardLines, engine.position() * 1000 + 1)} onClose={() => setPanel(null)} />}
    </>
  );
}
