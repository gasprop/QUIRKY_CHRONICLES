// Sign-up, password login, code login, logout and code regeneration.
// POST /api/auth { action: 'signup'|'login'|'code'|'logout'|'regenerate', ... }
// GET  /api/auth -> { user } for the current session (null when signed out)
import {
  db, send, body, handler, hashPassword, verifyPassword, makeCode, normalizeCode, formatCode,
  setSession, clearSession, currentUser, rateLimited, clientIp, publicUser,
} from './_db.js';

const USERNAME_RE = /^[a-z0-9_]{3,24}$/;

export default handler(async (req, res) => {
  const d = await db();
  const users = d.collection('users');

  if (req.method === 'GET') {
    const me = await currentUser(req);
    return send(res, 200, { user: me ? publicUser(me) : null });
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });

  const b = body(req);
  const ip = clientIp(req);

  if (b.action === 'logout') {
    clearSession(res);
    return send(res, 200, { ok: true });
  }

  if (b.action === 'signup') {
    const name = String(b.name || '').trim().slice(0, 40);
    const username = String(b.username || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (!name) return send(res, 400, { error: 'Tell us your name' });
    if (!USERNAME_RE.test(username)) return send(res, 400, { error: 'Username needs 3–24 letters, numbers or _' });
    if (password.length < 8 || password.length > 64) return send(res, 400, { error: 'Password must be 8–64 characters' });
    if (await rateLimited(`signup:${ip}`)) return send(res, 429, { error: 'Too many tries — wait a little' });
    if (await users.findOne({ username })) return send(res, 409, { error: 'That username is taken' });
    let code = makeCode();
    while (await users.findOne({ code })) code = makeCode(); // vanishingly unlikely, but codes are login keys
    const doc = {
      name, username, passHash: hashPassword(password), code,
      favourites: [], history: [], createdAt: new Date(),
    };
    const { insertedId } = await users.insertOne(doc);
    setSession(req, res, insertedId);
    return send(res, 200, { user: publicUser({ ...doc, _id: insertedId }), code });
  }

  if (b.action === 'login') {
    const username = String(b.username || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (await rateLimited(`login:${ip}:${username}`)) return send(res, 429, { error: 'Too many tries — wait a little' });
    const user = username ? await users.findOne({ username }) : null;
    if (!user || !verifyPassword(password, user.passHash)) return send(res, 401, { error: 'Wrong username or password' });
    setSession(req, res, user._id);
    return send(res, 200, { user: publicUser(user) });
  }

  if (b.action === 'code') {
    const raw = normalizeCode(b.code);
    if (raw.length !== 8) return send(res, 400, { error: 'Codes have 8 characters' });
    if (await rateLimited(`code:${ip}`)) return send(res, 429, { error: 'Too many tries — wait a little' });
    const user = await users.findOne({ code: formatCode(raw) });
    if (!user) return send(res, 401, { error: 'That code doesn’t match anyone' });
    setSession(req, res, user._id);
    return send(res, 200, { user: publicUser(user) });
  }

  if (b.action === 'regenerate') {
    const me = await currentUser(req);
    if (!me) return send(res, 401, { error: 'Sign in first' });
    let code = makeCode();
    while (await users.findOne({ code })) code = makeCode();
    await users.updateOne({ _id: me._id }, { $set: { code } });
    return send(res, 200, { code });
  }

  return send(res, 400, { error: 'Unknown action' });
});
