import http from 'node:http';
import { createApp } from './app.js';
import { createSocketServer } from './sockets/index.js';
import { config, configWarnings } from './config/index.js';
import { healthcheck, pool } from './config/database.js';
import { logger } from './utils/logger.js';

const app = createApp();
const server = http.createServer(app);
const io = createSocketServer(server, app.get('sessionMiddleware'));

app.set('io', io);

async function waitForDatabase(attempts = 3, delayMs = 1200) {
  let lastError = null;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await healthcheck();
      return { ok: true, attempts: attempt };
    } catch (error) {
      lastError = error;

      if (attempt < attempts) {
        logger.warn(`[db] Percobaan ${attempt}/${attempts} gagal: ${error.message}. Mencoba lagi...`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  return { ok: false, error: lastError };
}

async function start() {
  const warnings = configWarnings();

  for (const warning of warnings) {
    logger.warn(`[config] ${warning}`);
  }

  const database = await waitForDatabase();

  if (!database.ok) {
    logger.error('[db] Koneksi MySQL gagal:', database.error?.message);
    logger.error('[db] Periksa langkah berikut:');
    logger.error('  1. MySQL pada XAMPP sudah berjalan.');
    logger.error('  2. Variabel DB_* pada .env sesuai.');
    logger.error('  3. Database sudah dibuat: npm run db:init');
    process.exitCode = 1;
    return;
  }

  if (database.attempts > 1) {
    logger.info(`[db] Terhubung setelah ${database.attempts} percobaan.`);
  } else {
    logger.info('[db] Terhubung ke MySQL.');
  }

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      logger.error(`[server] Port ${config.port} sudah dipakai proses lain.`);
      logger.error('[server] Hentikan proses tersebut atau ubah PORT pada .env.');
      process.exit(1);
    }

    logger.error('[server] Gagal menjalankan server:', error);
    process.exit(1);
  });

  server.listen(config.port, () => {
    logger.info(`[server] OceanStudy berjalan di ${config.appUrl}`);
    logger.info(`[server] Admin: ${config.appUrl}/admin`);
    logger.info('[server] Tekan Ctrl+C untuk menghentikan.');
  });
}

let shuttingDown = false;

async function shutdown(signal, exitCode = 0) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  logger.info(`[server] Menerima ${signal}, menutup koneksi...`);

  io.close();

  server.close(async () => {
    await pool.end().catch(() => {});
    process.exit(exitCode);
  });

  setTimeout(() => process.exit(exitCode), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// Jangan biarkan kegagalan tak tertangani mematikan proses tanpa jejak.
process.on('unhandledRejection', (reason) => {
  logger.error('[process] Promise ditolak tanpa penanganan:', reason);
});

process.on('uncaughtException', (error) => {
  logger.error('[process] Exception tak tertangkap:', error);
  shutdown('uncaughtException', 1);
});

start().catch((error) => {
  logger.error('[server] Gagal memulai aplikasi:', error);
  shutdown('startup-failure', 1);
});