import { avatarUrl } from '../lib/account';

/** A listener's picture: one of the purpose-made profile artworks, in a circle. */
export function Avatar({ user, size = 40 }: {
  user: { username: string; avatar?: number; isOfficial?: boolean; name?: string };
  size?: number;
}) {
  return (
    <img className={`avatar${user.isOfficial ? ' is-founder' : ''}`} src={avatarUrl(user)}
      alt={user.name ? `${user.name}’s avatar` : ''}
      width={size} height={size} style={{ width: size, height: size }} loading="lazy" />
  );
}
