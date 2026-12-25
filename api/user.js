// GET  /api/user?username= — a public profile: identity, stats, public playlists.
// POST /api/user { action: 'follow', username } — toggle following (sign-in required)
import { ObjectId, db, send, body, handler, currentUser, publicUser, clientPlaylist } from './_db.js';

export default handler(async (req, res) => {
  const d = await db();
  const me = await currentUser(req);
  const url = new URL(req.url, 'http://x');

  if (req.method === 'POST') {
    const b = body(req);
    if (b.action !== 'follow') return send(res, 400, { error: 'Unknown action' });
    if (!me) return send(res, 401, { error: 'Sign in first' });
    const target = await d.collection('users').findOne({ username: String(b.username || '').toLowerCase() });
    if (!target) return send(res, 404, { error: 'No such user' });
    if (String(target._id) === String(me._id)) return send(res, 400, { error: 'That’s you' });
    const follows = d.collection('follows');
    const existing = await follows.findOne({ follower: me._id, followee: target._id });
    let following;
    if (existing) { await follows.deleteOne({ _id: existing._id }); following = false; }
    else { await follows.insertOne({ follower: me._id, followee: target._id, ts: new Date() }); following = true; }
    const followers = await follows.countDocuments({ followee: target._id });
    return send(res, 200, { following, followers });
  }

  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });

  const username = String(url.searchParams.get('username') || '').toLowerCase();
  const user = await d.collection('users').findOne({ username });
  if (!user) return send(res, 404, { error: 'No such user' });

  const isMe = !!me && String(me._id) === String(user._id);
  const follows = d.collection('follows');
  const [followers, followingCount, isFollowing, playlists, playAgg] = await Promise.all([
    follows.countDocuments({ followee: user._id }),
    follows.countDocuments({ follower: user._id }),
    me ? follows.findOne({ follower: me._id, followee: user._id }) : null,
    d.collection('playlists').find(isMe ? { ownerId: user._id } : { ownerId: user._id, visibility: 'public' })
      .sort({ updatedAt: -1 }).toArray(),
    d.collection('plays').aggregate([
      { $match: { userId: user._id, seconds: { $gte: 10 } } },
      { $group: { _id: '$slug', plays: { $sum: 1 }, seconds: { $sum: '$seconds' } } },
      { $sort: { plays: -1 } },
      { $limit: 60 },
    ]).toArray(),
  ]);

  const bySlug = {};
  let plays = 0, seconds = 0;
  for (const row of playAgg) { bySlug[row._id] = row.plays; plays += row.plays; seconds += row.seconds; }

  return send(res, 200, {
    user: publicUser(user),
    isMe,
    isFollowing: !!isFollowing,
    stats: { followers, following: followingCount, plays, seconds, bySlug },
    playlists: playlists.map(clientPlaylist),
    favourites: isMe && Array.isArray(user.favourites) ? user.favourites : [],
  });
});
