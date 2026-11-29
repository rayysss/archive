import crypto from 'node:crypto';
import session from 'express-session';
import { pool } from '../config/database.js';
import { config } from '../config/index.js';

const DEFAULT_TTL = 7 * 24 * 60 * 60 * 1000;

export const SESSION_COOKIE_NAME = 'ocean.sid';

export const sessionCookieOptions = Object.freeze({
  httpOnly: true,
  sameSite: 'lax',
  secure: config.cookieSecure,
  path: '/',
  maxAge: DEFAULT_TTL,
});

export const sessionCookieClearOptions = Object.freeze({
  httpOnly: true,
  sameSite: 'lax',
  secure: config.cookieSecure,
  path: '/',
});

export class MySQLSessionStore extends session.Store {
  constructor() {
    super();
    this.cleanupTimer = setInterval(() => {
      pool.query('DELETE FROM sessions WHERE expires < ?', [Date.now()]).catch(() => {});
    }, 60 * 60 * 1000);
    this.cleanupTimer.unref?.();
  }

  get(sid, callback) {
    pool
      .query('SELECT data FROM sessions WHERE session_id = ? AND expires > ? LIMIT 1', [sid, Date.now()])
      .then(([rows]) => {
        if (!rows.length) {
          callback(null, null);
          return;
        }

        try {
          callback(null, JSON.parse(rows[0].data));
        } catch {
          callback(null, null);
        }
      })
      .catch((error) => callback(error));
  }

  set(sid, sess, callback) {
    const expires = sess.cookie?.expires
      ? new Date(sess.cookie.expires).getTime()
      : Date.now() + DEFAULT_TTL;

    pool
      .query(
        `INSERT INTO sessions (session_id, expires, data) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE expires = VALUES(expires), data = VALUES(data)`,
        [sid, expires, JSON.stringify(sess)]
      )
      .then(() => callback(null))
      .catch((error) => callback(error));
  }

  destroy(sid, callback) {
    pool
      .query('DELETE FROM sessions WHERE session_id = ?', [sid])
      .then(() => callback(null))
      .catch((error) => callback(error));
  }

  touch(sid, sess, callback) {
    const expires = sess.cookie?.expires
      ? new Date(sess.cookie.expires).getTime()
      : Date.now() + DEFAULT_TTL;

    pool
      .query('UPDATE sessions SET expires = ? WHERE session_id = ?', [expires, sid])
      .then(() => callback(null))
      .catch((error) => callback(error));
  }
}

export function createSessionMiddleware() {
  return session({
    name: SESSION_COOKIE_NAME,
    secret: config.sessionSecret,
    store: new MySQLSessionStore(),
    resave: false,
    saveUninitialized: true,
    rolling: true,
    cookie: { ...sessionCookieOptions },
  });
}

export function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });
}

/**
 * Memutar ID sesi setelah login sukses, tetapi mempertahankan sesi admin
 * dan flash yang mungkin aktif di browser yang sama.
 */
export async function startUserSession(req, userId) {
  const isAdmin = Boolean(req.session?.isAdmin);
  const adminAt = req.session?.adminAt;
  const returnTo = req.session?.returnTo;
  const pendingFlash = Array.isArray(req.session?.flash) ? req.session.flash : [];

  await regenerateSession(req);

  req.session.userId = userId;
  // Token CSRF baru agar respons JSON login/registrasi bisa langsung
  // dipakai tanpa memuat ulang halaman.
  req.session.csrfToken = crypto.randomBytes(24).toString('hex');

  if (returnTo) {
    req.session.returnTo = returnTo;
  }

  if (pendingFlash.length > 0) {
    req.session.flash = pendingFlash;
  }

  if (isAdmin) {
    req.session.isAdmin = true;
    req.session.adminAt = adminAt;
  }

  return returnTo || '/menu';
}