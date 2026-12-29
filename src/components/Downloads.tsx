import { USE_MOCK } from '../config';
import { downloadUrl } from '../lib/catalog';
import { versionFor } from '../lib/offline';
import { titleCase } from '../lib/format';
import type { Song } from '../lib/types';

/** Hosts serve small text files for reading in the browser, so subtitles are fetched and saved here. */
async function save(url: string, name: string) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await res.blob());
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

/** Plain links that open in a new tab, so the player keeps running. Nothing is requested until one is clicked. */
export function Downloads({ song }: { song: Song }) {
  const files: [string, string | null | undefined][] = [
    ['Full MP3', song.paths.mp3],
    ['Full WAV', song.paths.wav],
    ['Pure SRT', song.paths.srtPure],
    [song.paths.srtPure ? 'Stretched / Edit SRT' : 'Lyrics SRT', song.paths.srt],
    ['Video MP4', song.hasVideo ? song.paths.video : null],
    ...song.stems.map((n): [string, string] => [`${titleCase(n)} stem`, song.paths.stems[n]]),
  ];
  return (
    <section aria-label="Downloads">
      <h2>Downloads</h2>
      <div className="downloads">
        {files.filter(([, p]) => p).map(([label, p]) => (
          <a key={label} className="btn" aria-disabled={USE_MOCK || undefined} href={USE_MOCK ? undefined : downloadUrl(p!, versionFor(song))} target="_blank" rel="noopener noreferrer"
            onClick={(e) => {
              if (USE_MOCK || !p!.endsWith('.srt')) return;
              e.preventDefault();
              void save(downloadUrl(p!, versionFor(song)), `${song.slug}-${p!.split('/').pop()}`);
            }}>
            ↓ {label}
          </a>
        ))}
      </div>
    </section>
  );
}
