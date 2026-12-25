// GET  /api/user?username= — a public profile: identity, stats, public playlists.
// POST /api/user { action: 'follow', username } — toggle following (sign-in required)
import { ObjectId, db, send, body, handler, currentUser, publicUser, clientPlaylist, notify, cacheable, OFFICIAL_AVATAR } from './_db.js';

export default handler(async (req, res) => {
  const d = await db();
  const me = await currentUser(req);
  const url = new URL(req.url, 'http://x');

  if (req.method === 'POST') {
    const b = body(req);
    if (b.action === 'profile') {
      if (!me) return send(res, 401, { error: 'Sign in first' });
      const patch = {};
      if (typeof b.name === 'string') {
        const name = b.name.trim().slice(0, 40);
        if (!name) return send(res, 400, { error: 'Name can’t be empty' });
        patch.name = name;
      }
      if (b.avatar !== undefined) {
        const avatar = Number(b.avatar);
        const isOfficial = publicUser(me).isOfficial;
        if (isOfficial) {
          patch.avatar = OFFICIAL_AVATAR; // the rhino is the official face, always
        } else {
          if (!Number.isInteger(avatar) || avatar < 0 || avatar >= OFFICIAL_AVATAR) {
            return send(res, 400, { error: 'That artwork is reserved' });
          }
          patch.avatar = avatar;
        }
      }
      if (!Object.keys(patch).length) return send(res, 400, { error: 'Nothing to change' });
      await d.collection('users').updateOne({ _id: me._id }, { $set: patch });
      const fresh = await d.collection('users').findOne({ _id: me._id });
      return send(res, 200, { user: publicUser(fresh) });
    }
    if (b.action !== 'follow') return send(res, 400, { error: 'Unknown action' });
    if (!me) return send(res, 401, { error: 'Sign in first' });
    const target = await d.collection('users').findOne({ username: String(b.username || '').toLowerCase() });
    if (!target) return send(res, 404, { error: 'No such user' });
    if (String(target._id) === String(me._id)) return send(res, 400, { error: 'That’s you' });
    const follows = d.collection('follows');
    const existing = await follows.findOne({ follower: me._id, followee: target._id });
    let following;
    if (existing) { await follows.deleteOne({ _id: existing._id }); following = false; }
    else {
      await follows.insertOne({ follower: me._id, followee: target._id, ts: new Date() });
      following = true;
      await notify(d, target._id, 'follow', me.username);
    }
    const followers = await follows.countDocuments({ followee: target._id });
    return send(res, 200, { following, followers });
  }

  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });

  const username = String(url.searchParams.get('username') || '').toLowerCase();
  const user = await d.collection('users').findOne({ username });
  if (!user) return send(res, 404, { error: 'No such user' });

  const isMe = !!me && String(me._id) === String(user._id);
  const follows = d.collection('follows');
  const [followers, followingCount, isFollowing, playlists, playAgg, followerDocs, followingDocs, listenLeaders] = await Promise.all([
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
    follows.find({ followee: user._id }).sort({ ts: -1 }).limit(100).toArray(),
    follows.find({ follower: user._id }).sort({ ts: -1 }).limit(100).toArray(),
    // all-time listening leaders, only to answer "is this profile one of them?"
    d.collection('plays').aggregate([
      { $match: { userId: { $type: 'objectId' }, seconds: { $gte: 10 } } },
      { $group: { _id: '$userId', plays: { $sum: 1 } } },
      { $sort: { plays: -1 } },
      { $limit: 10 },
    ]).toArray(),
  ]);

  const bySlug = {};
  let plays = 0, seconds = 0;
  for (const row of playAgg) { bySlug[row._id] = row.plays; plays += row.plays; seconds += row.seconds; }

  // who follows them and who they follow — public, like the counts
  const peopleIds = [...new Set([
    ...followerDocs.map((f) => String(f.follower)),
    ...followingDocs.map((f) => String(f.followee)),
  ])].filter((id) => /^[0-9a-fA-F]{24}$/.test(id)).map((id) => new ObjectId(id));
  const people = peopleIds.length ? await d.collection('users').find({ _id: { $in: peopleIds } }).toArray() : [];
  const personById = new Map(people.map((u) => [String(u._id), publicUser(u)]));
  const followersList = followerDocs.map((f) => personById.get(String(f.follower))).filter(Boolean);
  const followingList = followingDocs.map((f) => personById.get(String(f.followee))).filter(Boolean);

  // small earned marks; the founder one is the loud one, the rest stay quiet
  const badges = [];
  const identity = publicUser(user);
  if (identity.isOfficial) badges.push({ id: 'founder', label: 'Founder' });
  if (listenLeaders.some((r) => String(r._id) === String(user._id))) badges.push({ id: 'listener', label: 'Top listener' });
  if (playlists.filter((p) => p.visibility !== 'private').length >= 5) badges.push({ id: 'maker', label: 'Playlist maker' });
  if (Array.isArray(user.favourites) && user.favourites.length >= 25) badges.push({ id: 'collector', label: 'Collector' });

  // anonymous profile reads are identical for everyone — let them ride the edge cache
  if (!req.headers.cookie) cacheable(res, 30);

  return send(res, 200, {
    user: identity,
    badges,
    isMe,
    isFollowing: !!isFollowing,
    stats: { followers, following: followingCount, plays, seconds, bySlug },
    followersList,
    followingList,
    playlists: playlists.map(clientPlaylist),
    favourites: isMe && Array.isArray(user.favourites) ? user.favourites : [],
  });
});
