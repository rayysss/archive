import crypto from 'node:crypto';
import { one, execute } from '../config/database.js';
import {
  formatDate,
  formatDateTime,
  formatTime,
  timeAgo,
  initials,
  greeting,
  statusLabel,
  matchLabel,
  quizScoreTone,
  formatFileSize,
} from '../utils/format.js';
import { config, PRODI_OPTIONS, semesterOptions } from '../config/index.js';
import { isAdmin } from './auth.js';

function safeEqual(left, right) {
  const a = Buffer.from(String(left ?? ''));
  const b = Buffer.from(String(right ?? ''));

  if (a.length !== b.length) {
    return false;
  }

  return crypto.timingSafeEqual(a, b);
}

export async function contextMiddleware(req, res, next) {
  try {
    // Halaman dinamis tidak disimpan di cache agar tombol Back tidak
    // menampilkan halaman terautentikasi setelah logout.
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.set('Pragma', 'no-cache');

    if (!req.session.csrfToken) {
      req.session.csrfToken = crypto.randomBytes(24).toString('hex');
    }

    const flashMessages = Array.isArray(req.session.flash) ? req.session.flash : [];
    delete req.session.flash;

    req.flash = (type, message) => {
      if (!Array.isArray(req.session.flash)) {
        req.session.flash = [];
      }
      req.session.flash.push({ type, message });
    };

    // Isi locals lebih dulu agar halaman error tetap bisa dirender
    // walaupun query database di bawah gagal.
    res.locals.appName = 'OceanStudy';
    res.locals.pageTitle = 'OceanStudy';
    res.locals.currentYear = new Date().getFullYear();
    res.locals.currentUser = null;
    res.locals.currentPath = req.path;
    res.locals.csrfToken = req.session.csrfToken;
    res.locals.flash = flashMessages;
    res.locals.query = req.query;
    res.locals.isProduction = config.isProduction;
    res.locals.isAdmin = isAdmin(req);
    res.locals.isActive = (prefix) => {
      if (prefix === '/') {
        return req.path === '/';
      }
      return req.path === prefix || req.path.startsWith(`${prefix}/`);
    };
    res.locals.formatDate = formatDate;
    res.locals.formatDateTime = formatDateTime;
    res.locals.formatTime = formatTime;
    res.locals.timeAgo = timeAgo;
    res.locals.initials = initials;
    res.locals.greeting = greeting;
    res.locals.statusLabel = statusLabel;
    res.locals.matchLabel = matchLabel;
    res.locals.quizScoreTone = quizScoreTone;
    res.locals.formatFileSize = formatFileSize;
    res.locals.quizLevels = config.quiz.levels;
    res.locals.quizTypes = config.quiz.types;
    res.locals.quizCounts = config.quiz.counts;
    res.locals.prodiOptions = PRODI_OPTIONS;
    res.locals.semesterOptions = semesterOptions;

    req.currentUser = null;

    if (req.session.userId) {
      const currentUser = await one(
        `SELECT id, name, faculty, major, semester, is_guest, last_active_at, created_at
           FROM users WHERE id = ? LIMIT 1`,
        [req.session.userId]
      );

      if (!currentUser) {
        delete req.session.userId;
      } else {
        req.currentUser = currentUser;
        res.locals.currentUser = currentUser;

        await execute(
          `UPDATE users SET last_active_at = NOW()
            WHERE id = ? AND last_active_at < NOW() - INTERVAL 2 MINUTE`,
          [currentUser.id]
        );
      }
    }

    next();
  } catch (error) {
    next(error);
  }
}

export function requirePageUser(req, res, next) {
  if (!req.currentUser && !res.locals.currentUser) {
    req.session.returnTo = req.originalUrl;
    res.redirect('/');
    return;
  }

  next();
}

export function requireApiUser(req, res, next) {
  if (!res.locals.currentUser) {
    res.status(401).json({ error: 'Silakan isi identitas terlebih dahulu.' });
    return;
  }

  next();
}

export function verifyCsrf(req, res, next) {
  const token = req.get('x-csrf-token') || req.body?._token || '';
  const expected = req.session.csrfToken || '';

  if (!token || !expected || !safeEqual(token, expected)) {
    res.status(403).json({ error: 'Sesi formulir kedaluwarsa. Muat ulang halaman lalu coba lagi.' });
    return;
  }

  next();
}

export function apiNotFound(req, res) {
  res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
}
