import session from 'express-session';
import { pool } from '../db.js';
import { config } from '../config.js';

const DEFAULT_TTL = 7 * 24 * 60 * 60 * 1000;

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
    name: 'ocean.sid',
    secret: config.sessionSecret,
    store: new MySQLSessionStore(),
    resave: false,
    saveUninitialized: true,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      maxAge: DEFAULT_TTL,
    },
  });
}