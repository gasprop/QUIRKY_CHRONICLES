import { useEffect, useRef, useState } from 'react';
import { audioContext, unlockAudio } from '../audio/context';
import { Engine } from '../audio/engine';
import { loadStems } from '../audio/load';
import { loadSongData, type SongData } from '../lib/catalog';
import { fmt } from '../lib/format';
import type { Song } from '../lib/types';
import { Downloads } from './Downloads';
import { useEngine, useFrame } from './hooks';
import { Lyrics } from './Lyrics';
import { Mixer } from './Mixer';
import { Video } from './Video';
import { Waveform } from './Waveform';

const RATES = [0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5];

export function Player({ song, updatedAt }: { song: Song; updatedAt: string }) {
  const [engine, setEngine] = useState<Engine | null>(null);
  useEffect(() => {
    const e = new Engine(audioContext());
    e.duration = song.durationMs / 1000;
    setEngine(e);
    return () => e.dispose();
  }, [song]);
  return engine ? <PlayerView key={song.slug} engine={engine} song={song} updatedAt={updatedAt} /> : null;
}

function PlayerView({ engine, song, updatedAt }: { engine: Engine; song: Song; updatedAt: string }) {
  useEngine(engine);
  const [data, setData] = useState<SongData>({ peaks: null, lyrics: [], checkpoints: [] });
  const [dataErrors, setDataErrors] = useState<string[]>([]);
  const [load, setLoad] = useState<{ progress: number; error?: string; fromCache?: number }>({ progress: 0 });
  const [attempt, setAttempt] = useState(0);
  const [mark, setMark] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const timeRef = useRef<HTMLSpanElement>(null);
  const duration = engine.duration || song.durationMs / 1000;
  const looping = !!engine.loop;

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

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement;
    if (t.closest('input, select, textarea, video, a')) return;
    const k = e.key.toLowerCase();
    if (k === ' ' && !t.closest('button')) toggle();
    else if (k === 'arrowleft') engine.seek(engine.position() - 5);
    else if (k === 'arrowright') engine.seek(engine.position() + 5);
    else if (k === 'a') setA();
    else if (k === 'b') setB();
    else if (k === 'l') toggleLoop();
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
  });

  const sectionLoop = (i: number) => {
    const a = data.checkpoints[i].timeMs / 1000;
    const b = data.checkpoints[i + 1] ? data.checkpoints[i + 1].timeMs / 1000 : duration;
    setMark({ a, b });
    engine.seek(a);
    engine.setLoop({ a, b });
  };

  const hasVideo = song.hasVideo && !!song.paths.video;

  return (
    <main className="player">
      <div className="title">
        <h1>{song.title}</h1>
        <p className="muted">{song.artist}</p>
      </div>

      <section className="panel transport" aria-label="Transport">
        <Waveform
          engine={engine} peaks={data.peaks?.peaks ?? null} duration={duration}
          checkpoints={data.checkpoints} mark={mark} onMarks={applyMarks}
        />
        <div className="row">
          <button className="play" onClick={toggle} aria-label={engine.playing ? 'Pause' : 'Play'}>
            {engine.playing ? '❚❚' : '▶'}
          </button>
          <span className="time"><span ref={timeRef}>0:00.0</span> <span className="muted">/ {fmt(duration)}</span></span>
          <button className="btn" onClick={() => engine.seek(engine.position() - 5)} aria-label="Back 5 seconds">−5s</button>
          <button className="btn" onClick={() => engine.seek(engine.position() + 5)} aria-label="Forward 5 seconds">+5s</button>
          <label className="speed">
            Speed
            <select value={engine.rate} onChange={(e) => engine.setRate(Number(e.target.value))}>
              {RATES.map((r) => <option key={r} value={r}>{r}×</option>)}
            </select>
          </label>
          <span className="muted hint">Speed changes pitch too</span>
        </div>
        <div className="row loopbar" role="group" aria-label="A-B loop">
          <button className="btn" onClick={setA}>Set A {mark.a != null && <b>{fmt(mark.a, true)}</b>}</button>
          <button className="btn" onClick={setB}>Set B {mark.b != null && <b>{fmt(mark.b, true)}</b>}</button>
          <button className={`btn ${looping ? 'on' : ''}`} aria-pressed={looping} disabled={mark.a == null || mark.b == null} onClick={toggleLoop}>Loop A–B</button>
          <button className="btn" disabled={mark.a == null && mark.b == null} onClick={() => applyMarks(null, null)}>Clear</button>
          <span className="muted hint">Shift-drag the waveform to select a range</span>
        </div>
        {data.checkpoints.length > 0 && (
          <div className="checkpoints" aria-label="Sections">
            {data.checkpoints.map((c, i) => (
              <span className="checkpoint" key={`${c.label}-${c.timeMs}`}>
                <button onClick={() => engine.seek(c.timeMs / 1000)}>{c.label} <small>{fmt(c.timeMs / 1000)}</small></button>
                <button title={`Loop ${c.label}`} aria-label={`Loop ${c.label}`} onClick={() => sectionLoop(i)}>⟲</button>
              </span>
            ))}
          </div>
        )}
        <div className="status" role="status">
          {load.error ? (
            <>Couldn’t load the audio ({load.error}). <button className="btn" onClick={() => setAttempt((n) => n + 1)}>Retry</button></>
          ) : !engine.ready ? (
            <>
              <progress value={load.progress} max={1} /> Loading stems… {Math.round(load.progress * 100)}%
              {engine.playing && ' — will play when ready'}
            </>
          ) : (
            <span className="muted">{load.fromCache === song.stems.length ? 'Loaded from your device cache' : 'Stems ready'}</span>
          )}
          {dataErrors.length > 0 && <span className="muted"> · Not available: {dataErrors.join(', ')}</span>}
        </div>
      </section>

      <div className={`columns ${hasVideo ? '' : 'no-video'}`}>
        <div className="col">
          <Mixer engine={engine} stems={song.stems} />
          <Downloads song={song} />
        </div>
        <div className="col">
          {hasVideo && <Video engine={engine} path={song.paths.video!} onToggle={toggle} />}
          <Lyrics engine={engine} cues={data.lyrics} />
        </div>
      </div>
    </main>
  );
}
