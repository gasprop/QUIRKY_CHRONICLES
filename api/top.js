// GET /api/top — the three leaderboards. The official account is pinned first
// among Top Users; everything else ranks by score.
import { ObjectId, db, send, handler, officialUsername, publicUser, cacheable, badgesFor } from './_db.js';

/** The range picker's choices, in hours; 0 means all time. */
const RANGES = { '24h': 24, '7d': 168, '1m': 720, '3m': 2160, '1y': 8760, all: 0 };

export default handler(async (req, res) => {
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
  const d = await db();

  const asked = new URL(req.url || '/', 'http://x').searchParams.get('range') || '7d';
  const range = Object.hasOwn(RANGES, asked) ? asked : '7d';
  const hours = RANGES[range];
  const listenMatch = {
    userId: { $type: 'objectId' },
    seconds: { $gte: 10 },
    ...(hours ? { ts: { $gte: new Date(Date.now() - hours * 3600e3) } } : {}),
  };

  const [playlists, playCounts, favCounts, followCounts, listenerRows] = await Promise.all([
    d.collection('playlists').aggregate([
      { $match: { visibility: 'public' } },
      { $addFields: { score: { $add: [{ $multiply: [{ $size: { $ifNull: ['$likes', []] } }, 3] }, { $ifNull: ['$views', 0] }, { $multiply: [{ $ifNull: ['$copies', 0] }, 5] }] } } },
      { $sort: { score: -1, updatedAt: -1 } },
      { $limit: 10 },
    ]).toArray(),
    d.collection('plays').aggregate([
      { $match: { seconds: { $gte: 10 } } },
      { $group: { _id: '$slug', plays: { $sum: 1 } } },
    ]).toArray(),
    d.collection('users').aggregate([
      { $unwind: { path: '$favourites', preserveNullAndEmptyArrays: false } },
      { $group: { _id: '$favourites', likes: { $sum: 1 } } },
    ]).toArray(),
    d.collection('follows').aggregate([
      { $group: { _id: '$followee', n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 10 },
    ]).toArray(),
    // who has actually been listening in this window
    d.collection('plays').aggregate([
      { $match: listenMatch },
      { $group: { _id: '$userId', plays: { $sum: 1 }, seconds: { $sum: '$seconds' } } },
      { $sort: { plays: -1 } },
      { $limit: 10 },
    ]).toArray(),
  ]);

  const ownerIds = [...new Set(playlists.map((p) => String(p.ownerId)))];
  const owners = await d.collection('users')
    .find({ _id: { $in: ownerIds.map((x) => { try { return new ObjectId(x); } catch { return x; } }) } })
    .toArray();
  const ownerName = new Map(owners.map((u) => [String(u._id), u.username]));

  const topPlaylists = playlists.map((p) => ({
    id: String(p._id),
    name: p.name,
    owner: ownerName.get(String(p.ownerId)) || null,
    cover: p.cover || null,
    songs: Array.isArray(p.slugs) ? p.slugs.length : 0,
    likes: Array.isArray(p.likes) ? p.likes.length : 0,
    views: p.views || 0,
    copies: p.copies || 0,
  }));

  const songMap = new Map();
  for (const r of playCounts) songMap.set(r._id, { slug: r._id, plays: r.plays, likes: 0 });
  for (const r of favCounts) {
    const cur = songMap.get(r._id) || { slug: r._id, plays: 0, likes: 0 };
    cur.likes = r.likes;
    songMap.set(r._id, cur);
  }
  const topSongs = [...songMap.values()]
    .sort((a, b) => (b.likes * 3 + b.plays) - (a.likes * 3 + a.plays))
    .slice(0, 10);

  const topUserDocs = await d.collection('users').find({
    _id: { $in: followCounts.map((f) => f._id) },
  }).toArray();
  const byId = new Map(topUserDocs.map((u) => [String(u._id), u]));
  const countsById = new Map(followCounts.map((f) => [String(f._id), f.n]));
  let topUsers = [...byId.values()].map((u) => ({ ...publicUser(u), followers: countsById.get(String(u._id)) || 0 }));
  topUsers.sort((a, b) => b.followers - a.followers);

  const official = officialUsername();
  let officialDoc = null;
  if (official) {
    officialDoc = await d.collection('users').findOne({ username: official });
    if (officialDoc) {
      const n = await d.collection('follows').countDocuments({ followee: officialDoc._id });
      const entry = { ...publicUser(officialDoc), followers: n };
      topUsers = [entry, ...topUsers.filter((u) => u.username !== official)].slice(0, 10);
    }
  }

  const listenerDocs = listenerRows.length
    ? await d.collection('users').find({ _id: { $in: listenerRows.map((r) => r._id) } }).toArray()
    : [];
  const listenerById = new Map(listenerDocs.map((u) => [String(u._id), u]));
  const topListeners = listenerRows.map((r) => {
    const u = listenerById.get(String(r._id));
    return u ? { ...publicUser(u), plays: r.plays, seconds: r.seconds } : null;
  }).filter(Boolean);

  // the marks people earn travel with the rows, not just their profile
  const rows = [...byId.values(), ...listenerDocs, ...(officialDoc ? [officialDoc] : [])];
  const uniqueRows = [...new Map(rows.map((u) => [String(u._id), u])).values()];
  const marks = await badgesFor(d, uniqueRows);
  const docByName = new Map(uniqueRows.map((u) => [u.username, u]));
  const withBadges = (row) => ({ ...row, badges: marks.get(String(docByName.get(row.username)?._id)) ?? [] });
  const usersWithBadges = topUsers.map(withBadges);
  const listenersWithBadges = topListeners.map(withBadges);

  cacheable(res, 30);
  return send(res, 200, { topPlaylists, topSongs, topUsers: usersWithBadges, topListeners: listenersWithBadges, range });
});
