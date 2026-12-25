// GET /api/feed — recent public playlists and listens.
// scope=following (default): people you follow. scope=foryou: everyone else.
import { db, send, handler, currentUser, publicUser, ObjectId, listenWindowHours } from './_db.js';

export default handler(async (req, res) => {
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
  const me = await currentUser(req);
  if (!me) return send(res, 401, { error: 'Sign in first' });
  const d = await db();
  const scope = new URL(req.url || '/', 'http://localhost').searchParams.get('scope');

  const followed = await d.collection('follows').find({ follower: me._id }).toArray();
  const ids = followed.map((f) => f.followee);
  const following = ids.length
    ? await d.collection('users').find({ _id: { $in: ids } }).toArray()
    : [];

  const forYou = scope === 'foryou';
  if (!forYou && !ids.length) {
    return send(res, 200, { following: [], playlists: [], listens: [] });
  }
  // the people the feed is about: everyone but you (For you), or only people you follow.
  // $type guard: guest listens are stored with userId null, and $nin would match those too
  const peopleFilter = forYou ? { $nin: [me._id], $type: 'objectId' } : { $in: ids };

  const listenCutoff = new Date(Date.now() - listenWindowHours() * 3600e3);
  const [playlists, listens] = await Promise.all([
    d.collection('playlists')
      .find({ ownerId: peopleFilter, visibility: 'public' })
      .sort({ updatedAt: -1 }).limit(20).toArray(),
    d.collection('plays')
      .find({ userId: peopleFilter, seconds: { $gte: 10 }, ts: { $gte: listenCutoff } })
      .sort({ ts: -1 }).limit(24).toArray(),
  ]);

  const personById = new Map(following.map((u) => [String(u._id), publicUser(u)]));
  if (forYou) {
    const otherIds = [...new Set([
      ...playlists.map((p) => String(p.ownerId)),
      ...listens.map((l) => String(l.userId)),
    ])].filter((id) => /^[0-9a-fA-F]{24}$/.test(id)).map((id) => new ObjectId(id));
    if (otherIds.length) {
      const others = await d.collection('users').find({ _id: { $in: otherIds } }).toArray();
      for (const u of others) personById.set(String(u._id), publicUser(u));
    }
  }

  return send(res, 200, {
    windowHours: listenWindowHours(),
    following: following.map(publicUser),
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
