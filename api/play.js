// Listening records and song like counts.
// POST /api/play { slug, seconds } — record seconds listened (sign-in optional)
// GET  /api/play?slugs=a,b,c     — likes ({ counts }) and all-time views ({ views }) per song
import { db, send, body, handler, currentUser } from './_db.js';

export default handler(async (req, res) => {
  const d = await db();

  if (req.method === 'GET') {
    const url = new URL(req.url, 'http://x');
    const slugs = String(url.searchParams.get('slugs') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 50);
    if (!slugs.length) return send(res, 200, { counts: {}, views: {} });
    const [favRows, viewRows] = await Promise.all([
      d.collection('users').aggregate([
        { $unwind: { path: '$favourites', preserveNullAndEmptyArrays: false } },
        { $match: { favourites: { $in: slugs } } },
        { $group: { _id: '$favourites', n: { $sum: 1 } } },
      ]).toArray(),
      // views = plays, guests included; same 10-second floor the leaderboards use
      d.collection('plays').aggregate([
        { $match: { slug: { $in: slugs }, seconds: { $gte: 10 } } },
        { $group: { _id: '$slug', n: { $sum: 1 } } },
      ]).toArray(),
    ]);
    const counts = {};
    for (const r of favRows) counts[r._id] = r.n;
    const views = {};
    for (const r of viewRows) views[r._id] = r.n;
    return send(res, 200, { counts, views });
  }

  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  const b = body(req);
  const slug = String(b.slug || '').slice(0, 160);
  const seconds = Math.max(0, Math.min(7200, Math.round(Number(b.seconds) || 0)));
  if (!slug || !seconds) return send(res, 200, { ok: true });
  const me = await currentUser(req);
  await d.collection('plays').insertOne({ slug, userId: me?._id || null, seconds, ts: new Date() });
  return send(res, 200, { ok: true });
});
