/**
 * Menjalankan tunnel Cloudflare untuk demo sementara.
 *
 *   npm run tunnel        -> buat tunnel baru, cetak link yang sudah diverifikasi
 *   npm run tunnel:stop   -> hentikan tunnel yang berjalan
 *
 * Tunnel dijalankan sebagai proses terpisah (detached), jadi perintah ini
 * selesai tanpa mematikan tunnel. Log disimpan di .tunnel.log dan link
 * terakhir di .tunnel-url.txt.
 *
 * Prasyarat: server aplikasi sudah berjalan (npm start) pada PORT yang sama.
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(__dirname, '..');
const logPath = path.join(projectDir, '.tunnel.log');
const urlPath = path.join(projectDir, '.tunnel-url.txt');
const port = Number(process.env.PORT || 3001);
const urlPattern = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;

function log(message) {
  console.log(`[tunnel] ${message}`);
}

function stopTunnel() {
  if (process.platform === 'win32') {
    const result = spawnSync('taskkill', ['/IM', 'cloudflared.exe', '/F'], { encoding: 'utf8' });
    const output = `${result.stdout || ''}${result.stderr || ''}`.trim();

    if (result.status === 0) {
      log('Tunnel dihentikan.');
    } else if (/not found|tidak ditemukan|no running instance/i.test(output)) {
      log('Tidak ada tunnel yang berjalan.');
    } else {
      log(`Gagal menghentikan: ${output || 'tanpa pesan'}`);
    }
  } else {
    spawnSync('pkill', ['-f', 'cloudflared tunnel'], { encoding: 'utf8' });
    log('Perintah pkill dijalankan.');
  }

  for (const file of [urlPath, logPath]) {
    fs.rmSync(file, { force: true });
  }
}

function resolveBinary() {
  const candidates = [
    process.env.CLOUDFLARED_BIN,
    'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',
    'C:\\Program Files\\cloudflared\\cloudflared.exe',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return 'cloudflared';
}

function portIsOpen() {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    const done = (value) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(value);
    };

    socket.setTimeout(2500);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForUrl(timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const text = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '';
    const match = text.match(urlPattern);

    if (match) {
      return match[0];
    }

    await sleep(1000);
  }

  return null;
}

async function verify(url, attempts = 8) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(`${url}/healthz`, { signal: AbortSignal.timeout(8000) });
      const body = await response.text();

      if (response.ok && body.includes('"ok":true')) {
        return { ok: true, status: response.status, body: body.trim(), attempt };
      }
    } catch {
      // Propagasi DNS quick tunnel kadang butuh beberapa detik.
    }

    await sleep(4000);
  }

  return { ok: false };
}

async function start() {
  if (process.argv.includes('--stop')) {
    stopTunnel();
    return;
  }

  if (!(await portIsOpen())) {
    log(`Port ${port} belum menerima koneksi. Jalankan server lebih dulu:`);
    log('  npm start');
    process.exitCode = 1;
    return;
  }

  stopTunnel();

  const binary = resolveBinary();
  log(`Menjalankan ${binary}`);

  fs.writeFileSync(logPath, '');
  const output = fs.openSync(logPath, 'a');
  const child = spawn(
    binary,
    ['tunnel', '--url', `http://localhost:${port}`, '--no-autoupdate'],
    { detached: true, stdio: ['ignore', output, output], windowsHide: true }
  );

  child.unref();
  log(`Proses tunnel PID ${child.pid}`);

  const url = await waitForUrl();

  if (!url) {
    log('Link belum muncul dalam 60 detik. Periksa .tunnel.log.');
    process.exitCode = 1;
    return;
  }

  log(`Link terdeteksi: ${url}`);
  log('Menunggu sampai bisa dibuka dari internet...');

  const result = await verify(url);

  if (!result.ok) {
    log('Link belum merespons. Coba cek manual dengan:');
    log(`  curl.exe -sS ${url}/healthz`);
    fs.writeFileSync(urlPath, `${url}\n`);
    process.exitCode = 1;
    return;
  }

  fs.writeFileSync(urlPath, `${url}\n`);

  log(`Siap dipakai (percobaan ke-${result.attempt}): ${url}`);
  log(`Healthcheck: ${result.body}`);
  log('Bagikan link tersebut. Hentikan dengan: npm run tunnel:stop');
}

start().catch((error) => {
  console.error('[tunnel] Gagal:', error.message);
  process.exitCode = 1;
});
