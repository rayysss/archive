/**
 * Publikasi folder proyek ke repo archive.
 *
 *   npm run publish
 *   npm run publish -- "pesan commit kustom"
 *
 * Yang terjadi:
 *   1. Menyiapkan salinan repo di OCEAN_ARCHIVE_DIR (default ~/archive-repo),
 *      melakukan clone pada pemakaian pertama.
 *   2. Menyalin isi folder proyek ke <repo>/ocean tanpa berkas rahasia,
 *      dependensi, backup, log, dan PDF hasil generate.
 *   3. Commit lalu push ke branch OCEAN_ARCHIVE_BRANCH (default main).
 *
 * Yang TIDAK pernah dikirim: .env, node_modules/, backups/, *.log, dan
 * PDF hasil upload di public/files/ maupun public/uploads/pdfs/.
 * Berkas di luar folder proyek juga tidak disentuh.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(__dirname, '..');
const remoteUrl = 'https://github.com/rayysss/archive.git';
const repoDir = path.resolve(
  process.env.OCEAN_ARCHIVE_DIR || path.join(os.homedir(), 'archive-repo')
);
const targetDir = path.join(repoDir, 'ocean');
const branch = (process.env.OCEAN_ARCHIVE_BRANCH || 'main').trim();
const customMessage = process.argv.slice(2).join(' ').trim();

const ignoredDirs = new Set(['node_modules', 'backups', '.git']);
const ignoredFiles = new Set(['.env', '.DS_Store']);

function log(message) {
  console.log(`[publish] ${message}`);
}

function fail(message) {
  console.error(`[publish] ${message}`);
  process.exit(1);
}

function git(args, options = {}) {
  return execFileSync('git', args, {
    cwd: repoDir,
    encoding: 'utf8',
    ...options,
  });
}

function shouldCopy(src) {
  const name = path.basename(src);

  if (ignoredDirs.has(name) || ignoredFiles.has(name)) return false;
  if (name.endsWith('.log')) return false;

  const normalized = src.split(path.sep).join('/');
  const isGeneratedPdf =
    name.toLowerCase().endsWith('.pdf') &&
    (normalized.includes('/public/files/') || normalized.includes('/public/uploads/pdfs/'));

  return !isGeneratedPdf;
}

// Jangan sampai salinan berada di dalam proyek atau sebaliknya.
if (
  repoDir === projectDir ||
  repoDir.startsWith(projectDir + path.sep) ||
  projectDir.startsWith(repoDir + path.sep)
) {
  fail('Folder salinan tidak boleh berada di dalam folder proyek (atau sebaliknya).');
}

// 1. Siapkan salinan repo.
if (!fs.existsSync(path.join(repoDir, '.git'))) {
  if (fs.existsSync(repoDir) && fs.readdirSync(repoDir).length > 0) {
    fail(
      `Folder ${repoDir} sudah ada tetapi bukan repo git. Kosongkan folder itu atau set OCEAN_ARCHIVE_DIR ke lokasi lain.`
    );
  }

  log(`Clone ${remoteUrl} -> ${repoDir}`);
  execFileSync('git', ['clone', remoteUrl, repoDir], { stdio: 'inherit' });
}

const configuredRemote = git(['remote', 'get-url', 'origin']).trim();

if (configuredRemote !== remoteUrl) {
  fail(`Remote origin di ${repoDir} adalah ${configuredRemote}, bukan ${remoteUrl}.`);
}

const currentBranch = git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();

if (currentBranch !== branch) {
  log(`Pindah ke branch ${branch}`);
  git(['checkout', branch], { stdio: 'inherit' });
}

// Selaraskan dengan perubahan yang dibuat langsung di GitHub, bila ada.
try {
  git(['fetch', 'origin', branch], { stdio: 'inherit' });
  const behind = git(['rev-list', '--count', `HEAD..origin/${branch}`]).trim();

  if (behind !== '0') {
    log(`Menyelaraskan ${behind} commit dari origin/${branch}`);
    git(['merge', '--ff-only', `origin/${branch}`], { stdio: 'inherit' });
  }
} catch {
  log(`Peringatan: gagal menyelaraskan dengan origin/${branch}. Push bisa ditolak; lihat pesan di akhir.`);
}

// 2. Salin proyek ke <repo>/ocean.
log(`Salin ${projectDir} -> ${targetDir}`);
fs.rmSync(targetDir, { recursive: true, force: true });
fs.cpSync(projectDir, targetDir, { recursive: true, filter: shouldCopy });

for (const forbidden of ['.env', 'node_modules']) {
  if (fs.existsSync(path.join(targetDir, forbidden))) {
    fail(`Berkas terlarang ikut tersalin: ${forbidden}. Publikasi dibatalkan.`);
  }
}

// 3. Commit bila ada perubahan.
git(['add', '-A']);
const status = git(['status', '--porcelain']).trim();

if (!status) {
  log('Tidak ada perubahan untuk dipublikasikan.');
  process.exit(0);
}

const changed = status.split(/\r?\n/).length;
const stamp = new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
const message = customMessage || `chore: sync ocean (${stamp})`;

git(['-c', 'core.autocrlf=false', 'commit', '-m', message], { stdio: 'inherit' });

// 4. Push.
log(`Push ${changed} perubahan ke origin/${branch}`);
try {
  execFileSync('git', ['push', 'origin', branch], {
    cwd: repoDir,
    stdio: 'inherit',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
} catch {
  fail(
    'Push gagal. Jika riwayat remote berubah, jalankan:\n' +
      `  git -C "${repoDir}" pull --rebase\n` +
      'lalu ulangi npm run publish. Jika masalahnya autentikasi, jalankan git push manual sekali untuk masuk.'
  );
}

const revision = git(['log', '-1', '--pretty=format:%h %s']).trim();
log(`Selesai: ${revision}`);
log(`Lihat: https://github.com/rayysss/archive/tree/${branch}/ocean`);