/**
 * Menyiapkan database produksi tanpa menghapus data.
 *
 *   npm run db:deploy
 *   npm run db:deploy -- --seed
 *
 * Skema diambil dari db/schema.sql yang seluruhnya memakai
 * CREATE TABLE IF NOT EXISTS, sehingga aman dijalankan berulang.
 * Flag --seed hanya mengisi data demo bila tabel users masih kosong.
 */

import mysql from 'mysql2/promise';
import { config } from '../config/index.js';
import { applySchema, seedDemoData } from './initDb.js';

const seed = process.argv.includes('--seed');

function log(message) {
  console.log(`[deploy] ${message}`);
}

async function main() {
  const connection = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    multipleStatements: true,
    ssl: config.db.ssl ? { rejectUnauthorized: false } : undefined,
  });

  log(`Tersambung ke ${config.db.host}:${config.db.port}/${config.db.database}`);

  await applySchema(connection);
  log('Skema diverifikasi tanpa menghapus tabel yang sudah ada.');

  const [[users]] = await connection.query('SELECT COUNT(*) AS total FROM users');

  if (seed) {
    if (users.total === 0) {
      await seedDemoData(connection);
      log('Data demo dimasukkan.');
    } else {
      log(`Seed dilewati: sudah ada ${users.total} pengguna.`);
    }
  }

  const [tables] = await connection.query(
    `SELECT table_name AS name
       FROM information_schema.tables
      WHERE table_schema = ?
      ORDER BY table_name`,
    [config.db.database]
  );

  log(`Tabel aktif (${tables.length}): ${tables.map((row) => row.name).join(', ')}`);

  const [[sessions]] = await connection.query('SELECT COUNT(*) AS total FROM sessions');
  log(`Sesi tersimpan: ${sessions.total}`);

  await connection.end();
  log('Selesai. Tidak ada data yang dihapus.');
}

main().catch((error) => {
  console.error('[deploy] Gagal:', error.message);
  process.exitCode = 1;
});