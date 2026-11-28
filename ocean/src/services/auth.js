import { one, execute, transaction } from '../config/database.js';
import { config, resolveAcademic, semesterOptions } from '../config/index.js';
import { AppError, assert } from '../utils/errors.js';
import {
  hashToken,
  hashResetToken,
  generateResetToken,
  isValidEmail,
  isValidToken,
  normalizeEmail,
  verifyToken,
} from '../utils/token.js';

// Dipakai saat akun tidak ditemukan agar waktu verifikasi tetap mirip
// dengan akun yang ada, sehingga tidak mudah ditebak lewat timing.
const DUMMY_HASH = hashToken('000000');

export function normalizeName(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

export async function findUserForLogin(name, major, semester) {
  return one(
    `SELECT id, name, email, major, semester, token_hash
       FROM users
      WHERE name = ? AND major = ? AND semester = ?
      LIMIT 1`,
    [name, major, semester]
  );
}

export async function registerUser({ name, major, semester, email, token }) {
  const cleanName = normalizeName(name);
  const academic = resolveAcademic(major);
  const normalizedEmail = normalizeEmail(email);

  assert(cleanName.length >= 2 && cleanName.length <= 80, 'Nama harus 2-80 karakter.', 422, 'invalid_name');
  assert(academic, 'Program studi hanya tersedia untuk Informatika dan Sistem Informasi.', 422, 'invalid_major');
  assert(semesterOptions.includes(Number(semester)), 'Semester harus antara 1 sampai 7.', 422, 'invalid_semester');
  assert(isValidEmail(normalizedEmail), 'Masukkan alamat email yang valid.', 422, 'invalid_email');
  assert(isValidToken(token), 'Token masuk harus tepat 6 digit angka.', 422, 'invalid_token');

  const existing = await findUserForLogin(cleanName, academic.major, Number(semester));

  if (existing) {
    throw new AppError(
      'Nama, prodi, dan semester ini sudah terdaftar. Masuk memakai token, atau gunakan nama lain.',
      409,
      'identity_exists'
    );
  }

  const emailOwner = await one('SELECT id FROM users WHERE email = ? LIMIT 1', [normalizedEmail]);

  if (emailOwner) {
    throw new AppError('Email ini sudah dipakai akun lain. Gunakan email berbeda.', 409, 'email_exists');
  }

  try {
    const result = await execute(
      `INSERT INTO users
         (name, email, token_hash, token_updated_at, faculty, major, semester, last_active_at)
       VALUES (?, ?, ?, NOW(), ?, ?, ?, NOW())`,
      [
        cleanName,
        normalizedEmail,
        hashToken(token),
        academic.faculty,
        academic.major,
        Number(semester),
      ]
    );

    return {
      id: result.insertId,
      name: cleanName,
      email: normalizedEmail,
      major: academic.major,
      semester: Number(semester),
    };
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      throw new AppError(
        'Nama, prodi, semester, atau email sudah terdaftar. Gunakan token untuk masuk.',
        409,
        'identity_exists'
      );
    }

    throw error;
  }
}

export async function loginUser({ name, major, semester, token }) {
  const cleanName = normalizeName(name);
  const academic = resolveAcademic(major);
  const user = academic
    ? await findUserForLogin(cleanName, academic.major, Number(semester))
    : null;

  const storedHash = user?.token_hash || DUMMY_HASH;
  const validToken = verifyToken(token, storedHash);

  if (!user || !user.token_hash || !validToken) {
    throw new AppError('Nama, prodi, semester, atau token tidak cocok.', 401, 'invalid_credentials');
  }

  await execute('UPDATE users SET last_active_at = NOW() WHERE id = ?', [user.id]);
  return user;
}

/**
 * Menyiapkan reset token. Email dikunci pada pemakaian pertama:
 * bila akun sudah punya email, permintaan dengan email berbeda ditolak.
 */
export async function prepareTokenReset({ name, major, semester, email, ip }) {
  const cleanName = normalizeName(name);
  const academic = resolveAcademic(major);
  const requestedEmail = normalizeEmail(email);

  if (!academic || !isValidEmail(requestedEmail)) {
    return { user: null };
  }

  const user = await findUserForLogin(cleanName, academic.major, Number(semester));

  if (!user) {
    return { user: null };
  }

  if (user.email && normalizeEmail(user.email) !== requestedEmail) {
    throw new AppError(
      'Email tidak sama dengan email yang terdaftar. Gunakan email yang sama seperti saat mendaftar atau reset pertama.',
      422,
      'email_mismatch'
    );
  }

  const rawToken = generateResetToken();
  const expiresAt = new Date(Date.now() + config.auth.resetTtlMs);

  await transaction(async (connection) => {
    await connection.execute(
      'UPDATE token_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL',
      [user.id]
    );
    await connection.execute(
      `INSERT INTO token_resets (user_id, token_hash, requested_email, expires_at, requested_ip)
       VALUES (?, ?, ?, ?, ?)`,
      [user.id, hashResetToken(rawToken), requestedEmail, expiresAt, String(ip ?? '').slice(0, 45)]
    );
  });

  return { user, requestedEmail, rawToken };
}

export async function findResetByToken(rawToken) {
  return one(
    `SELECT tr.id, tr.user_id, tr.requested_email, tr.expires_at, tr.used_at,
            u.name, u.email
       FROM token_resets tr
       JOIN users u ON u.id = tr.user_id
      WHERE tr.token_hash = ? AND tr.used_at IS NULL AND tr.expires_at > NOW()
      LIMIT 1`,
    [hashResetToken(rawToken)]
  );
}

export async function consumeTokenReset({ rawToken, newToken }) {
  assert(isValidToken(newToken), 'Token baru harus tepat 6 digit angka.', 422, 'invalid_token');

  return transaction(async (connection) => {
    const [rows] = await connection.query(
      `SELECT tr.id, tr.user_id, tr.requested_email, u.email
         FROM token_resets tr
         JOIN users u ON u.id = tr.user_id
        WHERE tr.token_hash = ? AND tr.used_at IS NULL AND tr.expires_at > NOW()
        LIMIT 1
        FOR UPDATE`,
      [hashResetToken(rawToken)]
    );

    const row = rows[0];

    if (!row) {
      throw new AppError(
        'Link reset tidak valid atau sudah kedaluwarsa. Minta link baru dari halaman Lupa Token.',
        400,
        'reset_invalid'
      );
    }

    await connection.execute('UPDATE token_resets SET used_at = NOW() WHERE id = ?', [row.id]);
    await connection.execute(
      'UPDATE token_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL',
      [row.user_id]
    );

    const email = normalizeEmail(row.email || row.requested_email || '');
    await connection.execute(
      `UPDATE users
          SET token_hash = ?, token_updated_at = NOW(), email = COALESCE(email, ?)
        WHERE id = ?`,
      [hashToken(newToken), email || null, row.user_id]
    );

    return { userId: row.user_id, email };
  });
}