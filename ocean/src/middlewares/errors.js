import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { renderError, fatalHtml } from '../utils/render.js';

export async function pageErrorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }

  logger.error('[page]', error);

  try {
    await renderError(
      res,
      500,
      'Terjadi kesalahan saat memuat halaman. Coba muat ulang sebentar lagi.',
      error?.stack ?? String(error)
    );
  } catch (renderFailure) {
    logger.error('[page] fallback gagal:', renderFailure);

    if (!res.headersSent) {
      res.status(500).type('html').send(fatalHtml(500, 'Terjadi kesalahan pada server.'));
    }
  }
}

export function apiErrorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }

  const status = error instanceof AppError ? error.status : 500;

  if (status >= 500) {
    logger.error('[api]', error);
  }

  res.status(status).json({
    error: status >= 500
      ? 'Terjadi kesalahan pada server. Coba lagi sebentar.'
      : error.message,
  });
}