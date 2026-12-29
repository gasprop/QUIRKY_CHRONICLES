import { titleSize } from './Cover';

/**
 * A playlist's name, printed on its artwork exactly the way a song's title is
 * printed on its cover in the library: same face, same bottom scrim, same
 * `cqw` sizing, so a long name shrinks and clamps instead of spilling.
 */
export function ArtLabel({ name }: { name: string }) {
  return (
    <span className="cover-title" style={{ fontSize: `${titleSize(name)}cqw` }}>
      <span>{name}</span>
    </span>
  );
}
