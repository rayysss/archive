import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import pageRoutes from './routes/pages.js';
import apiRoutes from './routes/api.js';
import adminRoutes from './routes/admin.js';
import { config } from './config.js';
import { contextMiddleware } from './middleware/context.js';
import { createSessionMiddleware } from './lib/session.js';
import { pageErrorHandler, apiErrorHandler } from './middleware/errors.js';
import { renderError } from './lib/render.js';
import { wrap } from './lib/handler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

export function createApp() {
  const app = express();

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
  app.use(express.static(path.join(rootDir, 'public'), { maxAge: config.isProduction ? '7d' : 0 }));

  app.use(express.json({ limit: '64kb' }));
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));

  const sessionMiddleware = createSessionMiddleware();
  app.set('sessionMiddleware', sessionMiddleware);
  app.use(sessionMiddleware);
  app.use(contextMiddleware);

  app.use('/api', apiRoutes);
  app.use('/admin', adminRoutes);
  app.use('/', pageRoutes);

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
  });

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