import crypto from 'node:crypto';
import { config } from '../config/index.js';
import { renderError } from '../utils/render.js';

const attempts = new Map();

function safeEqual(left, right) {
  const a = Buffer.from(String(left ?? ''));
  const b = Buffer.from(String(right ?? ''));

  if (a.length !== b.length) {
    return false;
  }

  return crypto.timingSafeEqual(a, b);
}

function rateKey(req) {
  return req.currentUser ? `user:${req.currentUser.id}` : `ip:${req.ip}`;
}

function cleanupAttempts() {
  const now = Date.now();
  for (const [key, entry] of attempts) {
    if (entry.resetAt <= now) {
      attempts.delete(key);
    }
  }
}

const cleanupTimer = setInterval(cleanupAttempts, 10 * 60_000);
cleanupTimer.unref?.();

export function createRateLimiter({ scope = 'default', windowMs = 60_000, max = 10, key = rateKey } = {}) {
  return (req, res, next) => {
    const now = Date.now();
    // Setiap limiter memakai namespace sendiri agar kuota satu endpoint
    // tidak mengurangi kuota endpoint lain dari IP yang sama.
    const bucketKey = `${scope}:${key(req)}`;
    const entry = attempts.get(bucketKey);

    if (!entry || entry.resetAt <= now) {
      attempts.set(bucketKey, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    entry.count += 1;

    if (entry.count <= max) {
      next();
      return;
    }

    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    res.set('Retry-After', String(retryAfter));

    if (req.originalUrl.startsWith('/api/')) {
      res.status(429).json({ error: `Terlalu banyak percobaan. Coba lagi dalam ${retryAfter} detik.` });
      return;
    }

    req.flash('error', `Terlalu banyak percobaan. Coba lagi dalam ${retryAfter} detik.`);
    res.redirect(`${req.baseUrl || ''}${req.path || '/'}`);
  };
}

export function verifyAdminPassword(input) {
  if (!config.admin.password) {
    return false;
  }

  return safeEqual(input, config.admin.password);
}

export function isAdmin(req) {
  if (!req.session?.isAdmin) {
    return false;
  }

  const signedInAt = Number(req.session.adminAt || 0);

  if (!signedInAt || Date.now() - signedInAt > config.admin.ttlMs) {
    delete req.session.isAdmin;
    delete req.session.adminAt;
    return false;
  }

  return true;
}

export async function markAdminSession(req) {
  // Simpan sesi mahasiswa yang mungkin aktif di browser yang sama.
  const studentUserId = req.session?.userId;
  const studentReturnTo = req.session?.returnTo;
  const pendingFlash = Array.isArray(req.session?.flash) ? req.session.flash : [];

  await new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });

  // Regenerate memutar ID sesi untuk mencegah session fixation, lalu
  // mengembalikan identitas mahasiswa agar tidak ikut terhapus.
  if (studentUserId) {
    req.session.userId = studentUserId;
  }

  if (studentReturnTo) {
    req.session.returnTo = studentReturnTo;
  }

  if (pendingFlash.length > 0) {
    req.session.flash = pendingFlash;
  }

  req.session.isAdmin = true;
  req.session.adminAt = Date.now();
}

export function clearAdminSession(req) {
  delete req.session.isAdmin;
  delete req.session.adminAt;
}

export function requireAdminPage(req, res, next) {
  if (isAdmin(req)) {
    next();
    return;
  }

  req.session.returnToAdmin = req.originalUrl;
  res.redirect('/admin/login');
}

export function verifyCsrfPage(req, res, next) {
  const token = req.get('x-csrf-token') || req.body?._token || '';
  const expected = req.session.csrfToken || '';

  if (!token || !expected || !safeEqual(token, expected)) {
    renderError(res, 403, 'Sesi formulir kedaluwarsa. Muat ulang halaman lalu coba lagi.').catch(next);
    return;
  }

  next();
}
