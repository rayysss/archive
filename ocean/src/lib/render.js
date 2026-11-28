import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ejs from 'ejs';
import { config } from '../config.js';
import { logger } from './logger.js';
import {
  formatDate,
  formatDateTime,
  formatTime,
  timeAgo,
  initials,
  greeting,
  statusLabel,
  matchLabel,
  quizScoreTone,
} from './format.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const viewsRoot = path.resolve(__dirname, '../../views');

const scriptsByView = {
  welcome: ['/js/identity.js'],
  materials: ['/js/materials.js'],
  material: ['/js/material.js'],
  'quiz-setup': ['/js/quiz-setup.js'],
  'quiz-session': ['/js/quiz-runner.js'],
  partner: ['/js/partner.js'],
  room: ['/js/room.js'],
};

const baseLocals = {
  appName: 'OceanStudy',
  currentYear: new Date().getFullYear(),
  currentUser: null,
  currentPath: '',
  csrfToken: '',
  flash: [],
  query: {},
  isProduction: config.isProduction,
  isAdmin: false,
  isActive: () => false,
  formatDate,
  formatDateTime,
  formatTime,
  timeAgo,
  initials,
  greeting,
  statusLabel,
  matchLabel,
  quizScoreTone,
  quizLevels: config.quiz.levels,
  quizTypes: config.quiz.types,
  quizCounts: config.quiz.counts,
};

function buildPageData(res, data) {
  return {
    ...baseLocals,
    ...res.locals,
    ...data,
    pageTitle: data.pageTitle || res.locals.pageTitle || 'OceanStudy',
  };
}

export async function renderPage(res, view, data = {}) {
  const pageData = buildPageData(res, {
    ...data,
    scripts: data.scripts ?? scriptsByView[view] ?? [],
  });

  const body = await ejs.renderFile(
    path.join(viewsRoot, 'pages', `${view}.ejs`),
    pageData,
    { async: true }
  );

  res.render('layout', { ...pageData, body });
}

export async function renderAdminPage(res, view, data = {}) {
  const pageData = buildPageData(res, {
    adminShell: true,
    ...data,
    scripts: [],
  });

  const body = await ejs.renderFile(
    path.join(viewsRoot, 'admin', `${view}.ejs`),
    pageData,
    { async: true }
  );

  res.render('layout-admin', { ...pageData, body });
}

function fatalHtml(status, message) {
  const safeMessage = String(message ?? 'Terjadi kesalahan.')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `<!doctype html><html lang="id"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Kesalahan sistem · OceanStudy</title></head>
    <body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#F7F6F2;color:#25535E;font-family:system-ui,sans-serif;padding:24px">
      <main style="max-width:520px;text-align:center">
        <p style="font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#0B7A85;font-weight:700">${status}</p>
        <h1 style="font-size:24px;margin:8px 0 10px">Halaman sedang tidak dapat dimuat</h1>
        <p style="color:#5A6B70;line-height:1.65;font-size:14px">${safeMessage}</p>
        <p style="margin-top:24px"><a href="/" style="display:inline-block;background:#0B7A85;color:#fff;text-decoration:none;padding:11px 18px;border-radius:12px;font-weight:700;font-size:14px">Kembali ke beranda</a></p>
      </main>
    </body></html>`;
}

export async function renderError(res, status, message, detail = '') {
  if (res.headersSent) {
    return;
  }

  res.status(status);

  try {
    await renderPage(res, 'error', {
      pageTitle: status === 404 ? 'Halaman tidak ditemukan' : 'Terjadi kesalahan',
      status,
      message,
      detail: config.isProduction ? '' : detail,
    });
  } catch (error) {
    logger.error('[render] Gagal merender halaman error:', error);
    res.type('html').send(fatalHtml(status, message));
  }
}

export { fatalHtml };