import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

/**
 * Pemeriksaan visual cepat: ambil screenshot alur utama pada desktop dan mobile,
 * termasuk panel admin. Jalankan saat server sudah hidup (`npm run demo`).
 *
 *   npm run visual
 */

const BASE_URL = process.env.BASE_URL || 'http://localhost:3001';
const OUT_DIR = process.env.SHOT_DIR || path.join(process.env.TEMP || '.', 'oceanstudy-shots');
const CHROME_PATH =
  process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'ocean-admin-2026';
const RUN_ID = Date.now().toString().slice(-6);
const TEST_TOKEN = '482910';

fs.mkdirSync(OUT_DIR, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const problems = [];

async function open(target, url) {
  // Font eksternal kadang lambat; jangan biarkan event `load` menahan navigasi.
  await target.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
}

async function attachDiagnostics(page, label) {
  page.on('console', (message) => {
    if (message.type() !== 'error') return;

    const text = message.text();
    const url = message.location?.().url || '';

    // Halaman uji 404 memang memicu satu resource error; abaikan.
    if (text.includes('404') && page.url().includes('999999')) return;

    // Gangguan jaringan saat memuat font eksternal bukan cacat aplikasi.
    const externalNetworkNoise = /net::ERR_/.test(text)
      && /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url);

    if (externalNetworkNoise) {
      console.log('abaikan resource eksternal:', url);
      return;
    }

    problems.push(`${label} console: ${text}${url ? ` (${url})` : ''}`);
  });
  page.on('pageerror', (error) => problems.push(`${label} pageerror: ${error.message}`));
}

async function shot(page, name, fullPage = false) {
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT_DIR, `${name}.png`), fullPage });
  console.log('shot', name);
}

async function step(name, action) {
  try {
    await action();
  } catch (error) {
    problems.push(`${name}: ${error.message}`);
    console.log('skip', name, '-', error.message);
  }
}

const page = await context.newPage();
attachDiagnostics(page, 'desktop');

await step('welcome', async () => {
  await open(page,`${BASE_URL}/`);
  await shot(page, 'desktop-welcome', true);
});

await step('forgot-token', async () => {
  await open(page,`${BASE_URL}/forgot-token`);
  await shot(page, 'desktop-forgot-token', true);
});

await step('register', async () => {
  await open(page,`${BASE_URL}/register`);
  await page.fill('#register-name', `Visual ${RUN_ID}`);
  await page.fill('#register-email', `visual.${RUN_ID}@demo.oceanstudy.local`);
  const major = await page.locator('#register-major option').nth(1).getAttribute('value');
  await page.selectOption('#register-major', major);
  await page.selectOption('#register-semester', '3');
  await page.fill('#register-token', TEST_TOKEN);
  await page.fill('#register-token-confirm', TEST_TOKEN);
  await Promise.all([
    page.waitForURL('**/menu', { timeout: 15000 }),
    page.click('#register-form button[type="submit"]'),
  ]);
  await shot(page, 'desktop-menu', true);
});

await step('materials', async () => {
  await open(page,`${BASE_URL}/materials`);
  await shot(page, 'desktop-materials', true);
});

await step('material-detail', async () => {
  const href = await page.locator('a[href^="/materials/"]').first().getAttribute('href');
  await open(page,`${BASE_URL}${href}`);
  await shot(page, 'desktop-material', true);
});

await step('error-page', async () => {
  await open(page,`${BASE_URL}/materials/999999`);
  await shot(page, 'desktop-error-404');
});

await step('quiz-flow', async () => {
  await open(page,`${BASE_URL}/materials`);
  const quizHref = await page.locator('a[href^="/quiz/setup"]').first().getAttribute('href');
  await open(page,`${BASE_URL}${quizHref}`);
  await shot(page, 'desktop-quiz-setup', true);
  await Promise.all([
    page.waitForURL('**/quiz/session/**', { timeout: 20000 }),
    page.click('#quiz-setup-form button[type="submit"]'),
  ]);
  await shot(page, 'desktop-quiz-session');
});

await step('partner', async () => {
  await open(page,`${BASE_URL}/partner`);
  await shot(page, 'desktop-partner', true);
});

await step('sessions', async () => {
  await open(page,`${BASE_URL}/sessions`);
  await shot(page, 'desktop-sessions', true);
});

await step('admin-login', async () => {
  await open(page,`${BASE_URL}/admin/login`);
  await shot(page, 'desktop-admin-login');
  await page.fill('#admin-password', ADMIN_PASSWORD);
  await Promise.all([
    page.waitForURL('**/admin', { timeout: 15000 }),
    page.click('[data-admin-login] button[type="submit"]'),
  ]);
  await shot(page, 'desktop-admin-dashboard', true);
});

await step('admin-materials', async () => {
  await open(page,`${BASE_URL}/admin/materials`);
  await shot(page, 'desktop-admin-materials', true);
  await open(page,`${BASE_URL}/admin/materials/new`);
  await shot(page, 'desktop-admin-material-form', true);
});

await step('admin-courses', async () => {
  await open(page,`${BASE_URL}/admin/courses`);
  await shot(page, 'desktop-admin-courses', true);
  await open(page,`${BASE_URL}/admin/courses/new`);
  await shot(page, 'desktop-admin-course-form');
});

// Sesi mahasiswa terpisah untuk screenshot mobile.
const mobileContext = await browser.newContext({ viewport: { width: 360, height: 800 } });
const mobile = await mobileContext.newPage();
attachDiagnostics(mobile, 'mobile');

await step('mobile-register', async () => {
  await open(mobile,`${BASE_URL}/register`);
  await mobile.fill('#register-name', `Mobile ${RUN_ID}`);
  await mobile.fill('#register-email', `mobile.${RUN_ID}@demo.oceanstudy.local`);
  const major = await mobile.locator('#register-major option').nth(1).getAttribute('value');
  await mobile.selectOption('#register-major', major);
  await mobile.selectOption('#register-semester', '3');
  await mobile.fill('#register-token', TEST_TOKEN);
  await mobile.fill('#register-token-confirm', TEST_TOKEN);
  await Promise.all([
    mobile.waitForURL('**/menu', { timeout: 15000 }),
    mobile.click('#register-form button[type="submit"]'),
  ]);
});

for (const [name, url] of [
  ['mobile-menu', '/menu'],
  ['mobile-materials', '/materials'],
  ['mobile-sessions', '/sessions'],
]) {
  await step(name, async () => {
    await open(mobile,`${BASE_URL}${url}`);
    await shot(mobile, name, true);
  });
}

await step('mobile-admin', async () => {
  await open(mobile,`${BASE_URL}/admin/login`);
  await mobile.fill('#admin-password', ADMIN_PASSWORD);
  await Promise.all([
    mobile.waitForURL('**/admin', { timeout: 15000 }),
    mobile.click('[data-admin-login] button[type="submit"]'),
  ]);
  await shot(mobile, 'mobile-admin', true);

  await open(mobile,`${BASE_URL}/admin/materials`);
  await shot(mobile, 'mobile-admin-materials', true);

  await open(mobile,`${BASE_URL}/admin/materials/new`);
  await shot(mobile, 'mobile-admin-material-form', true);

  await open(mobile,`${BASE_URL}/admin/courses`);
  await shot(mobile, 'mobile-admin-courses', true);
});

await step('mobile-logout-dialog', async () => {
  await open(mobile,`${BASE_URL}/menu`);
  await mobile.click('[data-logout]');
  await mobile.waitForSelector('#confirm-dialog[open]', { timeout: 5000 });
  await shot(mobile, 'mobile-logout-dialog');
  await mobile.click('[data-confirm-cancel]');
  await mobile.waitForFunction(() => !document.getElementById('confirm-dialog')?.open, { timeout: 5000 });
});

await browser.close();

console.log(`\nScreenshot tersimpan di: ${OUT_DIR}`);

if (problems.length > 0) {
  console.log('\nMasalah terdeteksi:');
  problems.forEach((problem) => console.log(`- ${problem}`));
  process.exitCode = 1;
} else {
  console.log('Tidak ada error console atau pageerror.');
}
