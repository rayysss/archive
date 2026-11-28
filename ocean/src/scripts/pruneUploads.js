import fs from 'node:fs';
import path from 'node:path';
import { query, pool } from '../config/database.js';
import { uploadDir } from '../services/uploads.js';

/**
 * Menghapus PDF di public/uploads/pdfs yang tidak lagi dirujuk
 * materials.file_url. Jalankan saat server berhenti atau sepi.
 *
 *   npm run uploads:prune
 *   npm run uploads:prune -- --dry
 */

const dry = process.argv.includes('--dry');

async function main() {
  await fs.promises.mkdir(uploadDir, { recursive: true });
  const entries = await fs.promises.readdir(uploadDir, { withFileTypes: true });
  const rows = await query('SELECT file_url FROM materials WHERE file_url LIKE ?', ['/uploads/pdfs/%']);
  const referenced = new Set(rows.map((row) => path.basename(String(row.file_url))));

  let removed = 0;
  let kept = 0;

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.pdf') || entry.name.startsWith('.')) {
      continue;
    }

    if (referenced.has(entry.name)) {
      kept += 1;
      continue;
    }

    removed += 1;

    if (dry) {
      console.log(`[prune] (dry) akan hapus ${entry.name}`);
      continue;
    }

    await fs.promises.unlink(path.join(uploadDir, entry.name));
    console.log(`[prune] dihapus ${entry.name}`);
  }

  console.log(`[prune] ${kept} file dipakai, ${removed} file yatim${dry ? ' (dry run)' : ''}.`);
}

main()
  .catch((error) => {
    console.error('[prune] Gagal:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end().catch(() => {}));