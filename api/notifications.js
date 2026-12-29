// Notes left in an account: follows, playlist likes, saves-a-copy.
// GET  -> { items, unread } (sign-in required)
// POST { action: 'read' } -> mark everything read
import { db, send, body, handler, currentUser, avatarFor } from './_db.js';

export default handler(async (req, res) => {
  const me = await currentUser(req);
  if (!me) return send(res, 401, { error: 'Sign in first' });
  const d = await db();
  const col = d.collection('notifications');

  if (req.method === 'POST') {
    const b = body(req);
    if (b.action === 'read') {
      await col.updateMany({ userId: me._id, read: false }, { $set: { read: true } });
      return send(res, 200, { ok: true });
    }
    return send(res, 400, { error: 'Unknown action' });
  }

  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
  const [items, unread] = await Promise.all([
    col.find({ userId: me._id }).sort({ ts: -1 }).limit(30).toArray(),
    col.countDocuments({ userId: me._id, read: false }),
  ]);
  const actors = [...new Set(items.map((n) => n.actor))];
  const people = await d.collection('users').find({ username: { $in: actors } }).toArray();
  const avatarByName = new Map(people.map((u) => [u.username, avatarFor(u)]));
  return send(res, 200, {
    unread,
    items: items.map((n) => ({
      type: n.type, actor: n.actor, avatar: avatarByName.get(n.actor) ?? 0, refId: n.refId || null,
      read: !!n.read, ts: n.ts ? new Date(n.ts).toISOString() : null,
    })),
  });
});
