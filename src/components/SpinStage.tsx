/**
 * The turntable on the home page, played by hand: tap the record to play, spin it to scratch, drag the needle
 * to any part of the song, and tap a member of the band to take their sound out (hold for a solo).
 */
import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { audioContext, unlockAudio } from '../audio/context';
import type { Engine } from '../audio/engine';
import { fmt, titleCase } from '../lib/format';
import { nowPlaying } from '../lib/nowPlaying';
import type { Song } from '../lib/types';
import { Musician } from './Musicians';

/** Degrees the record turns per second of music. */
const TURN = 200;
/** A finger moves through the song more gently than the motor does. */
const SCRATCH = 60;
/** The needle's angle on the first and last groove. */
const OUTER = 14, INNER = 37;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const angleOf = (e: PointerEvent, x: number, y: number) => (Math.atan2(e.clientY - y, e.clientX - x) * 180) / Math.PI;

/** How loud one stem is at `at` seconds, 0 to 1, against its own loudest moments. */
const loudest = new WeakMap<AudioBuffer, number>();
function level(buffer: AudioBuffer, at: number): number {
  const data = buffer.getChannelData(0);
  const rms = (from: number) => {
    let sum = 0, n = 0;
    for (let i = Math.max(0, from); i < Math.min(data.length, from + 1024); i += 4) { sum += data[i] * data[i]; n++; }
    return n ? Math.sqrt(sum / n) : 0;
  };
  let top = loudest.get(buffer);
  if (top == null) {
    top = 0.01;
    for (let i = 0; i < 300; i++) top = Math.max(top, rms(Math.floor((i / 300) * data.length)));
    loudest.set(buffer, top);
  }
  return clamp(rms(Math.floor(at * buffer.sampleRate)) / top);
}

/** A short burst of the mix at `at`, run at the speed of the finger, backwards when it pulls back. */
function scratch(engine: Engine, at: number, speed: number) {
  const tracks = engine.tracks().filter((t) => t.gain > 0);
  if (!tracks.length || Math.abs(speed) < 0.08) return;
  const ctx = audioContext(), rate = tracks[0].buffer.sampleRate, length = Math.floor(rate * 0.09);
  const out = ctx.createBuffer(1, length, rate), d = out.getChannelData(0);
  const from = Math.floor(at * rate);
  for (const t of tracks) {
    const src = t.buffer.getChannelData(0);
    for (let i = 0; i < length; i++) d[i] += (src[from + (speed < 0 ? length - i : i)] ?? 0) * t.gain;
  }
  for (let i = 0; i < length; i++) d[i] *= Math.sin((Math.PI * i) / length); // no clicks
  const source = ctx.createBufferSource();
  source.buffer = out;
  source.playbackRate.value = clamp(Math.abs(speed), 0.35, 2.5);
  source.connect(ctx.destination);
  source.start();
}

interface Props { song: Song; art: CSSProperties; eyebrow: ReactNode; onLoad: (slug: string) => void; children: ReactNode }

export function SpinStage({ song, art, eyebrow, onLoad, children }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const disc = useRef<HTMLDivElement>(null);
  const arm = useRef<HTMLDivElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const players = useRef(new Map<string, HTMLButtonElement>());
  const [state, setState] = useState({ playing: false, ready: false, held: false, mute: '', solo: '', progress: 0, line: '' });
  /** A finger on the record or the needle. */
  const drag = useRef<{ kind: 'disc' | 'arm'; was: boolean; x: number; y: number; angle: number; at: number; when: number; sounded: number; moved: number } | null>(null);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; done: boolean } | null>(null);
  const duration = () => engineOf()?.duration || song.durationMs / 1000;
  const engineOf = () => (nowPlaying.current?.slug === song.slug ? nowPlaying.current.engine : null);

  // one loop draws everything that moves, only while the stage is on screen
  useEffect(() => {
    let frame = 0, last = '';
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const eased = new Map<string, number>();
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const now = nowPlaying.current?.slug === song.slug ? nowPlaying.current : null;
      const engine = now?.engine ?? null;
      const length = engine?.duration || song.durationMs / 1000;
      const at = drag.current && engine ? drag.current.at : engine?.position() ?? 0;
      const playing = !!engine?.playing;
      disc.current!.style.rotate = `${(at * TURN) % 360}deg`;
      const through = clamp(at / length);
      arm.current!.style.rotate = `${playing || at > 0 || drag.current ? OUTER + through * (INNER - OUTER) : 0}deg`;
      arm.current!.setAttribute('aria-valuenow', String(Math.round(at)));
      ring.current!.style.strokeDashoffset = String(100 - through * 100);
      const time = `${fmt(at)} / ${fmt(length)}`;
      if (clock.current!.textContent !== time) clock.current!.textContent = time;
      const tracks = engine?.tracks() ?? [];
      for (const [name, el] of players.current) {
        const track = tracks.find((t) => t.name === name);
        const heard = !!engine && !engine.mute.has(name) && (!engine.solo.size || engine.solo.has(name));
        // until the separate stems arrive there is only the whole song: everyone keeps a gentle time
        const target = !playing || !heard || still ? 0 : track ? level(track.buffer, at) : 0.25 + 0.2 * Math.abs(Math.sin(at * 6));
        const value = Math.max(target, (eased.get(name) ?? 0) * 0.82);
        eased.set(name, value);
        el.style.setProperty('--l', value.toFixed(3));
      }
      const cue = playing || at > 0 ? now?.cues.find((c) => at * 1000 >= c.startMs && at * 1000 < c.endMs) : undefined;
      const next = {
        playing, ready: !!engine?.ready, held: !!engine, progress: Math.round((now?.progress ?? 0) * 100),
        mute: engine ? [...engine.mute].join() : '', solo: engine ? [...engine.solo].join() : '', line: cue?.text ?? '',
      };
      const key = JSON.stringify(next);
      if (key !== last) { last = key; setState(next); }
    };
    const seen = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(frame);
      if (e.isIntersecting) frame = requestAnimationFrame(draw);
    });
    seen.observe(stage.current!);
    return () => { seen.disconnect(); cancelAnimationFrame(frame); };
  }, [song]);

  const toggle = () => {
    unlockAudio();
    const engine = engineOf();
    if (!engine) onLoad(song.slug);
    else if (engine.playing) engine.pause();
    else engine.play();
  };

  const down = (kind: 'disc' | 'arm') => (e: PointerEvent<HTMLElement>) => {
    const engine = engineOf();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const box = (kind === 'disc' ? disc.current! : arm.current!).getBoundingClientRect();
    // the record turns round its middle; the arm round its pivot, near the top of its box
    const x = kind === 'disc' ? box.left + box.width / 2 : stage.current!.querySelector('.pivot')!.getBoundingClientRect().left + 9;
    const y = kind === 'disc' ? box.top + box.height / 2 : stage.current!.querySelector('.pivot')!.getBoundingClientRect().top + 9;
    drag.current = { kind, was: !!engine?.playing, x, y, angle: angleOf(e, x, y), at: engine?.position() ?? 0, when: e.timeStamp, sounded: 0, moved: 0 };
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current, engine = engineOf();
    if (!d) return;
    const angle = angleOf(e, d.x, d.y);
    let turned = angle - d.angle;
    turned -= Math.round(turned / 360) * 360;
    d.angle = angle;
    d.moved += Math.abs(turned);
    if (!engine || d.moved < 4) return;
    if (engine.playing) engine.pause();
    const before = d.at;
    // the needle hangs down from its pivot (90°); the further it swings inwards, the later in the song
    d.at = d.kind === 'arm'
      ? Math.min(clamp((angle - 90 - OUTER) / (INNER - OUTER)) * duration(), duration() - 1)
      : clamp(d.at + turned / SCRATCH, 0, duration() - 1);
    const dt = Math.max(0.008, (e.timeStamp - d.when) / 1000);
    d.when = e.timeStamp;
    if (d.kind === 'disc' && e.timeStamp - d.sounded > 45) { d.sounded = e.timeStamp; scratch(engine, d.at, (d.at - before) / dt); }
  };
  const up = () => {
    const d = drag.current, engine = engineOf();
    if (!d) return;
    drag.current = null;
    if (d.moved < 4) { if (d.kind === 'disc') toggle(); else if (!engine) onLoad(song.slug); return; }
    if (!engine) { onLoad(song.slug); return; }
    engine.seek(d.at);
    if (d.was || d.kind === 'arm') { unlockAudio(); engine.play(); }
  };
  const keys = (e: KeyboardEvent) => {
    const engine = engineOf();
    const by = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 5 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -5 : 0;
    if (!by || !engine) return;
    e.preventDefault();
    engine.seek(clamp(engine.position() + by, 0, duration()));
  };

  const flip = (name: string, kind: 'mute' | 'solo') => {
    const engine = engineOf();
    if (!engine) { onLoad(song.slug); return; }
    const mute = new Set(engine.mute), solo = new Set(engine.solo);
    const set = kind === 'mute' ? mute : solo;
    if (!set.delete(name)) set.add(name);
    if (kind === 'mute' && solo.size) { solo.clear(); } // a tap during a solo goes back to choosing by muting
    engine.setMix(engine.volume, mute, solo);
  };
  const press = (name: string) => {
    hold.current = { done: false, timer: setTimeout(() => { hold.current!.done = true; flip(name, 'solo'); navigator.vibrate?.(20); }, 450) };
  };
  const release = () => { if (hold.current) clearTimeout(hold.current.timer); };

  const muted = new Set(state.mute.split(',')), soloed = state.solo ? new Set(state.solo.split(',')) : null;
  const member = (name: string) => {
    const off = state.held && (soloed ? !soloed.has(name) : muted.has(name));
    return (
      <button key={name} className={`bandmate stem-${name}`} data-off={off || undefined} data-solo={soloed?.has(name) || undefined}
        ref={(el) => { if (el) players.current.set(name, el); else players.current.delete(name); }}
        aria-pressed={!off} aria-label={`${titleCase(name)} player. Tap to ${off ? 'bring back' : 'silence'}, hold for solo`}
        onPointerDown={() => press(name)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => { if (hold.current?.done) hold.current = null; else flip(name, 'mute'); }}>
        <Musician stem={name} />
        <span>{titleCase(name)}</span>
      </button>
    );
  };
  // singer and drummer at the front of each side
  const order = ['vocals', 'drums', 'guitar', 'piano', 'bass', 'other'];
  const band = [...song.stems].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const line = state.line.length > 64 ? `${state.line.slice(0, 62)}…` : state.line;
  const loading = state.held && !state.ready && state.progress < 100;

  return (
    <section className="spotlight reveal" aria-label="On the turntable" style={art} data-playing={state.playing || undefined}>
      <header className="about">
        <p className="eyebrow">{eyebrow}</p>
        <h2>{song.title}</h2>
        <p className="by">{song.artist}</p>
      </header>
      <svg className="sung" viewBox="0 0 360 52" aria-hidden="true">
        <path id="lyric-arc" d="M4 48Q180 2 356 48" fill="none" />
        <text key={line} style={{ fontSize: line.length > 46 ? 10.5 : 13 }}><textPath href="#lyric-arc" startOffset="50%">{line}</textPath></text>
      </svg>
      <div className="bandstand" ref={stage} data-band={band.length}>
        <div className="wing">{band.filter((_, i) => i % 2 === 0).map(member)}</div>
        <div className="platter-wrap">
          <svg className="around" viewBox="0 0 200 200" aria-hidden="true">
            <circle className="groove" cx="100" cy="100" r="86" />
            <circle className="played" ref={ring} cx="100" cy="100" r="86" pathLength="100" transform="rotate(-90 100 100)" />
          </svg>
          <div className="vinyl" ref={disc} role="button" tabIndex={0} aria-label={state.playing ? 'Pause the record' : 'Play the record'}
            onPointerDown={down('disc')} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } else keys(e); }}>
            <span className="label" />
          </div>
          <span className="pivot" />
          <div className="tonearm" ref={arm} role="slider" tabIndex={0} aria-label="Needle" aria-valuemin={0} aria-valuemax={Math.round(song.durationMs / 1000)} aria-valuenow={0}
            onPointerDown={down('arm')} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys}>
            <i />
          </div>
        </div>
        <div className="wing">{band.filter((_, i) => i % 2 === 1).map(member)}</div>
      </div>
      <p className="deck-note"><span ref={clock} /><span role="status">{loading ? `The band is tuning up… ${state.progress}%` : state.playing ? 'Spin the record · tap a player to silence them' : 'Tap the record to play'}</span></p>
      {children}
    </section>
  );
}
