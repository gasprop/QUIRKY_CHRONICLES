// The signed-in listener's own library: playlists, favourites, listening history.
// GET  -> the library as stored
// PUT  -> reconcile the sent library with the stored one (social counters on each
//         playlist document — likes, views, copies — are preserved server-side)
import { db, send, body, handler, currentUser, clientPlaylist } from './_db.js';

const strList = (v, maxItems, maxLen) =>
  (Array.isArray(v) ? v : [])
    .filter((x) => typeof x === 'string')
    .map((x) => x.slice(0, maxLen))
    .slice(0, maxItems);

/** A deleted playlist, kept so it can be brought back: a name and a handful of slugs. */
const TRASH_LIMIT = 100;
const trashEntry = (p) => ({
  id: String(p.id || '').slice(0, 40),
  name: String(p.name || 'Playlist').trim().slice(0, 60) || 'Playlist',
  slugs: strList(p.slugs, 1000, 160),
  cover: typeof p.cover === 'string' ? p.cover.slice(0, 60) : undefined,
  visibility: p.visibility === 'private' ? 'private' : 'public',
  deletedAt: Number.isFinite(p.deletedAt) && p.deletedAt > 0 ? Math.floor(p.deletedAt) : Date.now(),
});

async function loadLibrary(d, userId) {
  const playlists = await d.collection('playlists')
    .find({ ownerId: userId }).sort({ ord: 1, createdAt: 1 }).toArray();
  const user = await d.collection('users').findOne({ _id: userId }, { projection: { favourites: 1, history: 1, trash: 1 } });
  return {
    playlists: playlists.map(clientPlaylist),
    favourites: Array.isArray(user?.favourites) ? user.favourites : [],
    history: Array.isArray(user?.history) ? user.history : [],
    trash: Array.isArray(user?.trash) ? user.trash : [],
  };
}

export default handler(async (req, res) => {
  const me = await currentUser(req);
  if (!me) return send(res, 401, { error: 'Sign in first' });
  const d = await db();

  if (req.method === 'GET') {
    return send(res, 200, await loadLibrary(d, me._id));
  }

  if (req.method !== 'PUT') return send(res, 405, { error: 'Method not allowed' });

  const b = body(req);
  const sent = (Array.isArray(b.playlists) ? b.playlists : []).slice(0, 200);
  const clean = sent.map((p, i) => ({
    clientId: String(p.id || '').slice(0, 40),
    ord: i,
    name: String(p.name || 'My playlist').trim().slice(0, 60) || 'My playlist',
    slugs: strList(p.slugs, 1000, 160),
    cover: typeof p.cover === 'string' ? p.cover.slice(0, 60) : undefined,
    pinnedAt: Number.isFinite(p.pinnedAt) && p.pinnedAt > 0 ? Math.floor(p.pinnedAt) : undefined,
    originBy: typeof p.originBy === 'string' && p.originBy ? p.originBy.slice(0, 40) : null,
    visibility: p.visibility === 'private' ? 'private' : 'public',
  })).filter((p) => p.clientId);

  const col = d.collection('playlists');
  const now = new Date();
  const keepIds = new Set();
  for (const p of clean) {
    keepIds.add(p.clientId);
    const existing = await col.findOne({ ownerId: me._id, clientId: p.clientId });
    if (existing) {
      // The pin travels with the library so it follows the listener from phone to laptop.
      // Unpinned means the field goes away rather than being left behind as a stale timestamp.
      const $set = { name: p.name, slugs: p.slugs, cover: p.cover, originBy: p.originBy, visibility: p.visibility, ord: p.ord, updatedAt: now };
      if (p.pinnedAt) $set.pinnedAt = p.pinnedAt;
      const $unset = p.pinnedAt ? {} : { pinnedAt: '' };
      await col.updateOne({ _id: existing._id }, { $set, $unset });
    } else {
      await col.insertOne({
        ownerId: me._id, clientId: p.clientId, ord: p.ord, name: p.name, slugs: p.slugs,
        cover: p.cover, pinnedAt: p.pinnedAt, visibility: p.visibility, originBy: p.originBy,
        likes: [], views: 0, copies: 0, createdAt: now, updatedAt: now,
      });
    }
  }
  // playlists deleted on the device leave the server too (copies someone else made keep their own documents)
  await col.deleteMany({ ownerId: me._id, clientId: { $nin: [...keepIds] } });

  // The trash is the account's record of what it deleted: kept whole (name, songs, cover) so a
  // playlist can come back, and used by the client as the tombstone that stops a stale copy of
  // a deleted playlist from being restored by the next pull.
  const trash = (Array.isArray(b.trash) ? b.trash : []).slice(0, TRASH_LIMIT).map(trashEntry).filter((t) => t.id);

  /* A favourite now carries the day it was given. The list itself stays a plain array of
     slugs, so every existing query over it keeps working; the dates sit beside it in a
     map that is only ever read by the "who liked this" list. A like made before this
     existed simply has no date, and reads as "earlier". */
  const before = await d.collection('users').findOne({ _id: me._id }, { projection: { favourites: 1 } });
  const had = new Set(Array.isArray(before?.favourites) ? before.favourites : []);
  const favourites = strList(b.favourites, 5000, 160);
  const now = new Date();
  const $set = {
    favourites,
    history: strList(b.history, 60, 160),
    trash,
  };
  const $unset = {};
  for (const slug of favourites) {
    if (!had.has(slug)) $set[`likedAt.${slug}`] = now;
  }
  for (const slug of had) {
    if (!favourites.includes(slug)) $unset[`likedAt.${slug}`] = '';
  }

  await d.collection('users').updateOne({ _id: me._id }, { $set, ...(Object.keys($unset).length ? { $unset } : {}) });

  return send(res, 200, await loadLibrary(d, me._id));
});
