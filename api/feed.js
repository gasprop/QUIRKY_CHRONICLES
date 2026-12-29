// GET /api/feed — recent public playlists and listens.
// scope=following (default): people you follow. scope=foryou: everyone else.
import { db, send, handler, currentUser, publicUser, ObjectId, listenWindowHours, badgesFor } from './_db.js';

export default handler(async (req, res) => {
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
  const me = await currentUser(req);
  const scope = new URL(req.url || '/', 'http://localhost').searchParams.get('scope');
  // For you is public, so visitors can browse it; Following needs an account.
  if (scope !== 'foryou' && !me) {
    return send(res, 401, { error: 'Sign in to see the people you follow' });
  }
  const forYou = scope === 'foryou';
  const d = await db();

  const followed = me ? await d.collection('follows').find({ follower: me._id }).toArray() : [];
  const ids = followed.map((f) => f.followee);
  const following = ids.length
    ? await d.collection('users').find({ _id: { $in: ids } }).toArray()
    : [];

  if (!forYou && !ids.length) {
    return send(res, 200, { following: [], playlists: [], listens: [], songs: [] });
  }
  // the people the feed is about: everyone but you (For you), or only people you follow.
  // $type guard: guest listens are stored with userId null, and $nin would match those too
  const peopleFilter = forYou
    ? { ...(me ? { $nin: [me._id] } : {}), $type: 'objectId' }
    : { $in: ids };

  const listenCutoff = new Date(Date.now() - listenWindowHours() * 3600e3);
  const [playlists, listens, songRows] = await Promise.all([
    d.collection('playlists')
      .find({ ownerId: peopleFilter, visibility: 'public' })
      .sort({ updatedAt: -1 }).limit(20).toArray(),
    d.collection('plays')
      .find({ userId: peopleFilter, seconds: { $gte: 10 }, ts: { $gte: listenCutoff } })
      .sort({ ts: -1 }).limit(24).toArray(),
    // Song leaderboard: all-time plays, so a visitor's plays count too. "For you" is
    // everyone, guests included; Following counts only the people you follow.
    d.collection('plays').aggregate([
      { $match: forYou ? { seconds: { $gte: 10 } } : { userId: { $in: ids }, seconds: { $gte: 10 } } },
      { $group: { _id: '$slug', plays: { $sum: 1 }, lastTs: { $max: '$ts' } } },
      { $sort: { plays: -1, lastTs: -1 } },
      { $limit: 24 },
    ]).toArray(),
  ]);
  // latest listener per top song, for the byline — only accounts have a name to show
  const latestBy = new Map();
  if (songRows.length) {
    const recent = await d.collection('plays')
      .find({
        slug: { $in: songRows.map((r) => r._id) },
        ...(forYou ? { userId: { $type: 'objectId' } } : { userId: { $in: ids } }),
        seconds: { $gte: 10 },
      })
      .sort({ ts: -1 }).limit(100).toArray();
    for (const p of recent) {
      if (!latestBy.has(p.slug)) latestBy.set(p.slug, String(p.userId));
    }
  }

  const docsById = new Map(following.map((u) => [String(u._id), u]));
  if (forYou) {
    const otherIds = [...new Set([
      ...playlists.map((p) => String(p.ownerId)),
      ...listens.map((l) => String(l.userId)),
      ...latestBy.values(),
    ])].filter((id) => /^[0-9a-fA-F]{24}$/.test(id)).map((id) => new ObjectId(id));
    if (otherIds.length) {
      const others = await d.collection('users').find({ _id: { $in: otherIds } }).toArray();
      for (const u of others) docsById.set(String(u._id), u);
    }
  }

  // marks travel with the people in the feed too, not just on their profiles
  const marks = await badgesFor(d, [...docsById.values()]);
  const personById = new Map([...docsById].map(([id, u]) => [id, { ...publicUser(u), badges: marks.get(id) ?? [] }]));
  const person = (u) => personById.get(String(u._id)) ?? { ...publicUser(u), badges: [] };

  return send(res, 200, {
    windowHours: listenWindowHours(),
    following: following.map(person),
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
    songs: songRows.map((s) => ({
      slug: s._id,
      plays: s.plays,
      ts: s.lastTs ? new Date(s.lastTs).toISOString() : null,
      by: personById.get(latestBy.get(s._id)) || null,
    })),
    listens: listens.map((l) => ({
      slug: l.slug,
      seconds: l.seconds || 0,
      ts: l.ts ? new Date(l.ts).toISOString() : null,
      by: personById.get(String(l.userId)) || null,
    })),
  });
});
