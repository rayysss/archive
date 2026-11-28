import 'dotenv/config';
import crypto from 'node:crypto';

const port = Number(process.env.PORT || 3000);
const adminTtlMinutes = Number(process.env.ADMIN_SESSION_TTL_MINUTES || 120);
const resetTtlMinutes = Number(process.env.RESET_TOKEN_TTL_MINUTES || 15);
const uploadMaxMb = Math.max(1, Number(process.env.UPLOAD_MAX_MB || 5));

/**
 * Dua program studi resmi. Fakultas disimpan sebagai atribut internal
 * untuk kompatibilitas basis data dan tidak ditampilkan di antarmuka.
 */
export const PRODI_OPTIONS = Object.freeze([
  Object.freeze({ name: 'Informatika', faculty: 'Fakultas Teknik' }),
  Object.freeze({ name: 'Sistem Informasi', faculty: 'Fakultas Sains dan Teknologi' }),
]);

export const prodiNames = PRODI_OPTIONS.map((item) => item.name);

const facultyByProdi = new Map(PRODI_OPTIONS.map((item) => [item.name, item.faculty]));

export function facultyForProdi(major) {
  return facultyByProdi.get(String(major ?? '').trim()) ?? null;
}

export function isKnownProdi(major) {
  return facultyByProdi.has(String(major ?? '').trim());
}

export function resolveAcademic(major) {
  const name = String(major ?? '').trim();
  const faculty = facultyByProdi.get(name);
  return faculty ? { major: name, faculty } : null;
}

export const config = {
  port,
  appUrl: process.env.APP_URL || `http://localhost:${port}`,
  env: process.env.NODE_ENV || 'development',
  isProduction: (process.env.NODE_ENV || 'development') === 'production',
  sessionSecret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  admin: {
    password: process.env.ADMIN_PASSWORD || '',
    ttlMs: Math.max(5, Number.isFinite(adminTtlMinutes) ? adminTtlMinutes : 120) * 60_000,
  },
  auth: {
    resetTtlMs: Math.max(5, Number.isFinite(resetTtlMinutes) ? resetTtlMinutes : 15) * 60_000,
    demoToken: String(process.env.DEMO_SEED_TOKEN || '123456'),
  },
  upload: {
    maxMb: uploadMaxMb,
    maxBytes: uploadMaxMb * 1024 * 1024,
  },
  mail: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'OceanStudy <no-reply@oceanstudy.local>',
  },
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || 'oceanstudy_app',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
  },
  ai: {
    apiKey: process.env.AI_API_KEY || '',
    baseUrl: (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: process.env.AI_MODEL || 'gpt-4o-mini',
  },
  quiz: {
    levels: [
      { id: 'pemula', label: 'Pemula', description: 'Baru mulai membaca, fokus pada konsep dasar dan definisi.' },
      { id: 'menengah', label: 'Menengah', description: 'Sudah paham dasar, fokus pada studi kasus dan penerapan.' },
      { id: 'lanjut', label: 'Lanjut', description: 'Siap ujian, fokus pada analisis kompleks dan pemecahan masalah.' },
    ],
    types: [
      { id: 'conceptual', label: 'Pilihan Ganda Konseptual', description: 'Menguji definisi, prinsip, dan hubungan antar-konsep.' },
      { id: 'case', label: 'Studi Kasus Singkat', description: 'Menguji penerapan konsep pada situasi nyata.' },
      { id: 'mixed', label: 'Campuran', description: 'Kombinasi konsep dan studi kasus.' },
    ],
    counts: [3, 5, 10],
  },
};

export const semesterOptions = [1, 2, 3, 4, 5, 6, 7];

export function configWarnings() {
  const warnings = [];

  if (!config.admin.password) {
    warnings.push('ADMIN_PASSWORD belum diisi. Panel admin tidak dapat dipakai.');
  }

  if (config.isProduction && config.sessionSecret.length < 32) {
    warnings.push('SESSION_SECRET terlalu pendek untuk produksi (minimal 32 karakter).');
  }

  if (config.isProduction && !process.env.SESSION_SECRET) {
    warnings.push('SESSION_SECRET tidak diset. Sesi akan hilang setiap server restart.');
  }

  if (!config.mail.host) {
    warnings.push('SMTP belum dikonfigurasi. Link reset token akan dicetak di terminal.');
  }

  return warnings;
}