/** The song's artwork, moved by its own stems: bass breathes, drums ripple, the voice draws a ring, the rest sparkles. */
import { useEffect, useMemo, useRef } from 'react';
import type { Engine } from '../audio/engine';
import type { Art } from '../lib/art';
import { useFrame } from './hooks';

const SIZE = 1024;

export function LivingArt({ engine, art, peaks }: { engine: Engine; art: Art; peaks: number[] | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const picture = useMemo(() => { const img = new Image(); img.src = art.url; return img; }, [art]);
  const s = useRef({ bass: 0, drums: 0, vocals: 0, other: 0, usual: 0, lastHit: 0, spin: 0, rings: [] as { born: number; power: number }[] });
  const calm = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  useEffect(() => { s.current.rings = []; }, [engine]);

  useFrame(() => {
    const el = canvas.current;
    if (!el || !el.clientWidth) return;
    const ratio = el.clientHeight / el.clientWidth;
    const w = SIZE, h = Math.round(SIZE * ratio);
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
    const g = el.getContext('2d')!;
    const now = performance.now();
    const st = s.current;
    const t = engine.position();
    const tracks = engine.tracks();

    const level = (name: string) => {
      if (!engine.playing) return 0;
      const track = tracks.find((x) => x.name === name);
      if (!track) {
        if (tracks.length || !peaks?.length || !engine.duration) return 0; // stems still loading: follow the waveform
        return (peaks[Math.floor((t / engine.duration) * peaks.length)] ?? 0) * 0.5;
      }
      const data = track.buffer.getChannelData(0);
      const from = Math.floor(t * track.buffer.sampleRate);
      let sum = 0;
      for (let i = from; i < from + 1024 && i < data.length; i += 4) sum += data[i] * data[i];
      return Math.min(1, Math.sqrt(sum / 256) * 4) * Math.min(1, track.gain);
    };
    const other = Math.max(level('other'), level('guitar'), level('piano'));
    const drums = level('drums');
    st.bass += (level('bass') - st.bass) * 0.25;
    st.vocals += (level('vocals') - st.vocals) * 0.3;
    st.other += (other - st.other) * 0.2;
    if (drums > 0.06 && drums > st.usual * 1.3 && now - st.lastHit > 140) {
      st.lastHit = now;
      st.rings.push({ born: now, power: Math.min(1, drums * 1.6) });
    }
    st.usual += (drums - st.usual) * 0.08;
    st.drums += (drums - st.drums) * 0.4;
    st.spin += engine.playing ? 0.002 + st.other * 0.02 : 0;

    g.fillStyle = art.deep;
    g.fillRect(0, 0, w, h);
    const move = calm ? 0.25 : 1;
    const cover = Math.max(w, h) * (1.04 + st.bass * 0.22 * move);
    if (picture.complete) {
      g.save();
      g.translate(w / 2, h / 2);
      g.rotate(Math.sin(st.spin) * 0.04 * move);
      g.drawImage(picture, -cover / 2, -cover / 2, cover, cover);
      g.restore();
    }

    const cx = w / 2, cy = h / 2, base = Math.min(w, h) * 0.3;
    st.rings = st.rings.filter((r) => now - r.born < 900);
    for (const r of st.rings) {
      const age = (now - r.born) / 900;
      g.beginPath();
      g.arc(cx, cy, base * (0.6 + age * 2.2 * move), 0, Math.PI * 2);
      g.strokeStyle = art.light;
      g.globalAlpha = (1 - age) * r.power;
      g.lineWidth = 3 + 22 * r.power * (1 - age);
      g.stroke();
    }

    const voice = tracks.find((x) => x.name === 'vocals');
    if (voice && st.vocals > 0.01) {
      const data = voice.buffer.getChannelData(0);
      const from = Math.floor(t * voice.buffer.sampleRate);
      g.beginPath();
      for (let i = 0; i <= 120; i++) {
        const a = (i / 120) * Math.PI * 2;
        const sample = data[from + (i % 120) * 12] ?? 0;
        const r = base * (1 + st.vocals * 0.25 * move) + sample * voice.gain * base * 1.4;
        if (i) g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); else g.moveTo(cx + r, cy);
      }
      g.closePath();
      g.globalAlpha = Math.min(0.8, 0.4 + st.vocals * 3);
      g.lineJoin = 'round';
      g.strokeStyle = '#1008';
      g.lineWidth = 16;
      g.stroke();
      g.strokeStyle = art.light;
      g.lineWidth = 8;
      g.stroke();
    }

    g.fillStyle = art.light;
    for (let i = 0; i < 36; i++) {
      const a = st.spin * (i % 2 ? 1.4 : -1) + i * 2.4;
      const r = base * (1.25 + ((i * 37) % 100) / 110);
      g.globalAlpha = Math.min(0.9, st.other * 2.5);
      g.beginPath();
      g.arc(cx + r * Math.cos(a), cy + r * Math.sin(a), 2 + st.other * 16 * ((i % 3) + 1) / 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });

  return <canvas ref={canvas} className="living" role="img" aria-label="Living artwork" />;
}
