/**
 * The turntable on the home page: a floating record with the band behind it, all drawn in code. The layers move
 * apart with the pointer (or the tilt of the phone), so it has depth. Tap the record to play, spin it to scratch,
 * slide along the waveform to move through the song, and tap a player to take their sound out (hold for a solo).
 */
import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { audioContext, unlockAudio } from '../audio/context';
import type { Engine } from '../audio/engine';
import { activeCue, groupLines } from '../lib/lyrics';
import { fmt, titleCase } from '../lib/format';
import { nowPlaying } from '../lib/nowPlaying';
import type { Song } from '../lib/types';
import { listen, Player } from './band/behave';
import { bodySvg, handsSvg, RIM } from './band/characters';

/** Degrees the record turns per second of music. */
const TURN = 200;
/** A finger moves through the song more gently than the motor does. */
const SCRATCH = 60;
const BARS = 72;
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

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

// left to right: singer and drummer end up in the middle
const ORDER = ['piano', 'bass', 'vocals', 'drums', 'guitar', 'other'];

export function SpinStage({ song, art, eyebrow, onLoad, children }: Props) {
  const room = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const disc = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const players = useRef(new Map<string, HTMLButtonElement>());
  const [state, setState] = useState({ playing: false, ready: false, held: false, mute: '', solo: '', progress: 0, line: '', peaks: false });
  /** A finger on the record or on the strip. */
  const drag = useRef<{ kind: 'disc' | 'rail'; was: boolean; angle: number; at: number; when: number; sounded: number; moved: number } | null>(null);
  /** Where the camera wants to be, from the pointer or the tilt of the phone: -1…1. */
  const view = useRef({ x: 0, y: 0, used: 0 });
  const turning = useRef<{ x: number; from: number } | null>(null);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; done: boolean } | null>(null);
  const poked = useRef(new Map<string, number>());
  const engineOf = () => (nowPlaying.current?.slug === song.slug ? nowPlaying.current.engine : null);
  const duration = () => engineOf()?.duration || song.durationMs / 1000;
  const band = useMemo(() => [...song.stems].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)), [song.stems]);
  const drawings = useMemo(() => new Map(band.map((n) => [n, { body: { __html: bodySvg(n) }, hands: { __html: handsSvg(n) } }])), [band]);

  // one loop draws everything that moves, only while the room is on screen
  useEffect(() => {
    let frame = 0, last = '', size = '', made = '', cues: unknown = null, lines: ReturnType<typeof groupLines> = [];
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const acting = new Map<string, Player>();
    const eye = { x: 0, y: 0 };
    let W = 0;
    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      const box = room.current!;
      if (`${box.clientWidth}` !== size) { size = `${box.clientWidth}`; W = box.clientWidth; made = ''; }
      const now = nowPlaying.current?.slug === song.slug ? nowPlaying.current : null;
      const engine = now?.engine ?? null;
      const length = engine?.duration || song.durationMs / 1000;
      const at = drag.current && engine ? drag.current.at : engine?.position() ?? 0;
      const playing = !!engine?.playing;

      // the viewpoint follows the pointer, and sways a little by itself so the depth can be seen
      const sway = still ? 0 : Math.sin(time / 2400) * (time - view.current.used > 3000 ? 0.3 : 0.05);
      eye.x += (view.current.x + sway - eye.x) * 0.07;
      eye.y += ((still ? 0 : view.current.y) - eye.y) * 0.07;
      const key = `${size} ${eye.x.toFixed(3)} ${eye.y.toFixed(3)}`;
      if (key !== made) {
        made = key;
        const n = band.length;
        const wide = W * 0.94, squash = 0.44 + eye.y * 0.035, ry = (wide * squash) / 2;
        const width = W * (n <= 2 ? 0.34 : n <= 4 ? 0.265 : 0.2), height = width * 1.32;
        const middle = ry + height * RIM + 22;
        box.style.height = `${Math.round(middle + ry + 46)}px`;
        Object.assign(spot.current!.style, {
          width: `${wide}px`, height: `${wide}px`,
          transform: `translate(${(W - wide) / 2 - eye.x * 5}px, ${middle - wide / 2}px) scaleY(${squash.toFixed(4)})`,
        });
        band.forEach((name, i) => {
          const el = players.current.get(name);
          if (!el) return;
          // spread along the far edge of the record
          const u = n <= 2 ? (i ? 0.36 : -0.36) : ((i / (n - 1)) * 2 - 1) * (n <= 4 ? 0.67 : 0.82);
          const rim = middle - ry * Math.sqrt(1 - u * u) + 5;
          Object.assign(el.style, {
            width: `${width}px`,
            left: `${W / 2 + (u * wide) / 2 - width / 2 + eye.x * (16 - Math.abs(u) * 8)}px`,
            top: `${rim - height * RIM}px`,
          });
        });
      }
      disc.current!.style.rotate = `${(at * TURN) % 360}deg`;
      rail.current!.style.setProperty('--at', clamp(at / length).toFixed(4));
      rail.current!.setAttribute('aria-valuenow', String(Math.round(at)));
      const label = `${fmt(at)} / ${fmt(length)}`;
      if (clock.current!.textContent !== label) clock.current!.textContent = label;

      const tracks = engine?.tracks() ?? [];
      for (const name of band) {
        const el = players.current.get(name);
        if (!el) continue;
        let player = acting.get(name);
        if (!player) acting.set(name, (player = new Player(name, el)));
        const off = !!engine && (engine.solo.size ? !engine.solo.has(name) : engine.mute.has(name));
        const track = tracks.find((t) => t.name === name);
        // until the separate stems arrive there is only the whole song: everyone keeps a gentle time
        const heard = !playing ? { level: 0, bright: 0 } : track ? listen(track.buffer, at) : { level: 0.22 + 0.28 * Math.max(0, Math.sin(at * 7)), bright: 0.08 };
        const seat = el.getBoundingClientRect();
        const look = view.current.used && time - view.current.used < 2500
          ? { x: clamp((view.current.x - ((seat.left + seat.width / 2 - box.getBoundingClientRect().left) / W * 2 - 1)) * 1.2, -1, 1), y: clamp(view.current.y * 1.5, -1, 1) }
          : { x: Math.round(Math.sin(time / 1900 + name.length * 2)), y: 0 };
        player.update(heard, { time, playing, off, still, look, poked: time < (poked.current.get(name) ?? 0) });
      }

      if (now && now.cues !== cues) { cues = now.cues; lines = groupLines(now.cues); }
      const ms = at * 1000 + 1;
      const i = now && (playing || at > 0) ? activeCue(now.cues, ms) : -1;
      const word = i >= 0 && ms < now!.cues[i].endMs + 1200 ? now!.cues[i] : null;
      const next = {
        playing, ready: !!engine?.ready, held: !!engine, progress: Math.round((now?.progress ?? 0) * 100),
        mute: engine ? [...engine.mute].join() : '', solo: engine ? [...engine.solo].join() : '',
        line: word ? lines.find((l) => l.includes(word))?.map((c) => c.text).join(' ') ?? '' : '', peaks: !!now?.peaks,
      };
      const changed = JSON.stringify(next);
      if (changed !== last) { last = changed; setState(next); }
    };
    const seen = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(frame);
      if (e.isIntersecting) frame = requestAnimationFrame(draw);
      else if (!size) { draw(performance.now()); cancelAnimationFrame(frame); } // set the scene before it is scrolled to
    });
    seen.observe(room.current!);
    const tilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || turning.current) return;
      view.current = { x: clamp(e.gamma / 25, -1, 1), y: clamp(((e.beta ?? 45) - 45) / 30, -1, 1), used: view.current.used };
    };
    addEventListener('deviceorientation', tilt);
    return () => { seen.disconnect(); cancelAnimationFrame(frame); removeEventListener('deviceorientation', tilt); };
  }, [song, band]);

  const toggle = () => {
    unlockAudio();
    const engine = engineOf();
    if (!engine) onLoad(song.slug);
    else if (engine.playing) engine.pause();
    else engine.play();
  };

  /** The angle of the finger round the middle of the record, as it lies on the table. */
  const angleOf = (e: PointerEvent) => {
    const box = spot.current!.getBoundingClientRect();
    return (Math.atan2((e.clientY - box.top - box.height / 2) * (box.width / box.height), e.clientX - box.left - box.width / 2) * 180) / Math.PI;
  };
  const along = (e: PointerEvent) => {
    const box = rail.current!.getBoundingClientRect();
    return Math.min(clamp((e.clientX - box.left) / box.width) * duration(), duration() - 1);
  };
  const down = (kind: 'disc' | 'rail') => (e: PointerEvent<HTMLElement>) => {
    const engine = engineOf();
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { kind, was: !!engine?.playing, angle: kind === 'disc' ? angleOf(e) : 0, at: engine?.position() ?? 0, when: e.timeStamp, sounded: 0, moved: 0 };
    if (kind === 'rail' && engine) { drag.current.at = along(e); drag.current.moved = 9; }
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current, engine = engineOf();
    if (!d) return;
    if (d.kind === 'rail') { if (engine) d.at = along(e); return; }
    const angle = angleOf(e);
    let turned = angle - d.angle;
    turned -= Math.round(turned / 360) * 360;
    d.angle = angle;
    d.moved += Math.abs(turned);
    if (!engine || d.moved < 4) return;
    if (engine.playing) engine.pause();
    const before = d.at;
    d.at = clamp(d.at + turned / SCRATCH, 0, duration() - 1);
    const dt = Math.max(0.008, (e.timeStamp - d.when) / 1000);
    d.when = e.timeStamp;
    if (e.timeStamp - d.sounded > 45) { d.sounded = e.timeStamp; scratch(engine, d.at, (d.at - before) / dt); }
  };
  const up = () => {
    const d = drag.current, engine = engineOf();
    if (!d) return;
    drag.current = null;
    if (!engine) { if (d.kind === 'disc') toggle(); else onLoad(song.slug); return; }
    if (d.kind === 'disc' && d.moved < 4) { toggle(); return; }
    engine.seek(d.at);
    if (d.was || d.kind === 'rail') { unlockAudio(); engine.play(); }
  };
  const keys = (e: KeyboardEvent) => {
    const engine = engineOf();
    const by = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 5 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -5 : 0;
    if (!by || !engine) return;
    e.preventDefault();
    engine.seek(clamp(engine.position() + by, 0, duration()));
  };

  // moving round the room: the mouse anywhere over it, or a sideways drag of a finger
  const point = (e: PointerEvent) => {
    const box = room.current!.getBoundingClientRect();
    const x = clamp(((e.clientX - box.left) / box.width) * 2 - 1, -1, 1), y = clamp(((e.clientY - box.top) / box.height) * 2 - 1, -1, 1);
    if (e.pointerType === 'mouse') view.current = { x, y, used: performance.now() };
    else if (turning.current) view.current = { x: clamp(turning.current.from - (e.clientX - turning.current.x) / (box.width * 0.35), -1, 1), y: 0, used: performance.now() };
  };

  const flip = (name: string, kind: 'mute' | 'solo') => {
    poked.current.set(name, performance.now() + 650);
    const engine = engineOf();
    if (!engine) { onLoad(song.slug); return; }
    const mute = new Set(engine.mute), solo = new Set(engine.solo);
    const set = kind === 'mute' ? mute : solo;
    if (!set.delete(name)) set.add(name);
    if (kind === 'mute' && solo.size) solo.clear(); // a tap during a solo goes back to choosing by muting
    engine.setMix(engine.volume, mute, solo);
  };
  const press = (name: string) => {
    hold.current = { done: false, timer: setTimeout(() => { hold.current!.done = true; flip(name, 'solo'); navigator.vibrate?.(20); }, 450) };
  };
  const release = () => { if (hold.current) clearTimeout(hold.current.timer); };

  const muted = new Set(state.mute.split(',')), soloed = state.solo ? new Set(state.solo.split(',')) : null;
  const line = state.line.length > 64 ? `${state.line.slice(0, 62)}…` : state.line;
  const loading = state.held && !state.ready && state.progress < 100;
  const bars = useMemo(() => {
    const peaks = nowPlaying.current?.slug === song.slug ? nowPlaying.current.peaks : null;
    return Array.from({ length: BARS }, (_, i) => {
      if (!peaks?.length) return 0.3 + 0.25 * Math.abs(Math.sin(i * 1.7) * Math.cos(i / 5));
      const from = Math.floor((i / BARS) * peaks.length);
      return Math.max(0.12, ...peaks.slice(from, Math.max(from + 1, Math.floor(((i + 1) / BARS) * peaks.length))));
    });
  }, [song.slug, state.peaks]);

  return (
    <section className="spotlight reveal" aria-label="On the turntable" style={art} data-playing={state.playing || undefined}>
      <header className="about">
        <p className="eyebrow">{eyebrow}</p>
        <h2>{song.title}</h2>
        <p className="by">{[song.artist, song.album, song.year, song.note].filter(Boolean).join(' · ')}</p>
      </header>
      <p className="sung" aria-hidden="true"><span key={line}>{line}</span></p>
      <div className="orbit" ref={room} data-band={band.length}
        onPointerDown={(e) => { if (e.pointerType !== 'mouse') turning.current = { x: e.clientX, from: view.current.x }; }}
        onPointerMove={point} onPointerUp={() => { turning.current = null; }} onPointerCancel={() => { turning.current = null; }}>
        <div className="spot" ref={spot}>
          <div className="vinyl" ref={disc} role="button" tabIndex={0} aria-label={state.playing ? 'Pause the record' : 'Play the record'}
            onPointerDown={down('disc')} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } else keys(e); }}>
            <span className="label" />
          </div>
        </div>
        {band.map((name) => {
          const off = state.held && (soloed ? !soloed.has(name) : muted.has(name));
          return (
            <button key={name} className={`bandmate stem-${name}`} data-off={off || undefined} data-solo={soloed?.has(name) || undefined}
              ref={(el) => { if (el) players.current.set(name, el); else players.current.delete(name); }}
              aria-pressed={!off} aria-label={`${titleCase(name)} player. Tap to ${off ? 'bring back' : 'silence'}, hold for solo`}
              onPointerDown={(e) => { e.stopPropagation(); press(name); }} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => { if (hold.current?.done) hold.current = null; else flip(name, 'mute'); }}>
              <span className="tag">{titleCase(name)}</span>
              <span className="figure" dangerouslySetInnerHTML={drawings.get(name)!.body} />
              <span className="hands" dangerouslySetInnerHTML={drawings.get(name)!.hands} />
            </button>
          );
        })}
      </div>
      <div className="strip" ref={rail} role="slider" tabIndex={0} aria-label="Song position" aria-valuemin={0} aria-valuemax={Math.round(song.durationMs / 1000)} aria-valuenow={0}
        onPointerDown={down('rail')} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys}>
        {bars.map((h, i) => <i key={i} style={{ '--h': h.toFixed(2), '--i': i / BARS } as CSSProperties} />)}
      </div>
      <p className="deck-note"><span ref={clock} /><span role="status">{loading ? `The band is tuning up… ${state.progress}%` : state.playing ? 'Spin the record · tap a player to silence them, hold for solo' : 'Tap the record to play'}</span></p>
      {children}
    </section>
  );
}
