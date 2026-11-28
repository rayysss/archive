import crypto from 'node:crypto';

export const TOKEN_PATTERN = /^\d{6}$/;
export const MAX_EMAIL_LENGTH = 190;

export function isValidToken(value) {
  return TOKEN_PATTERN.test(String(value ?? ''));
}

/**
 * Token disimpan sebagai scrypt dengan salt acak per pengguna.
 * Format: scrypt$saltHex$hashHex
 */
export function hashToken(token) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(token), salt, 32);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyToken(token, stored) {
  const parts = String(stored ?? '').split('$');

  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }

  const salt = Buffer.from(parts[1], 'hex');
  const expected = Buffer.from(parts[2], 'hex');

  if (!salt.length || !expected.length) {
    return false;
  }

  const actual = crypto.scryptSync(String(token), salt, expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

export function generateResetToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function hashResetToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase();
}

export function isValidEmail(value) {
  const email = normalizeEmail(value);
  return email.length >= 5
    && email.length <= MAX_EMAIL_LENGTH
    && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}