import { execute, query, transaction } from '../config/database.js';
import { assert } from '../utils/errors.js';

const GUEST_TTL_SECONDS = 60;

export async function createGuest(name) {
  const cleanName = String(name ?? '').trim().replace(/\s+/g, ' ');
  assert(cleanName.length >= 2 && cleanName.length <= 80, 'Nama harus 2–80 karakter.', 422, 'invalid_name');
  const result = await execute(
    `INSERT INTO users (name, faculty, major, semester, is_guest, last_active_at)
     VALUES (?, NULL, NULL, NULL, 1, NOW())`,
    [cleanName]
  );
  return { id: result.insertId, name: cleanName, major: null, semester: null };
}

export async function touchGuest(userId) {
  await execute('UPDATE users SET last_active_at = NOW() WHERE id = ? AND is_guest = 1', [userId]);
}

export async function deleteGuest(userId, expiredAfterSeconds = 0) {
  if (!userId) return;
  await transaction(async (connection) => {
    if (expiredAfterSeconds) {
      const [rows] = await connection.execute(
        `SELECT id FROM users
          WHERE id = ? AND is_guest = 1
            AND last_active_at < NOW() - INTERVAL ? SECOND
          LIMIT 1 FOR UPDATE`,
        [userId, expiredAfterSeconds]
      );
      if (!rows.length) return;
    }

    const [rooms] = await connection.execute('SELECT room_id FROM room_participants WHERE user_id = ?', [userId]);
    await connection.execute("DELETE FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data, '$.userId')) = ?", [String(userId)]);
    await connection.execute('DELETE FROM quiz_sessions WHERE user_id = ? AND EXISTS (SELECT 1 FROM users WHERE id = ? AND is_guest = 1)', [userId, userId]);
    await connection.execute('DELETE FROM users WHERE id = ? AND is_guest = 1', [userId]);

    if (rooms.length) {
      const roomIds = rooms.map((room) => room.room_id);
      const placeholders = roomIds.map(() => '?').join(', ');
      await connection.execute(
        `DELETE FROM study_rooms
          WHERE id IN (${placeholders})
            AND NOT EXISTS (SELECT 1 FROM room_participants rp WHERE rp.room_id = study_rooms.id)`,
        roomIds
      );
    }
  });
}

export async function deleteExpiredGuests() {
  const rows = await query(
    'SELECT id FROM users WHERE is_guest = 1 AND last_active_at < NOW() - INTERVAL ? SECOND LIMIT 100',
    [GUEST_TTL_SECONDS]
  );
  for (const row of rows) await deleteGuest(row.id, GUEST_TTL_SECONDS);
}

