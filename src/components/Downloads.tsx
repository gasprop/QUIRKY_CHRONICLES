import { USE_MOCK } from '../config';
import { downloadUrl } from '../lib/catalog';
import { titleCase } from '../lib/format';
import type { Song } from '../lib/types';

/** Plain links that open in a new tab, so the player keeps running. Nothing is requested until one is clicked. */
export function Downloads({ song }: { song: Song }) {
  const files: [string, string | null | undefined][] = [
    ['Full MP3', song.paths.mp3],
    ['Full WAV', song.paths.wav],
    ['Lyrics SRT', song.paths.srt],
    ['Video MP4', song.hasVideo ? song.paths.video : null],
    ...song.stems.map((n): [string, string] => [`${titleCase(n)} stem`, song.paths.stems[n]]),
  ];
  return (
    <section className="panel" aria-label="Downloads">
      <h2>Downloads</h2>
      <div className="downloads">
        {files.filter(([, p]) => p).map(([label, p]) => (
          <a key={label} className="btn" aria-disabled={USE_MOCK || undefined} href={USE_MOCK ? undefined : downloadUrl(p!)} target="_blank" rel="noopener noreferrer">
            ↓ {label}
          </a>
        ))}
      </div>
    </section>
  );
}
