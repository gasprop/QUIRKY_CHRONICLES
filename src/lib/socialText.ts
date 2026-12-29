/**
 * The words for the small social line and its list. Kept apart from the network code so
 * the phrasing can be tested without a browser or a server.
 */

/**
 * A like with no date is one given before dates were kept, so it is not given a fake
 * "just now". Plain words, because this is a list of people, not a log file.
 */
export function sinceLabel(at: string | null, now = Date.now()): string {
  if (!at) return 'earlier';
  const stamp = Date.parse(at);
  if (!Number.isFinite(stamp)) return 'earlier';
  const days = Math.floor((now - stamp) / 86400000);
  if (!Number.isFinite(days) || days < 0) return 'today';
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 30) {
    const weeks = Math.floor(days / 7);
    return weeks === 1 ? 'last week' : `${weeks} weeks ago`;
  }
  if (days < 365) {
    const months = Math.max(2, Math.round(days / 30));
    return `${months} months ago`;
  }
  return 'over a year ago';
}

/** "3 people here now", "Liked by 12", "in 6 playlists" — plural is worth getting right. */
export const peopleCount = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
