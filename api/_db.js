// Shared backend helpers for the account system: MongoDB access, password hashing,
// signed session cookies, login codes and rate limiting. Vercel ignores files
// starting with "_" in /api, so this module is never exposed as an endpoint.
import crypto from 'node:crypto';
import { MongoClient, ObjectId } from 'mongodb';

const COLLECTIONS = ['users', 'playlists', 'follows', 'plays', 'attempts'];

let connecting = null;
async function db() {
  if (!connecting) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI is not set');
    const client = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 });
    connecting = client.connect().then((c) => {
      const d = c.db();
      // Indexes settle in the background; awaiting them taxed every cold start.
      Promise.all([
        d.collection('users').createIndex({ username: 1 }, { unique: true }),
        d.collection('users').createIndex({ code: 1 }, { unique: true, sparse: true }),
        d.collection('playlists').createIndex({ ownerId: 1, clientId: 1 }, { unique: true }),
        d.collection('playlists').createIndex({ visibility: 1, updatedAt: -1 }),
        d.collection('follows').createIndex({ follower: 1, followee: 1 }, { unique: true }),
        d.collection('plays').createIndex({ slug: 1, ts: -1 }),
        d.collection('plays').createIndex({ userId: 1, ts: -1 }),
        d.collection('plays').createIndex({ ts: -1 }),
        d.collection('playlists').createIndex({ originBy: 1, updatedAt: -1 }),
        d.collection('playlists').createIndex({ slugs: 1, visibility: 1 }),
        d.collection('presence').createIndex({ userId: 1 }, { unique: true }),
        d.collection('presence').createIndex({ slug: 1, ts: -1 }),
      ]).catch((e) => console.error('index setup', e));
      return d;
    });
  }
  return connecting;
}

// ---------- responses & bodies ----------

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}

function body(req) {
  const b = req.body;
  if (b == null) return {};
  if (typeof b === 'string') { try { return JSON.parse(b); } catch { return {}; } }
  return b;
}

/** Wrap a handler so a thrown error becomes a clean 500 instead of a crash page. */
function handler(fn) {
  return async (req, res) => {
    try { await fn(req, res); }
    catch (e) { console.error('api error', req.url, e); if (!res.writableEnded) send(res, 500, { error: 'Something went wrong' }); }
  };
}

// ---------- passwords (scrypt, per-user salt) ----------

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  try {
    const [scheme, salt, hash] = String(stored || '').split(':');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const candidate = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  } catch { return false; }
}

// ---------- login codes: exactly 8 characters, shown as XXX-XXXXX ----------

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no easily-confused 0/O/1/I

function makeCode() {
  let raw = '';
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) raw += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return `${raw.slice(0, 3)}-${raw.slice(3)}`;
}

const normalizeCode = (input) => String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const formatCode = (raw8) => (raw8.length === 8 ? `${raw8.slice(0, 3)}-${raw8.slice(3)}` : raw8);

// ---------- signed session cookie ----------

const COOKIE = 'qc_session';
const secret = () => process.env.AUTH_SECRET || 'quirky-chronicles-dev-secret';

function signToken(uid) {
  const exp = Date.now() + 30 * 24 * 3600 * 1000;
  const payload = Buffer.from(JSON.stringify({ uid: String(uid), exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  try {
    const [payload, sig] = String(token || '').split('.');
    if (!payload || !sig) return null;
    const expected = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
    const a = Buffer.from(sig), b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!data.uid || !data.exp || Date.now() > data.exp) return null;
    return String(data.uid);
  } catch { return null; }
}

function cookieValue(req) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, v] = part.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v || '');
  }
  return null;
}

function setSession(req, res, uid) {
  const secure = req.headers['x-forwarded-proto'] === 'https' || process.env.VERCEL_ENV === 'production';
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(signToken(uid))}; HttpOnly; Path=/; Max-Age=2592000; SameSite=Lax${secure ? '; Secure' : ''}`);
}

function clearSession(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`);
}

/** The signed-in user document, or null for a guest. Never throws. */
async function currentUser(req) {
  const uid = verifyToken(cookieValue(req));
  if (!uid) return null;
  try {
    const d = await db();
    return await d.collection('users').findOne({ _id: new ObjectId(uid) });
  } catch { return null; }
}

// ---------- rate limiting (Mongo-backed, survives cold starts) ----------

async function rateLimited(key, limit = 12, windowMs = 15 * 60 * 1000) {
  const d = await db();
  const col = d.collection('attempts');
  const now = new Date();
  const doc = await col.findOne({ _id: key });
  if (!doc || new Date(doc.resetAt) <= now) {
    await col.updateOne({ _id: key }, { $set: { count: 1, resetAt: new Date(now.getTime() + windowMs) } }, { upsert: true });
    return false;
  }
  if (doc.count >= limit) return true;
  await col.updateOne({ _id: key }, { $inc: { count: 1 } });
  return false;
}

const clientIp = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'local';

// ---------- shared shaping ----------

const officialUsername = () => String(process.env.OFFICIAL_USERNAME || '').trim().toLowerCase();

/** The rhinoceros (index 28) belongs to the official account alone. */
const OFFICIAL_AVATAR = 28;

/** Must match avatarIndexFor in src/lib/account.ts (non-official names never land on the rhino). */
function avatarIndexFor(username) {
  const name = String(username || '').toLowerCase();
  if (officialUsername() && name === officialUsername()) return OFFICIAL_AVATAR;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 28;
}

/** The avatar a user actually shows: the rhino for the official account, their chosen artwork, else their derived one. */
function avatarFor(u) {
  const username = String(u.username || '');
  if (officialUsername() && username === officialUsername()) return OFFICIAL_AVATAR;
  const chosen = Number(u.avatar);
  return Number.isInteger(chosen) && chosen >= 0 && chosen < 28 ? chosen : avatarIndexFor(username);
}

function publicUser(u) {
  const username = String(u.username || '');
  return {
    username,
    name: u.name || username,
    isOfficial: !!officialUsername() && username === officialUsername(),
    avatar: avatarFor(u),
    createdAt: u.createdAt ? new Date(u.createdAt).toISOString() : null,
  };
}

/**
 * Earned marks for a batch of user docs. Two queries total, so rows can show them
 * without a request each: the public-playlist counts, and the all-time listening
 * leaders (the same top 10 the profile checks).
 */
const BADGE_SEATS = 10;

async function badgesFor(d, users) {
  const marks = new Map();
  if (!users.length) return marks;
  // three leaderboards, each its own top 10: nobody is marked for merely existing,
  // and the mark follows the ranking as it changes
  const [leaders, makers, collectors] = await Promise.all([
    d.collection('plays').aggregate([
      { $match: { userId: { $type: 'objectId' }, seconds: { $gte: 10 } } },
      { $group: { _id: '$userId', n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: BADGE_SEATS },
    ]).toArray(),
    d.collection('playlists').aggregate([
      { $match: { visibility: { $ne: 'private' } } },
      { $group: { _id: '$ownerId', n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: BADGE_SEATS },
    ]).toArray(),
    d.collection('users').aggregate([
      { $project: { n: { $size: { $ifNull: ['$favourites', []] } } } },
      { $match: { n: { $gt: 0 } } },
      { $sort: { n: -1 } },
      { $limit: BADGE_SEATS },
    ]).toArray(),
  ]);
  const leadersSet = new Set(leaders.map((r) => String(r._id)));
  const makersSet = new Set(makers.map((r) => String(r._id)));
  const collectorsSet = new Set(collectors.map((r) => String(r._id)));
  const official = officialUsername();
  for (const u of users) {
    const id = String(u._id);
    const out = [];
    if (official && u.username === official) out.push({ id: 'founder', label: 'Founder' });
    if (leadersSet.has(id)) out.push({ id: 'listener', label: 'Top listener' });
    if (makersSet.has(id)) out.push({ id: 'maker', label: 'Playlist maker' });
    if (collectorsSet.has(id)) out.push({ id: 'collector', label: 'Collector' });
    marks.set(id, out);
  }
  return marks;
}

/** Leave a note in someone's account (follow, like, save-a-copy). Never notes yourself. */
async function notify(d, recipientId, type, actorUsername, refId = null) {
  try {
    const actor = await d.collection('users').findOne({ username: actorUsername }, { projection: { _id: 1 } });
    if (!actor || String(actor._id) === String(recipientId)) return;
    await d.collection('notifications').insertOne({
      userId: recipientId, type, actor: actorUsername, refId, read: false, ts: new Date(),
    });
  } catch (e) { console.error('notify', e); }
}

/** How far back listening records show in feeds, in hours (default 7 days).
 *  Set LISTEN_WINDOW_HOURS on the server to change it. Records are never deleted —
 *  this only bounds what queries return, so widening it again brings older
 *  listens back, and all-time stats are computed outside it. */
function listenWindowHours() {
  const n = Number(process.env.LISTEN_WINDOW_HOURS);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 8760) : 168;
}

/** Short edge cache for public reads — the difference between instant and a cold wake. */
function cacheable(res, seconds = 30) {
  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=120`);
}

/** A playlist document in the shape the browser keeps locally, plus social counters. */
function clientPlaylist(doc) {
  return {
    id: doc.clientId,
    serverId: String(doc._id),
    name: doc.name,
    slugs: Array.isArray(doc.slugs) ? doc.slugs : [],
    cover: doc.cover || undefined,
    visibility: doc.visibility === 'private' ? 'private' : 'public',
    originBy: doc.originBy || null,
    likes: Array.isArray(doc.likes) ? doc.likes.length : 0,
    views: doc.views || 0,
    copies: doc.copies || 0,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).getTime() : undefined,
    pinnedAt: typeof doc.pinnedAt === 'number' ? doc.pinnedAt : undefined,
  };
}

export {
  ObjectId, COLLECTIONS, db, send, body, handler,
  hashPassword, verifyPassword, makeCode, normalizeCode, formatCode,
  signToken, verifyToken, setSession, clearSession, currentUser,
  rateLimited, clientIp, officialUsername, avatarIndexFor, avatarFor, OFFICIAL_AVATAR,
  publicUser, clientPlaylist, notify, cacheable, listenWindowHours, badgesFor,
};
