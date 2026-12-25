import { Icon } from './Icon';
import { bumpLikeCache, requireAccount, signedIn, songStatsOf, useStatsVersion } from '../lib/account';
import { compact } from '../lib/format';
import { toggleFavourite, useFavourites } from '../lib/prefs';

/**
 * The little social line a song row ends with: a tappable like and a quiet view count.
 * Nothing renders until the counts arrive, so a row never flashes a wrong zero.
 */
export function SongStatBar({ slug }: { slug: string }) {
  useStatsVersion();
  const favourites = useFavourites();
  const stats = songStatsOf(slug);
  if (!stats) return null;
  const liked = favourites.has(slug);
  const like = () => {
    if (!signedIn()) { requireAccount(); return; }
    toggleFavourite(slug);
    bumpLikeCache(slug, liked ? -1 : 1);
  };
  return (
    <span className="song-stats">
      <button type="button" className={`stat-chip like${liked ? ' on' : ''}`} aria-pressed={liked}
        aria-label={liked ? 'Remove from favourites' : 'Add to favourites'} onClick={like}>
        <Icon name={liked ? 'heartFull' : 'heart'} size={14} />{compact(stats.likes)}
      </button>
      <span className="stat-chip views" title={`${stats.views} views`}>
        <Icon name="eye" size={14} />{compact(stats.views)}
      </span>
    </span>
  );
}
