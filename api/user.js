// GET  /api/user?username= — a public profile: identity, stats, public playlists.
// POST /api/user { action: 'follow', username } — toggle following (sign-in required)
import { ObjectId, db, send, body, handler, currentUser, publicUser, clientPlaylist, notify, cacheable, OFFICIAL_AVATAR, badgesFor } from './_db.js';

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
      if (b.hideLikes !== undefined) patch.hideLikes = !!b.hideLikes;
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
  const [followers, followingCount, isFollowing, followsMe, playlists, playAgg, followerDocs, followingDocs, dayRows] = await Promise.all([
    follows.countDocuments({ followee: user._id }),
    follows.countDocuments({ follower: user._id }),
    me ? follows.findOne({ follower: me._id, followee: user._id }) : null,
    me ? follows.findOne({ follower: user._id, followee: me._id }) : null,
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
    // a streak is days in a row with a real listen, counted in UTC so it is the same
    // number for everyone looking at the profile
    d.collection('plays').aggregate([
      { $match: { userId: user._id, seconds: { $gte: 10 } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$ts', timezone: 'UTC' } } } },
      { $sort: { _id: -1 } },
      { $limit: 400 },
    ]).toArray(),
  ]);

  const streak = streakOf(dayRows.map((r) => r._id));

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

  // small earned marks from the shared rulebook; the founder one is the loud one
  const identity = publicUser(user);
  const badges = (await badgesFor(d, [user])).get(String(user._id)) ?? [];

  // anonymous profile reads are identical for everyone — let them ride the edge cache
  if (!req.headers.cookie) cacheable(res, 30);

  return send(res, 200, {
    user: identity,
    badges,
    isMe,
    isFollowing: !!isFollowing,
    followsMe: !!followsMe,
    streak,
    ...(isMe ? { hideLikes: !!user.hideLikes } : {}),
    stats: { followers, following: followingCount, plays, seconds, bySlug },
    followersList,
    followingList,
    playlists: playlists.map(clientPlaylist),
    favourites: isMe && Array.isArray(user.favourites) ? user.favourites : [],
  });
});

/**
 * The run of days ending today, or yesterday if today has not been listened to yet.
 * A day counts once it has a listen of ten seconds or more, the same floor the
 * leaderboards use.
 */
function streakOf(days) {
  if (!days.length) return { days: 0, today: false };
  const have = new Set(days);
  const day = (offset) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - offset);
    return d.toISOString().slice(0, 10);
  };
  const today = have.has(day(0));
  let run = 0;
  for (let i = today ? 0 : 1; i < 400; i += 1) {
    if (!have.has(day(i))) break;
    run += 1;
  }
  return { days: run, today };
}
