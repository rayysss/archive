import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import pageRoutes from './routes/pages.js';
import apiRoutes from './routes/api.js';
import adminRoutes from './routes/admin.js';
import { config } from './config/index.js';
import { healthcheck } from './config/database.js';
import { uploadDir } from './services/uploads.js';
import { contextMiddleware, apiNotFound } from './middlewares/context.js';
import { createSessionMiddleware } from './utils/session.js';
import { pageErrorHandler, apiErrorHandler } from './middlewares/errors.js';
import { renderError } from './utils/render.js';
import { wrap } from './utils/handler.js';
import { deleteExpiredGuests } from './services/guests.js';
import { logger } from './utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

export function createApp() {
  const app = express();

  const guestCleanup = setInterval(() => {
    deleteExpiredGuests().catch((error) => logger.error('[guest] Pembersihan sesi gagal:', error));
  }, 30_000);
  guestCleanup.unref?.();

  app.set('views', path.join(rootDir, 'views'));
  app.set('view engine', 'ejs');
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(compression());

  // Healthcheck untuk platform hosting seperti Railway dan Render.
  // Sengaja tanpa sesi dan tanpa query berat.
  app.get('/healthz', async (req, res) => {
    try {
      const ok = await healthcheck();
      res.status(ok ? 200 : 503).json({ ok, service: 'oceanstudy' });
    } catch {
      res.status(503).json({ ok: false, service: 'oceanstudy' });
    }
  });

  // PDF dibaca dari UPLOAD_DIR, yang bisa berada di volume hosting
  // (misalnya /data/uploads) di luar folder aplikasi.
  const staticOptions = { maxAge: config.isProduction ? '7d' : 0, index: false };
  app.use('/uploads/pdfs', express.static(uploadDir, staticOptions));
  app.use(express.static(path.join(rootDir, 'public'), staticOptions));

  app.use(express.json({ limit: '64kb' }));
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));

  const sessionMiddleware = createSessionMiddleware();
  app.set('sessionMiddleware', sessionMiddleware);
  app.use(sessionMiddleware);
  app.use(contextMiddleware);

  app.use('/api', apiRoutes);
  app.use('/admin', adminRoutes);
  app.use('/', pageRoutes);

  app.use('/api', apiNotFound);

  app.use(wrap(async (req, res) => {
    await renderError(res, 404, 'Halaman yang kamu cari tidak tersedia.');
  }));

  app.use((error, req, res, next) => {
    if (req.path.startsWith('/api')) {
      apiErrorHandler(error, req, res, next);
      return;
    }

    pageErrorHandler(error, req, res, next);
  });

  return app;
}
