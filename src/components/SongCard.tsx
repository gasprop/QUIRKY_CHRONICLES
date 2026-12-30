import { leaveCard } from './motion';
import { fmt } from '../lib/format';
import { inApp, songPath } from '../lib/router';
import { useDownloads, useFavourites } from '../lib/prefs';
import { openMenu } from '../lib/ui';
import type { Song } from '../lib/types';
import { Cover } from './Cover';
import { Icon } from './Icon';

export function SongCard({ song, index, onOpen }: { song: Song; index: number; onOpen: (slug: string) => void }) {
  const liked = useFavourites().has(song.slug);
  const kept = !!useDownloads()[song.slug];
  return (
    <div className="card">
    <a className="song" href={songPath(song.slug)} title={`${song.title} — ${song.artist}`} onClick={(e) => inApp(e, () => { leaveCard(e.currentTarget, song.slug); onOpen(song.slug); })}>
      <span className="art">
        <Cover slug={song.slug} index={index} title={song.title} stem={song.stem} />
        {liked && <span className="liked" role="img" aria-label="Favourite"><Icon name="heartFull" size={15} /></span>}
        <span className="disc"><Icon name="play" size={18} /></span>
      </span>
      <strong>{song.artist}</strong>
      <span className="muted small">{fmt(song.durationMs / 1000)}{song.hasVideo ? ' · Video' : ''}{kept ? ' · Downloaded' : ''}</span>
    </a>
    <button className="card-more" aria-label={`More for ${song.title}`} onClick={() => openMenu(song.slug)}><Icon name="more" size={18} /></button>
    </div>
  );
}
