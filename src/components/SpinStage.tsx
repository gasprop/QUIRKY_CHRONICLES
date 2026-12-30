/**
 * The listening scene on the home page: a turntable with the band around it, drawn in code in a fixed 2.5D view.
 * Tap the record to play, spin it to scratch, slide along the waveform to move through the song, and tap a player
 * to take their sound out (hold for a solo). The line being sung is lit word by word above the singer.
 */
import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { audioContext, unlockAudio } from '../audio/context';
import type { Engine } from '../audio/engine';
import { activeCue, groupLines } from '../lib/lyrics';
import { fmt, titleCase } from '../lib/format';
import { nowPlaying } from '../lib/nowPlaying';
import type { Song } from '../lib/types';
import { loudness, memberSvg, Performer } from './band';
import { armSvg, deckSvg, RECORD } from './band/deck';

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

// who stands behind the deck; everyone else is in front of it
const BACK = ['piano', 'vocals', 'drums'];
const FRONT = ['bass', 'guitar', 'other'];
// on a wide screen the line-up is always symmetrical: pairs at the sides of the deck, and the singer (with the
// drummer when there are six) centre stage behind it
const FLANKS = ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other'];
const WIDE = '(min-width: 760px)';

interface Spot { name: string; x: number; top: number; size: number; behind: boolean }
/** The scene in its own units: its size, where the 600 × 540 deck drawing sits, and each player (size 1 = 200 wide). */
interface Scene { width: number; tall: number; deckX: number; deckY: number; players: Spot[] }

/** Short and wide: who stands where for one to six players. */
function flanked(stems: string[]): Scene {
  const order = FLANKS.filter((n) => stems.includes(n));
  // how many stand behind: the odd one out, or two of a full band
  const rear = order.length === 6 ? 2 : order.length % 2;
  const back = order.slice(0, rear), sides = order.slice(rear);
  const pairs = sides.length / 2;
  const width = pairs > 1 ? 1270 : 1000, size = pairs > 1 ? 1 : 1.16;
  // the deck moves down to make room for a back row, whose instruments rest on its far edge
  const floor = rear ? 478 : 296, tall = floor + 30;
  // left to right: the outer places first, so the rhythm players are nearest the deck
  const left = sides.filter((_, i) => i % 2 === 0), right = sides.filter((_, i) => i % 2 === 1);
  const row = [...[...left].reverse(), ...right];
  const xs = pairs > 1 ? [98, 290, width - 290, width - 98] : pairs ? [135, width - 135] : [];
  const behind = back.length === 2 ? { xs: [width / 2 - 128, width / 2 + 128], size: 1.04 } : { xs: [width / 2], size: 1.14 };
  return {
    width, tall, deckX: (width - 600) / 2, deckY: floor - 505,
    players: [
      ...back.map((name, i) => ({ name, x: behind.xs[i], top: 30, size: behind.size, behind: true })),
      ...row.map((name, i) => ({ name, x: xs[i], top: floor - 240 * size, size, behind: false })),
    ],
  };
}

/** Tall and narrow (phones): one row behind the deck and one in front of it. */
function stacked(stems: string[]): Scene {
  let back = BACK.filter((n) => stems.includes(n)), front = FRONT.filter((n) => stems.includes(n));
  if (stems.length < 6) { front = [...front, ...back.filter((n) => n === 'piano')]; back = back.filter((n) => n !== 'piano'); }
  const row = (names: string[], xs: Record<number, number[]>, top: number, size: number, behind: boolean) =>
    names.map((name, i) => ({ name, x: (xs[names.length] ?? [100, 300, 500])[i], top, size, behind }));
  const tall = front.length === 0 ? 540 : front.length === 3 ? 772 : 746;
  return {
    width: 600, tall, deckX: 0, deckY: 0,
    players: [
      ...row(back, { 1: [300], 2: [180, 420], 3: [102, 300, 498] }, back.length > 2 ? 58 : 28, back.length > 2 ? 0.98 : 1.14, true),
      ...row(front, { 1: [300], 2: [132, 468] }, front.length === 3 ? 494 : 468, front.length === 3 ? 0.98 : 1.04, false),
    ],
  };
}

export function SpinStage({ song, art, eyebrow, onLoad, children }: Props) {
  const room = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const arm = useRef<SVGSVGElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const sung = useRef<HTMLParagraphElement>(null);
  const disc = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const players = useRef(new Map<string, HTMLButtonElement>());
  const [state, setState] = useState({ playing: false, ready: false, held: false, mute: '', solo: '', progress: 0, words: [] as string[], word: -1, sung: -1, peaks: false });
  /** A finger on the record or on the strip. */
  const drag = useRef<{ kind: 'disc' | 'rail'; was: boolean; angle: number; at: number; when: number; sounded: number; moved: number } | null>(null);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; done: boolean } | null>(null);
  const poked = useRef(new Map<string, number>());
  const engineOf = () => (nowPlaying.current?.slug === song.slug ? nowPlaying.current.engine : null);
  const duration = () => engineOf()?.duration || song.durationMs / 1000;
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => {
    const query = matchMedia(WIDE), change = () => setWide(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  const scene = useMemo(() => (wide ? flanked : stacked)(song.stems), [song.stems, wide]);
  const band = useMemo(() => scene.players.map((p) => p.name), [scene]);
  const drawings = useMemo(() => new Map(band.map((n) => [n, { __html: memberSvg(n) }])), [band]);
  const plinth = useMemo(() => ({ __html: deckSvg() }), []);

  // one loop drives everything that moves, only while the scene is on screen
  useEffect(() => {
    let frame = 0, last = '', cues: unknown = null, lines: ReturnType<typeof groupLines> = [], lamp: boolean | null = null, needle = '';
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const acting = new Map<string, Performer>();
    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      const now = nowPlaying.current?.slug === song.slug ? nowPlaying.current : null;
      const engine = now?.engine ?? null;
      const length = engine?.duration || song.durationMs / 1000;
      const at = drag.current && engine ? drag.current.at : engine?.position() ?? 0;
      const playing = !!engine?.playing;
      const ms = at * 1000 + 1;

      disc.current!.style.rotate = `${(at * TURN) % 360}deg`;
      const through = !playing && at === 0 && !drag.current ? null : Math.round(clamp(at / length) * 500) / 500;
      if (`${through}` !== needle) { needle = `${through}`; arm.current!.innerHTML = armSvg(through); }
      if (playing !== lamp) { lamp = playing; deck.current!.querySelector('[data-lamp]')?.setAttribute('fill', playing ? '#ffb52e' : '#5a2620'); }
      rail.current!.style.setProperty('--at', clamp(at / length).toFixed(4));
      if (rail.current!.ariaValueNow !== String(Math.round(at))) rail.current!.ariaValueNow = String(Math.round(at));
      const label = `${fmt(at)} / ${fmt(length)}`;
      if (clock.current!.textContent !== label) clock.current!.textContent = label;

      if (now && now.cues !== cues) { cues = now.cues; lines = groupLines(now.cues); }
      const i = now && (playing || at > 0) ? activeCue(now.cues, ms) : -1;
      const cue = i >= 0 ? now!.cues[i] : null;
      // the word sounding at this instant, if any: the singer's mouth opens for nothing else
      const singing = cue && ms >= cue.startMs && ms < cue.endMs ? cue : null;

      const tracks = engine?.tracks() ?? [];
      for (const name of band) {
        const el = players.current.get(name);
        if (!el) continue;
        let performer = acting.get(name);
        if (!performer) acting.set(name, (performer = new Performer(name, el)));
        const off = !!engine && (engine.solo.size ? !engine.solo.has(name) : engine.mute.has(name));
        const track = tracks.find((t) => t.name === name);
        // until the separate stems arrive there is only the whole song: everyone keeps a gentle time
        const loud = !playing ? 0 : track ? loudness(track.buffer, at) : 0.22 + 0.28 * Math.max(0, Math.sin(at * 7));
        performer.update({ now: time, at: ms, playing, off, still, loud, word: singing, poked: time < (poked.current.get(name) ?? 0) });
      }

      const shown = cue && ms < cue.endMs + 1500 ? lines.find((l) => l.includes(cue)) : undefined;
      if (singing) sung.current!.style.setProperty('--fill', ((ms - singing.startMs) / (singing.endMs - singing.startMs)).toFixed(3));
      const index = shown ? shown.indexOf(cue!) : -1;
      const next = {
        playing, ready: !!engine?.ready, held: !!engine, progress: Math.round((now?.progress ?? 0) * 100),
        mute: engine ? [...engine.mute].join() : '', solo: engine ? [...engine.solo].join() : '',
        words: shown?.map((c) => c.text) ?? [], word: singing ? index : -1, sung: singing ? index - 1 : index, peaks: !!now?.peaks,
      };
      const changed = JSON.stringify(next);
      if (changed !== last) { last = changed; setState(next); }
    };
    const seen = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(frame);
      if (e.isIntersecting) frame = requestAnimationFrame(draw);
      else if (!acting.size) { draw(performance.now()); cancelAnimationFrame(frame); } // set the scene before it is scrolled to
    });
    seen.observe(room.current!);
    return () => { seen.disconnect(); cancelAnimationFrame(frame); };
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
      <p className="sung" ref={sung} aria-hidden="true">
        {state.words.map((w, i) => (
          <span key={`${state.words.join(' ')}-${i}`} className={i === state.word ? 'now' : i <= state.sung ? 'done' : undefined}>{w}</span>
        ))}
      </p>
      <div className="scene" ref={room} data-band={band.length} data-layout={wide ? 'flanked' : 'stacked'} style={{ aspectRatio: `${scene.width} / ${scene.tall}`, maxWidth: wide ? scene.width : undefined }}>
        <div className="rig" style={{ left: `${(scene.deckX / scene.width) * 100}%`, top: `${(scene.deckY / scene.tall) * 100}%`, width: `${(600 / scene.width) * 100}%`, height: `${(540 / scene.tall) * 100}%` }}>
          <div className="plinth" ref={deck} dangerouslySetInnerHTML={plinth} />
          <div className="spot" ref={spot} style={{
            left: `${((RECORD.x - RECORD.r) / 600) * 100}%`, width: `${((RECORD.r * 2) / 600) * 100}%`,
            top: `${((RECORD.y - RECORD.r) / 540) * 100}%`, transform: `scaleY(${RECORD.squash})`,
          }}>
            <div className="vinyl" ref={disc} role="button" tabIndex={0} aria-label={state.playing ? 'Pause the record' : 'Play the record'}
              onPointerDown={down('disc')} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } else keys(e); }}>
              <span className="label" />
            </div>
          </div>
          <svg className="arm" ref={arm} viewBox="0 0 600 540" aria-hidden="true" />
        </div>
        {scene.players.map(({ name, x, top, size, behind }) => {
          const off = state.held && (soloed ? !soloed.has(name) : muted.has(name));
          return (
            <button key={name} className={`bandmate stem-${name}`} data-behind={behind || undefined} data-off={off || undefined} data-solo={soloed?.has(name) || undefined}
              style={{ left: `${((x - 100 * size) / scene.width) * 100}%`, top: `${(top / scene.tall) * 100}%`, width: `${((200 * size) / scene.width) * 100}%` }}
              ref={(el) => { if (el) players.current.set(name, el); else players.current.delete(name); }}
              aria-pressed={!off} aria-label={`${titleCase(name)} player. Tap to ${off ? 'bring back' : 'silence'}, hold for solo`}
              onPointerDown={() => press(name)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => { if (hold.current?.done) hold.current = null; else flip(name, 'mute'); }}>
              <span className="figure" dangerouslySetInnerHTML={drawings.get(name)} />
              <span className="tag">{titleCase(name)}</span>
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
