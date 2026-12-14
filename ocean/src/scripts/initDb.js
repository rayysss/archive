import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import PDFDocument from 'pdfkit';
import { config } from '../config/index.js';
import { courses, materials, demoUsers, demoRequests } from './seedData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const force = process.argv.includes('--force');
const uploadsDir = config.upload.dir;

function log(message) {
  console.log(`[db] ${message}`);
}

function stripMarkdown(md) {
  return md
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/^ {4}/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function createPdf(filePath, course, item) {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true });

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 54, size: 'A4' });
    const stream = fs.createWriteStream(filePath);
    stream.on('finish', resolve);
    stream.on('error', reject);
    doc.pipe(stream);

    doc.fillColor('#25535E').fontSize(10).text('OCEANSTUDY · MATERI DOSEN', { characterSpacing: 1 });
    doc.moveDown(0.6);
    doc.fillColor('#16333B').fontSize(20).text(item.title, { lineGap: 3 });
    doc.moveDown(0.4);
    doc.fillColor('#5A6B70').fontSize(10.5)
      .text(`${course.name} · Pertemuan ${item.meeting} · ${course.lecturer}`);
    doc.moveDown(1);
    doc.strokeColor('#E2E5DD').lineWidth(1).moveTo(54, doc.y).lineTo(541, doc.y).stroke();
    doc.moveDown(1);

    doc.fillColor('#25535E').fontSize(13).text('Cheat Sheet');
    doc.moveDown(0.4);
    doc.fillColor('#334A50').fontSize(10.5).text(stripMarkdown(item.cheatSheet), {
      lineGap: 3,
      width: 487,
    });

    doc.moveDown(1);
    doc.fillColor('#5A6B70').fontSize(8.5)
      .text('Dokumen ringkas ini dihasilkan dari repositori materi OceanStudy untuk keperluan belajar.', {
        width: 487,
      });

    doc.end();
  });
}

/**
 * Menerapkan db/schema.sql. Semua pernyataan memakai CREATE TABLE IF NOT EXISTS,
 * jadi aman dijalankan berulang pada database yang sudah berisi data.
 */
export async function applySchema(connection) {
  const schema = await fs.promises.readFile(path.join(rootDir, 'db/schema.sql'), 'utf8');
  await connection.query(schema);
  const [guestColumn] = await connection.query("SHOW COLUMNS FROM users LIKE 'is_guest'");
  if (!guestColumn.length) await connection.query('ALTER TABLE users ADD COLUMN is_guest TINYINT(1) NOT NULL DEFAULT 0 AFTER token_updated_at');
  const [guestKeyColumn] = await connection.query("SHOW COLUMNS FROM users LIKE 'guest_key'");
  if (!guestKeyColumn.length) await connection.query('ALTER TABLE users ADD COLUMN guest_key VARCHAR(80) NULL AFTER name');
  await connection.query('ALTER TABLE users MODIFY faculty VARCHAR(80) NULL, MODIFY major VARCHAR(80) NULL, MODIFY semester TINYINT UNSIGNED NULL');
  const [legacyIndex] = await connection.query("SHOW INDEX FROM users WHERE Key_name = 'uniq_user_login'");
  if (legacyIndex.length) await connection.query('ALTER TABLE users DROP INDEX uniq_user_login');
  const [identityIndex] = await connection.query("SHOW INDEX FROM users WHERE Key_name = 'idx_user_identity'");
  if (!identityIndex.length) await connection.query('ALTER TABLE users ADD INDEX idx_user_identity (name, major, semester)');
  const [guestKeyIndex] = await connection.query("SHOW INDEX FROM users WHERE Key_name = 'uniq_guest_key'");
  if (!guestKeyIndex.length) await connection.query('ALTER TABLE users ADD UNIQUE INDEX uniq_guest_key (guest_key)');
}

/**
 * Mengisi data demo. Hanya panggil saat tabel users masih kosong, karena
 * seluruh baris memakai id tetap dan akan bentrok dengan data yang ada.
 */
export async function seedDemoData(connection) {
  for (const course of courses) {
    await connection.execute(
      `INSERT INTO courses (id, faculty, major, semester, course_code, course_name, lecturer_name)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [course.id, course.faculty, course.major, course.semester, course.code, course.name, course.lecturer]
    );
  }
  log(`${courses.length} mata kuliah dimasukkan.`);

  const courseIdByCode = new Map(courses.map((course) => [course.code, course.id]));
  const courseByCode = new Map(courses.map((course) => [course.code, course]));
  const materialIdByTitle = new Map();

  for (const item of materials) {
    const courseId = courseIdByCode.get(item.courseCode);

    if (!courseId) {
      throw new Error(`Mata kuliah tidak ditemukan untuk materi: ${item.title}`);
    }

    const [result] = await connection.execute(
      `INSERT INTO materials (course_id, meeting_number, title, cheat_sheet_md, full_content_md, file_url)
       VALUES (?, ?, ?, ?, ?, NULL)`,
      [courseId, item.meeting, item.title, item.cheatSheet, item.fullContent]
    );

    materialIdByTitle.set(item.title, result.insertId);
  }
  log(`${materials.length} materi dosen dimasukkan.`);

  for (const item of materials) {
    const materialId = materialIdByTitle.get(item.title);
    const course = courseByCode.get(item.courseCode);
    const fileName = `materi-${materialId}.pdf`;
    const filePath = path.join(uploadsDir, fileName);

    try {
      await createPdf(filePath, course, item);
      const stats = await fs.promises.stat(filePath);
      await connection.execute(
        `UPDATE materials
            SET file_url = ?, file_name = ?, file_size = ?, file_mime = ?, file_uploaded_at = NOW()
          WHERE id = ?`,
        [`/uploads/pdfs/${fileName}`, `Materi ${course.name} - Pertemuan ${item.meeting}.pdf`, stats.size, 'application/pdf', materialId]
      );
    } catch (error) {
      console.warn(`[db] Gagal membuat lampiran PDF untuk materi ${materialId}: ${error.message}`);
    }
  }
  log('Lampiran PDF materi dibuat.');

  for (const user of demoUsers) {
    await connection.execute(
      `INSERT INTO users (id, name, email, faculty, major, semester, last_active_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW())`,
      [user.id, user.name, user.email, user.faculty, user.major, user.semester]
    );
  }
  log(`${demoUsers.length} profil referensi dimasukkan.`);

  for (const request of demoRequests) {
    const courseId = courseIdByCode.get(request.courseCode);
    const materialId = materialIdByTitle.get(request.materialTitle) ?? null;

    await connection.execute(
      `INSERT INTO match_requests (user_id, course_id, material_id, semester, group_size, status)
       VALUES (?, ?, ?, ?, ?, 'searching')`,
      [request.userId, courseId, materialId, request.semester, request.groupSize]
    );
  }
  log(`${demoRequests.length} permintaan partner demo dimasukkan.`);

  log('Data demo siap.');
}

function connectOptions() {
  return {
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    multipleStatements: true,
    ssl: config.db.ssl ? { rejectUnauthorized: false } : undefined,
  };
}

async function main() {
  if (!/^[A-Za-z0-9_]+$/.test(config.db.database)) {
    throw new Error('Nama database hanya boleh berisi huruf, angka, dan garis bawah.');
  }

  const connection = await mysql.createConnection(connectOptions());

  if (force) {
    log(`Mode --force: menghapus database \`${config.db.database}\` lalu membuat ulang.`);
    await connection.query(`DROP DATABASE IF EXISTS \`${config.db.database}\``);
  }

  await connection.query(
    `CREATE DATABASE IF NOT EXISTS \`${config.db.database}\`
     CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await connection.query(`USE \`${config.db.database}\``);

  const [existing] = await connection.query("SHOW TABLES LIKE 'users'");

  if (existing.length > 0 && !force) {
    const [[count]] = await connection.query('SELECT COUNT(*) AS total FROM users');
    log(`Database sudah siap (${count.total} pengguna). Tidak ada perubahan.`);
    log('Gunakan `npm run db:reset` bila ingin mengulang dari data awal.');
    await connection.end();
    return;
  }

  await applySchema(connection);
  log('Skema tabel dibuat.');
  await seedDemoData(connection);

  const tables = ['users', 'courses', 'materials', 'match_requests'];
  for (const table of tables) {
    const [[row]] = await connection.query(`SELECT COUNT(*) AS total FROM ${table}`);
    log(`${table}: ${row.total} baris`);
  }

  await connection.end();
  log(`Selesai. Jalankan \`npm start\` lalu buka http://localhost:${config.port}.`);
}

const isDirectRun = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main().catch((error) => {
    console.error('[db] Gagal:', error.message);
    process.exitCode = 1;
  });
}
