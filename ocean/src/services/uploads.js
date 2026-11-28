import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { config } from '../config/index.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

export const uploadDir = path.join(rootDir, 'public', 'uploads', 'pdfs');
const legacyDir = path.join(rootDir, 'public', 'files');
const PDF_MAGIC = Buffer.from('%PDF-');

export async function ensureUploadDir() {
  await fs.promises.mkdir(uploadDir, { recursive: true });
}

function cleanFileName(value) {
  const base = path.basename(String(value ?? 'materi.pdf'))
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_')
    .trim();

  const safe = base || 'materi.pdf';
  return safe.toLowerCase().endsWith('.pdf') ? safe.slice(0, 240) : `${safe.slice(0, 236)}.pdf`;
}

function assertPdf(file) {
  if (!file) {
    return;
  }

  if (!file.size || !file.buffer?.length) {
    throw new AppError('File PDF kosong. Pilih file lain.', 422, 'empty_pdf');
  }

  if (file.size > config.upload.maxBytes) {
    throw new AppError(`Ukuran PDF maksimal ${config.upload.maxMb} MB.`, 422, 'pdf_too_large');
  }

  if (!Buffer.isBuffer(file.buffer) || !file.buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)) {
    throw new AppError('File tidak dikenali sebagai PDF yang valid.', 422, 'invalid_pdf');
  }
}

/**
 * Menyimpan PDF ke public/uploads/pdfs dengan nama unik.
 * Metadata dikembalikan untuk disimpan ke MySQL.
 */
export async function savePdf(file) {
  assertPdf(file);
  await ensureUploadDir();

  const storedName = `${Date.now()}-${crypto.randomUUID()}.pdf`;
  const target = path.join(uploadDir, storedName);
  await fs.promises.writeFile(target, file.buffer, { flag: 'wx', mode: 0o644 });

  return {
    fileUrl: `/uploads/pdfs/${storedName}`,
    fileName: cleanFileName(file.originalname),
    fileSize: file.size,
    fileMime: 'application/pdf',
  };
}

function resolvesInside(baseDir, target) {
  const relative = path.relative(baseDir, target);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

/**
 * Menghapus file yang dirujuk file_url. Mendukung path baru /uploads/pdfs
 * dan path seed lama /files agar migrasi tetap aman.
 */
export async function removeStoredFile(fileUrl) {
  const url = String(fileUrl ?? '');

  if (!url.startsWith('/uploads/pdfs/') && !url.startsWith('/files/')) {
    return false;
  }

  const name = path.basename(url);
  if (!/^[A-Za-z0-9._-]+\.pdf$/i.test(name)) {
    return false;
  }

  const baseDir = url.startsWith('/uploads/pdfs/') ? uploadDir : legacyDir;
  const target = path.join(baseDir, name);

  if (!resolvesInside(baseDir, target)) {
    return false;
  }

  try {
    await fs.promises.unlink(target);
    return true;
  } catch (error) {
    if (error.code !== 'ENOENT') {
      logger.warn(`[upload] Gagal menghapus ${name}: ${error.message}`);
    }
    return false;
  }
}