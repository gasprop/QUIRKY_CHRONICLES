// One shared playlist by its server id.
// GET  /api/playlist?id=            — the public view (owner, songs, counters)
// POST /api/playlist { action:'view'|'like'|'copy', id }
import crypto from 'node:crypto';
import { ObjectId, db, send, body, handler, currentUser, publicUser, notify, cacheable } from './_db.js';

async function load(d, id, meId) {
  let doc = null;
  try { doc = await d.collection('playlists').findOne({ _id: new ObjectId(String(id)) }); } catch { /* bad id */ }
  if (!doc) return null;
  const mine = !!meId && String(doc.ownerId) === String(meId);
  if (doc.visibility === 'private' && !mine) return null;
  const owner = await d.collection('users').findOne({ _id: doc.ownerId }, { projection: { passHash: 0, code: 0, favourites: 0, history: 0 } });
  // Only the owner learns who saved a copy — it is their playlist's story, not public data.
  let copiedBy = [];
  if (mine && owner) {
    const copies = await d.collection('playlists')
      .find({ originBy: owner.username }).sort({ updatedAt: -1 }).limit(50).toArray();
    const copyIds = [...new Set(copies.map((c) => String(c.ownerId)))]
      .filter((id) => /^[0-9a-fA-F]{24}$/.test(id)).map((id) => new ObjectId(id));
    if (copyIds.length) {
      const copiers = await d.collection('users').find({ _id: { $in: copyIds } }).toArray();
      const byId = new Map(copiers.map((u) => [String(u._id), publicUser(u)]));
      const seen = new Set();
      for (const c of copies) {
        const who = byId.get(String(c.ownerId));
        if (!who || seen.has(who.username)) continue;
        seen.add(who.username);
        copiedBy.push(who);
      }
    }
  }
  return {
    doc,
    view: {
      id: String(doc._id),
      name: doc.name,
      slugs: Array.isArray(doc.slugs) ? doc.slugs : [],
      cover: doc.cover || null,
      originBy: doc.originBy || null,
      likes: Array.isArray(doc.likes) ? doc.likes.length : 0,
      likedByMe: !!meId && (doc.likes || []).includes(String(meId)),
      views: doc.views || 0,
      copies: doc.copies || 0,
      createdAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
    },
    owner: owner ? publicUser(owner) : null,
    mine,
    copiedBy,
  };
}

export default handler(async (req, res) => {
  const d = await db();
  const me = await currentUser(req);
  const url = new URL(req.url, 'http://x');
  const col = d.collection('playlists');

  if (req.method === 'GET') {
    const found = await load(d, url.searchParams.get('id'), me?._id);
    if (!found) return send(res, 404, { error: 'That playlist isn’t public (or doesn’t exist)' });
    if (!req.headers.cookie) cacheable(res, 20);
    return send(res, 200, {
      playlist: found.view, owner: found.owner, mine: found.mine,
      ...(found.mine ? { copiedBy: found.copiedBy } : {}),
    });
  }

  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  const b = body(req);
  const id = String(b.id || '');
  let _id;
  try { _id = new ObjectId(id); } catch { return send(res, 400, { error: 'Bad playlist id' }); }
  const doc = await col.findOne({ _id });
  if (!doc) return send(res, 404, { error: 'No such playlist' });

  if (b.action === 'view') {
    const views = (doc.views || 0) + 1;
    await col.updateOne({ _id }, { $set: { views } });
    return send(res, 200, { views });
  }

  if (b.action === 'like') {
    if (!me) return send(res, 401, { error: 'Sign in first' });
    if (doc.visibility === 'private' && String(doc.ownerId) !== String(me._id)) return send(res, 404, { error: 'No such playlist' });
    const mine = String(me._id);
    const likes = Array.isArray(doc.likes) ? doc.likes : [];
    const has = likes.includes(mine);
    const next = has ? likes.filter((x) => x !== mine) : [...likes, mine];
    await col.updateOne({ _id }, { $set: { likes: next, updatedAt: new Date() } });
    if (!has) await notify(d, doc.ownerId, 'like', me.username, String(doc._id));
    return send(res, 200, { likes: next.length, liked: !has });
  }

  if (b.action === 'copy') {
    if (!me) return send(res, 401, { error: 'Sign in first' });
    const mine = String(doc.ownerId) === String(me._id);
    if (doc.visibility === 'private' && !mine) return send(res, 404, { error: 'No such playlist' });
    const ownerDoc = await d.collection('users').findOne({ _id: doc.ownerId }, { projection: { username: 1 } });
    const now = new Date();
    const mineCount = await col.countDocuments({ ownerId: me._id });
    const copy = {
      ownerId: me._id,
      clientId: `c${crypto.randomBytes(6).toString('hex')}`,
      ord: mineCount,
      name: doc.name,
      slugs: Array.isArray(doc.slugs) ? [...doc.slugs] : [],
      cover: doc.cover,
      visibility: 'public',
      originBy: ownerDoc?.username || null,
      likes: [], views: 0, copies: 0,
      createdAt: now, updatedAt: now,
    };
    const { insertedId } = await col.insertOne(copy);
    await col.updateOne({ _id }, { $inc: { copies: 1 } });
    await notify(d, doc.ownerId, 'copy', me.username, String(doc._id));
    return send(res, 200, {
      playlist: {
        id: copy.clientId, serverId: String(insertedId), name: copy.name, slugs: copy.slugs,
        cover: copy.cover, visibility: copy.visibility, originBy: copy.originBy,
        likes: 0, views: 0, copies: 0, updatedAt: now.getTime(),
      },
    });
  }

  return send(res, 400, { error: 'Unknown action' });
});
