// GET /api/users?q= — searchable user list for the Users page. The official
// account (OFFICIAL_USERNAME, set server-side) is always pinned first.
import { db, send, handler, currentUser, officialUsername, publicUser, cacheable, badgesFor } from './_db.js';

export default handler(async (req, res) => {
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
  const d = await db();
  const q = String(new URL(req.url, 'http://x').searchParams.get('q') || '').trim().toLowerCase().slice(0, 40);

  const filter = q ? {
    $or: [
      { username: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
      { name: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
    ],
  } : {};

  const users = await d.collection('users').find(filter).sort({ createdAt: 1 }).limit(60).toArray();

  const followerCounts = {};
  const follows = await d.collection('follows').aggregate([
    { $group: { _id: '$followee', n: { $sum: 1 } } },
  ]).toArray();
  for (const f of follows) followerCounts[String(f._id)] = f.n;

  const pubCounts = {};
  const pubs = await d.collection('playlists').aggregate([
    { $match: { visibility: 'public' } },
    { $group: { _id: '$ownerId', n: { $sum: 1 } } },
  ]).toArray();
  for (const f of pubs) pubCounts[String(f._id)] = f.n;

  const marks = await badgesFor(d, users);

  // the small mark that answers "do they know me": only for a signed-in reader
  const me = await currentUser(req);
  let knownBy = new Set();
  if (me) {
    const rows = await d.collection('follows').find({ followee: me._id }, { projection: { follower: 1 } }).toArray();
    knownBy = new Set(rows.map((r) => String(r.follower)));
  }

  const shaped = users.map((u) => ({
    ...publicUser(u),
    followers: followerCounts[String(u._id)] || 0,
    playlists: pubCounts[String(u._id)] || 0,
    badges: marks.get(String(u._id)) ?? [],
    followsMe: knownBy.has(String(u._id)),
  }));

  const official = officialUsername();
  shaped.sort((a, b) => {
    if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
    return 0;
  });

  if (!req.headers.cookie) cacheable(res, 30);
  return send(res, 200, { official: official || null, users: shaped });
});
