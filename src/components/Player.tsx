import { useEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject } from 'react';
import { audioContext, unlockAudio } from '../audio/context';
import { Engine } from '../audio/engine';
import { loadStems } from '../audio/load';
import { loadSongData, type SongData } from '../lib/catalog';
import { songArt } from '../lib/art';
import { fmt } from '../lib/format';
import { activeLine, groupLines, lineLoop } from '../lib/lyrics';
import { readPref, readSong, toggleFavourite, useFavourites, writePref, writeSong } from '../lib/prefs';
import { songPath } from '../lib/router';
import type { Song } from '../lib/types';
import { Downloads } from './Downloads';
import { Icon } from './Icon';
import { useEngine, useFrame } from './hooks';
import { Lyrics } from './Lyrics';
import { Mixer } from './Mixer';
import { Shortcuts } from './Shortcuts';
import { Video } from './Video';
import { Waveform } from './Waveform';

const RATES = [0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5];
const AT_END = { stop: 'Stop', next: 'Play next song', repeat: 'Repeat this song' } as const;
type AtEnd = keyof typeof AT_END;

export interface PlayerProps {
  song: Song;
  songs: Song[];
  updatedAt: string;
  minimized: boolean;
  /** true when the listener picked this song by tapping it, so it should start by itself */
  autoplay: MutableRefObject<boolean>;
  onSelect: (slug: string, play: boolean) => void;
  onBack: () => void;
  onExpand: () => void;
}

export function Player(props: PlayerProps) {
  const { song, autoplay } = props;
  const [engine, setEngine] = useState<Engine | null>(null);
  useEffect(() => {
    const e = new Engine(audioContext());
    e.duration = song.durationMs / 1000;
    // this song the way it was left: mix and speed
    const saved = readSong(song.slug);
    e.volume = saved.volume ?? {};
    e.mute = new Set(saved.mute);
    e.solo = new Set(saved.solo);
    if (RATES.includes(saved.rate ?? 0)) e.rate = saved.rate!;
    // a shared link can point at a moment: /song/name?t=83
    const at = Number(new URLSearchParams(location.search).get('t'));
    if (at > 0 && location.pathname === songPath(song.slug)) e.seek(at);
    if (autoplay.current) e.play(); // begins as soon as the stems are decoded
    setEngine(e);
    return () => e.dispose();
  }, [song, autoplay]);
  return engine ? <PlayerView engine={engine} {...props} /> : null;
}

type Tab = 'lyrics' | 'video' | 'mixer' | 'practice' | 'files';
let lastTab: Tab = 'lyrics'; // the open tab stays put when the song changes

function PlayerView({ engine, song, songs, updatedAt, minimized, onSelect, onBack, onExpand }: PlayerProps & { engine: Engine }) {
  const [tab, setTab] = useState<Tab>(() => (lastTab === 'video' && !(song.hasVideo && song.paths.video) ? 'lyrics' : lastTab));
  useEffect(() => { lastTab = tab; }, [tab]);
  const [find, setFind] = useState('');
  useEngine(engine);
  const [data, setData] = useState<SongData>({ peaks: null, lyrics: [], checkpoints: [] });
  const [dataErrors, setDataErrors] = useState<string[]>([]);
  const [load, setLoad] = useState<{ progress: number; error?: string; fromCache?: number }>({ progress: 0 });
  const [attempt, setAttempt] = useState(0);
  const [mark, setMark] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const timeRef = useRef<HTMLSpanElement>(null);
  const duration = engine.duration || song.durationMs / 1000;
  const looping = !!engine.loop;
  const lines = useMemo(() => groupLines(data.lyrics), [data.lyrics]);
  const liked = useFavourites().has(song.slug);
  const help = useRef<HTMLDialogElement>(null);
  const [atEnd, setAtEnd] = useState<AtEnd>(() => readPref<AtEnd>('end', 'stop'));
  const [toast, setToast] = useState('');
  const [lineMark, setLineMark] = useState<{ a: number; b: number } | null>(null);
  const [resume, setResume] = useState<number | null>(() => {
    const pos = readSong(song.slug).pos ?? 0;
    return pos > 10 && pos < song.durationMs / 1000 - 10 && !(engine.position() > 0) ? pos : null;
  });

  // the time in a shared link is used once
  useEffect(() => { if (/[?&]t=/.test(location.search)) history.replaceState(history.state, '', location.pathname); }, []);

  // remember mix, speed and place
  useEffect(() => {
    const keepMix = () => writeSong(song.slug, { volume: engine.volume, mute: [...engine.mute], solo: [...engine.solo], rate: engine.rate });
    const keepPlace = () => {
      const pos = engine.position();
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
    if (!toast) return;
    const id = setTimeout(() => setToast(''), 2500);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    let alive = true;
    void loadSongData(song, (part) => { if (alive) setData((d) => ({ ...d, ...part })); })
      .then((f) => { if (alive) setDataErrors(f); });
    return () => { alive = false; };
  }, [song]);

  useEffect(() => {
    const abort = new AbortController();
    setLoad({ progress: 0 });
    loadStems(engine.ctx, song, updatedAt, abort.signal, (progress) => setLoad({ progress }))
      .then(({ buffers, fromCache }) => {
        if (abort.signal.aborted) return;
        engine.setBuffers(buffers);
        setLoad({ progress: 1, fromCache });
      })
      .catch((e) => {
        if (abort.signal.aborted) return;
        engine.pause();
        setLoad({ progress: 0, error: e instanceof Error ? e.message : String(e) });
      });
    return () => abort.abort();
  }, [engine, song, updatedAt, attempt]);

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

  const share = async () => {
    const at = Math.floor(engine.position());
    const url = `${location.origin}${songPath(song.slug)}${at > 3 ? `?t=${at}` : ''}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: `${song.title} — ${song.artist}`, url });
      else { await navigator.clipboard.writeText(url); setToast(at > 3 ? `Link copied, starts at ${fmt(at)}` : 'Link copied'); }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setToast(url);
    }
  };

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement;
    if (minimized || help.current?.open) return;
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
    else if (k === 'f') toggleFavourite(song.slug);
    else if (k === '?') help.current?.showModal();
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
  const skip = (by: number) => onSelect(songs[(index + by + songs.length) % songs.length].slug, engine.playing);
  // like most players: "previous" first restarts the song, a second press goes to the one before
  const previous = () => { if (engine.position() > 3) engine.seek(0); else skip(-1); };
  engine.onEnded = () => {
    writeSong(song.slug, { pos: 0 });
    if (atEnd === 'repeat') { engine.seek(0); engine.play(); }
    else if (atEnd === 'next') onSelect(songs[(index + 1) % songs.length].slug, true);
  };
  const needle = find.trim().toLowerCase();
  const pane = tab === 'practice' || tab === 'files' ? tab : 'mixer';
  const tabs: [Tab, string, Parameters<typeof Icon>[0]['name']][] = [
    ['lyrics', 'Lyrics', 'mic'],
    ...(hasVideo ? [['video', 'Video', 'video'] as [Tab, string, 'video']] : []),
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
    <button className="play" onClick={toggle} aria-label={engine.playing ? 'Pause' : 'Play'}>
      <Icon name={engine.playing ? 'pause' : 'play'} />
    </button>
  );

  return (
    <>
      {minimized && (
        <div className="mini" style={artStyle}>
          <button className="mini-open" onClick={onExpand} aria-label={`Open ${song.title}`}>
            <span className="cover" />
            <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
          </button>
          {playButton}
          <button className="icon" onClick={() => skip(1)} aria-label="Next song"><Icon name="next" /></button>
        </div>
      )}
      <div className="shell" data-tab={tab} data-pane={pane} hidden={minimized} style={artStyle}>
        <nav className="side" aria-label="Songs">
          <input type="search" placeholder="Find a song" aria-label="Find a song" value={find} onChange={(e) => setFind(e.target.value)} />
          <ul>
            {songs.map((s, i) => (
              <li key={s.slug} hidden={!!needle && !`${s.title} ${s.artist}`.toLowerCase().includes(needle)}>
                <button className={s.slug === song.slug ? 'on' : ''} onClick={() => { if (s.slug !== song.slug) onSelect(s.slug, true); }}>
                  <span className="cover" style={{ '--art': songArt(s.slug, i).image } as CSSProperties} />
                  <span className="who"><strong>{s.title}</strong><small>{s.artist}</small></span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <header className="np-top">
          <button className="icon" onClick={onBack} aria-label="Back"><Icon name="down" /></button>
          <div className="who"><h1 className={song.title.length > 22 ? 'long' : ''} title={song.title}>{song.title}</h1><small>{song.artist}</small></div>
          <div className="np-actions">
            <button className={`icon ${liked ? 'on' : ''}`} aria-pressed={liked} aria-label="Favourite" title="Favourite (F)" onClick={() => toggleFavourite(song.slug)}>
              <Icon name={liked ? 'heartFull' : 'heart'} />
            </button>
            <button className="icon" aria-label="Share" title="Copy a link to this moment" onClick={() => void share()}><Icon name="share" /></button>
          </div>
        </header>

        <section className="stage" aria-label="Lyrics">
          <Lyrics engine={engine} cues={data.lyrics} repeating={repeatingLine} onRepeatLine={repeatLine}>
            {resume != null && (
              <span className="chip">
                <button onClick={() => { unlockAudio(); engine.seek(resume); engine.play(); setResume(null); }}>Resume from {fmt(resume)}</button>
                <button aria-label="Dismiss resume" onClick={() => setResume(null)}>✕</button>
              </span>
            )}
          </Lyrics>
        </section>

        <aside className="aside">
          {hasVideo && <Video engine={engine} path={song.paths.video!} onToggle={toggle} />}
          <div className="side-tabs">{tabs.filter(([id]) => id !== 'lyrics' && id !== 'video').map((t) => tabButton(t, pane === t[0]))}</div>
          <div className="pane pane-mixer"><Mixer engine={engine} stems={song.stems} /></div>
          <div className="pane pane-practice">
            <section aria-label="A-B loop">
              <h2>A–B loop</h2>
              <div className="row loopbar" role="group" aria-label="A-B loop">
                <button className="btn" onClick={setA}>Set A {mark.a != null && <b>{fmt(mark.a, true)}</b>}</button>
                <button className="btn" onClick={setB}>Set B {mark.b != null && <b>{fmt(mark.b, true)}</b>}</button>
                <button className={`btn ${looping ? 'on' : ''}`} aria-pressed={looping} disabled={mark.a == null || mark.b == null} onClick={toggleLoop}>Loop A–B</button>
                <button className="btn" disabled={mark.a == null && mark.b == null} onClick={() => applyMarks(null, null)}>Clear</button>
              </div>
              <p className="muted hint">Drag the A and B handles on the waveform, or shift-drag to select a range.</p>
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
            <section aria-label="Playback">
              <h2>When the song ends</h2>
              <div className="row">
                <label>
                  <span className="sr">When the song ends</span>
                  <select value={atEnd} onChange={(e) => { setAtEnd(e.target.value as AtEnd); writePref('end', e.target.value); }}>
                    {Object.entries(AT_END).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <button className="btn keys-only" onClick={() => help.current?.showModal()}>Keyboard shortcuts</button>
              </div>
            </section>
          </div>
          <div className="pane pane-files"><Downloads song={song} /></div>
        </aside>

        <footer className="bar">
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
            <label className="speed" title="Speed changes pitch too">
              <span className="sr">Speed (changes pitch too)</span>
              <select value={engine.rate} onChange={(e) => engine.setRate(Number(e.target.value))}>
                {RATES.map((r) => <option key={r} value={r}>{r}×</option>)}
              </select>
            </label>
            <button className="icon" onClick={previous} aria-label="Previous song"><Icon name="prev" /></button>
            <button className="icon" onClick={() => engine.seek(engine.position() - 5)} aria-label="Back 5 seconds"><Icon name="back" /></button>
            {playButton}
            <button className="icon" onClick={() => engine.seek(engine.position() + 5)} aria-label="Forward 5 seconds"><Icon name="forward" /></button>
            <button className="icon" onClick={() => skip(1)} aria-label="Next song"><Icon name="next" /></button>
            <button className={`icon ${looping ? 'on' : ''}`} aria-label="Loop" aria-pressed={looping}
              onClick={() => { if (mark.a != null && mark.b != null) toggleLoop(); else setTab('practice'); }}>
              <Icon name="loop" />
            </button>
          </div>
          <div className="status" role="status">
            {load.error ? (
              <>Couldn’t load the audio ({load.error}). <button className="btn" onClick={() => setAttempt((n) => n + 1)}>Retry</button></>
            ) : !engine.ready ? (
              <><progress value={load.progress} max={1} /> Loading stems… {Math.round(load.progress * 100)}%</>
            ) : (
              <span>{load.fromCache === song.stems.length ? 'Loaded from your device cache' : 'Stems ready'}</span>
            )}
            {dataErrors.length > 0 && <span> · Not available: {dataErrors.join(', ')}</span>}
          </div>
        </footer>

        {toast && <p className="toast" role="status">{toast}</p>}
        <Shortcuts ref={help} />

        <nav className="tabs" aria-label="Views">{tabs.map((t) => tabButton(t, tab === t[0]))}</nav>
      </div>
    </>
  );
}
