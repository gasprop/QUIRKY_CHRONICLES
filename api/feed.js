// GET /api/feed — recent public playlists and listens from people you follow.
import { db, send, handler, currentUser, publicUser } from './_db.js';

export default handler(async (req, res) => {
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
  const me = await currentUser(req);
  if (!me) return send(res, 401, { error: 'Sign in first' });
  const d = await db();

  const followed = await d.collection('follows').find({ follower: me._id }).toArray();
  const ids = followed.map((f) => f.followee);
  if (!ids.length) return send(res, 200, { playlists: [], listens: [], following: [] });

  const [playlists, listens, people] = await Promise.all([
    d.collection('playlists')
      .find({ ownerId: { $in: ids }, visibility: 'public' })
      .sort({ updatedAt: -1 }).limit(20).toArray(),
    d.collection('plays')
      .find({ userId: { $in: ids }, seconds: { $gte: 10 } })
      .sort({ ts: -1 }).limit(24).toArray(),
    d.collection('users').find({ _id: { $in: ids } }).toArray(),
  ]);

  const personById = new Map(people.map((u) => [String(u._id), publicUser(u)]));

  return send(res, 200, {
    following: people.map(publicUser),
    playlists: playlists.map((p) => ({
      id: String(p._id),
      name: p.name,
      cover: p.cover || null,
      songs: Array.isArray(p.slugs) ? p.slugs.length : 0,
      likes: Array.isArray(p.likes) ? p.likes.length : 0,
      views: p.views || 0,
      owner: personById.get(String(p.ownerId)) || null,
      updatedAt: p.updatedAt ? new Date(p.updatedAt).toISOString() : null,
    })),
    listens: listens.map((l) => ({
      slug: l.slug,
      seconds: l.seconds || 0,
      ts: l.ts ? new Date(l.ts).toISOString() : null,
      by: personById.get(String(l.userId)) || null,
    })),
  });
});
