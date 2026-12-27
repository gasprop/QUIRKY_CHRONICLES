// What is happening around one song: who keeps it as a favourite, who is listening to it
// right now, and which public playlists carry it.
//
// GET  /api/song?slug=  -> { likes, likers: { count, people, hidden }, live: { count, people }, playlists: { count, items } }
// POST /api/song { slug }  -> a quiet heartbeat while the song plays, for "listening now"
//
// A heartbeat is one row per person, overwritten each time, so the collection cannot grow
// by time spent. Anything older than three heartbeats is treated as gone; there is no
// cleanup job and nothing to schedule.
import { db, send, body, handler, currentUser, publicUser, cacheable } from './_db.js';

/** The client sends one every 30 seconds; three missed beats means they have left. */
const LIVE_SECONDS = 150;
const MAX_LIKERS = 40;
const MAX_NEARBY = 12;
const MAX_LISTS = 12;

export default handler(async (req, res) => {
  const d = await db();

  if (req.method === 'POST') {
    const b = body(req);
    const slug = String(b.slug || '').slice(0, 160);
    if (!slug) return send(res, 200, { ok: true });
    const me = await currentUser(req);
    // guests are never shown, and someone listening privately never sends a beat at all
    if (!me) return send(res, 200, { ok: true, guest: true });
    await d.collection('presence').updateOne(
      { userId: me._id },
      { $set: { userId: me._id, slug, ts: new Date() } },
      { upsert: true },
    );
    return send(res, 200, { ok: true });
  }

  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });

  const slug = String(new URL(req.url, 'http://x').searchParams.get('slug') || '').slice(0, 160);
  if (!slug) return send(res, 400, { error: 'Which song?' });
  const me = await currentUser(req);

  const since = new Date(Date.now() - LIVE_SECONDS * 1000);
  const [likeTotal, likerDocs, listDocs, listTotal, beats] = await Promise.all([
    d.collection('users').countDocuments({ favourites: slug }),
    d.collection('users').find({ favourites: slug }).limit(300).toArray(),
    d.collection('playlists').find({ slugs: slug, visibility: { $ne: 'private' } })
      .sort({ likes: -1, updatedAt: -1 }).limit(MAX_LISTS).toArray(),
    d.collection('playlists').countDocuments({ slugs: slug, visibility: { $ne: 'private' } }),
    d.collection('presence').find({ slug, ts: { $gt: since } }).sort({ ts: -1 }).limit(MAX_NEARBY).toArray(),
  ]);

  /* who I follow, and who follows me — two small queries that turn a list of strangers
     into a list you can read: people you know first, and their mark if they know you */
  const [iFollow, followsMe] = me
    ? await Promise.all([
        d.collection('follows').find({ follower: me._id }, { projection: { followee: 1 } }).toArray(),
        d.collection('follows').find({ followee: me._id }, { projection: { follower: 1 } }).toArray(),
      ])
    : [[], []];
  const followingIds = new Set(iFollow.map((f) => String(f.followee)));
  const followerIds = new Set(followsMe.map((f) => String(f.follower)));

  const named = [];
  let hidden = 0;
  for (const u of likerDocs) {
    if (u.hideLikes) { hidden += 1; continue; }
    const at = u.likedAt && typeof u.likedAt === 'object' ? u.likedAt[slug] : null;
    const person = publicUser(u);
    named.push({
      ...person,
      at: at ? new Date(at).toISOString() : null,
      following: followingIds.has(String(u._id)),
      followsMe: followerIds.has(String(u._id)),
      you: !!me && String(me._id) === String(u._id),
    });
  }
  named.sort((a, b) => {
    if (a.following !== b.following) return a.following ? -1 : 1;
    if (a.followsMe !== b.followsMe) return a.followsMe ? -1 : 1;
    return (b.at ? Date.parse(b.at) : 0) - (a.at ? Date.parse(a.at) : 0);
  });

  const ownerIds = [...new Set(listDocs.map((p) => String(p.ownerId)))];
  const owners = ownerIds.length
    ? await d.collection('users').find({ _id: { $in: listDocs.map((p) => p.ownerId).filter(Boolean) } }).toArray()
    : [];
  const ownerById = new Map(owners.map((u) => [String(u._id), publicUser(u)]));

  const nearbyIds = beats.map((b) => b.userId).filter(Boolean);
  const nearbyDocs = nearbyIds.length
    ? await d.collection('users').find({ _id: { $in: nearbyIds } }).toArray()
    : [];
  const userById = new Map(nearbyDocs.map((u) => [String(u._id), u]));
  const nearby = beats
    .map((b) => userById.get(String(b.userId)))
    .filter((u) => u && (!me || String(u._id) !== String(me._id)))
    .map((u) => ({ ...publicUser(u), followsMe: followerIds.has(String(u._id)), following: followingIds.has(String(u._id)) }));

  // identical for every signed-out reader, so it can ride the edge cache
  if (!req.headers.cookie) cacheable(res, 20);

  return send(res, 200, {
    slug,
    likes: likeTotal,
    likers: { count: named.length, people: named.slice(0, MAX_LIKERS), hidden },
    live: { count: nearby.length, people: nearby },
    playlists: {
      count: listTotal,
      items: listDocs.map((p) => ({
        id: p.clientId,
        serverId: String(p._id),
        mine: !!me && String(p.ownerId) === String(me._id),
        name: p.name,
        cover: p.cover || null,
        songs: Array.isArray(p.slugs) ? p.slugs.length : 0,
        likes: Array.isArray(p.likes) ? p.likes.length : 0,
        owner: ownerById.get(String(p.ownerId)) || null,
      })),
    },
  });
});
