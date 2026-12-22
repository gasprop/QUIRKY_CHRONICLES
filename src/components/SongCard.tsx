import { fmt } from '../lib/format';
import { inApp, songPath } from '../lib/router';
import { useFavourites } from '../lib/prefs';
import type { Song } from '../lib/types';
import { Cover } from './Cover';
import { Icon } from './Icon';

export function SongCard({ song, index, onOpen }: { song: Song; index: number; onOpen: (slug: string) => void }) {
  const liked = useFavourites().has(song.slug);
  return (
    <a className="song" href={songPath(song.slug)} title={`${song.title} — ${song.artist}`} onClick={(e) => inApp(e, () => onOpen(song.slug))}>
      <span className="art">
        <Cover slug={song.slug} index={index} title={song.title} />
        {liked && <span className="liked" role="img" aria-label="Favourite"><Icon name="heartFull" size={15} /></span>}
        <span className="disc"><Icon name="play" size={18} /></span>
      </span>
      <strong>{song.artist}</strong>
      <span className="muted small">{fmt(song.durationMs / 1000)}{song.hasVideo ? ' · Video' : ''}</span>
    </a>
  );
}
