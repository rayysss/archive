import 'dotenv/config';
import crypto from 'node:crypto';

const port = Number(process.env.PORT || 3000);
const adminTtlMinutes = Number(process.env.ADMIN_SESSION_TTL_MINUTES || 120);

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
      { id: 'pemula', label: 'Pemula', description: 'Baru mulai membaca — fokus konsep dasar dan definisi.' },
      { id: 'menengah', label: 'Menengah', description: 'Sudah paham dasar — fokus studi kasus dan penerapan.' },
      { id: 'lanjut', label: 'Lanjut', description: 'Siap ujian — fokus analisis kompleks dan pemecahan masalah.' },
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

  return warnings;
}