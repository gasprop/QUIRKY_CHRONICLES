import { useEffect, useRef, useState } from 'react';
import { songArt } from '../lib/art';
import type { LyricCue, Song } from '../lib/types';
import { toast } from '../lib/ui';
import { Sheet } from './Sheet';

const W = 1080, H = 1350;

function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > width) { out.push(line); line = word; } else line = next;
  }
  return [...out, line];
}

/** A poster of one or two lyric lines over the song's artwork. */
export function LyricCard({ song, index, lines, start, onClose }: { song: Song; index: number; lines: LyricCue[][]; start: number; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [line, setLine] = useState(Math.max(0, start));
  const [two, setTwo] = useState(false);
  const text = lines.slice(line, line + (two ? 2 : 1)).map((l) => l.map((c) => c.text).join(' ')).join(' ');

  useEffect(() => {
    let alive = true;
    const art = songArt(song.slug, index);
    const img = new Image();
    img.src = art.url;
    void Promise.all([img.decode(), document.fonts.load('80px Anton')]).then(() => {
      const g = canvas.current?.getContext('2d');
      if (!alive || !g) return;
      g.fillStyle = art.deep;
      g.fillRect(0, 0, W, H);
      g.drawImage(img, 0, 0, W, W);
      const fade = g.createLinearGradient(0, 200, 0, W);
      fade.addColorStop(0, 'transparent');
      fade.addColorStop(1, art.deep);
      g.fillStyle = fade;
      g.fillRect(0, 0, W, W + 1);
      let size = 84, rows: string[] = [];
      do { size -= 4; g.font = `800 ${size}px "Helvetica Neue", Arial, sans-serif`; rows = wrap(g, text, W - 160); } while (size > 36 && rows.length * size * 1.25 > 520);
      g.textBaseline = 'alphabetic';
      g.shadowColor = '#000a';
      g.shadowBlur = 24;
      g.fillStyle = '#fbf5e6';
      rows.forEach((r, i) => g.fillText(r, 80, H - 230 - (rows.length - 1 - i) * size * 1.25));
      g.shadowBlur = 0;
      g.fillStyle = art.accent;
      g.fillRect(80, H - 172, 90, 8);
      g.fillStyle = '#fbf5e6';
      g.font = '46px Anton, Impact, sans-serif';
      g.fillText(song.title.toUpperCase(), 80, H - 100, W - 160);
      g.font = '500 30px Arial, sans-serif';
      g.fillText(`${song.artist}  ·  Stem Vault`, 80, H - 52, W - 160);
    }).catch(() => toast('Couldn’t draw the card'));
    return () => { alive = false; };
  }, [song, index, text]);

  const send = () => canvas.current?.toBlob((blob) => {
    if (!blob) return;
    const file = new File([blob], `${song.slug}-lyrics.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
      void navigator.share({ files: [file] }).catch(() => {});
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, 'image/png');

  return (
    <Sheet title="Lyric card" onClose={onClose}>
      <canvas ref={canvas} width={W} height={H} className="card-preview" role="img" aria-label={`Lyric card: ${text}`} />
      <div className="row">
        <button className="btn" disabled={line <= 0} onClick={() => setLine(line - 1)}>‹ Line</button>
        <button className="btn" disabled={line >= lines.length - 1} onClick={() => setLine(line + 1)}>Line ›</button>
        <button className={`btn ${two ? 'on' : ''}`} aria-pressed={two} onClick={() => setTwo(!two)}>Two lines</button>
        <button className="btn on" onClick={send}>Share / save image</button>
      </div>
    </Sheet>
  );
}
