import { query } from '../config/database.js';
import { prodiNames, facultyForProdi } from '../config/index.js';

/**
 * Escape karakter khusus LIKE agar kata kunci pengguna tidak berfungsi
 * sebagai wildcard.
 */
function escapeLike(value) {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

/**
 * Saran identitas untuk mengisi fakultas dan prodi.
 * Hasil dikelompokkan agar satu mahasiswa tidak muncul berkali-kali.
 */
export async function suggestIdentities(term) {
  const clean = String(term ?? '').trim().slice(0, 80);

  if (clean.length < 3) {
    return [];
  }

  const contains = `%${escapeLike(clean)}%`;
  const prefix = `${escapeLike(clean)}%`;

  const rows = await query(
    `SELECT name, major, semester, MAX(last_active_at) AS last_active
       FROM users
      WHERE name LIKE ? ESCAPE '\\\\'
        AND major IN (?, ?)
      GROUP BY name, major, semester
      ORDER BY (name = ?) DESC, (name LIKE ? ESCAPE '\\\\') DESC, last_active DESC
      LIMIT 5`,
    [contains, ...prodiNames, clean, prefix]
  );

  return rows.map((row) => ({
    name: row.name,
    major: row.major,
    semester: Number(row.semester),
    faculty: facultyForProdi(row.major),
  }));
}