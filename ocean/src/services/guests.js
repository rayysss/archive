import { execute, one, query, transaction } from '../config/database.js';
import { assert } from '../utils/errors.js';

const GUEST_TTL_SECONDS = 60;

export function normalizeGuestName(value) {
  const key = String(value ?? '')
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase('id-ID')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

  assert(key.length >= 2 && key.length <= 80, 'Nama harus berisi 2–80 huruf atau angka.', 422, 'invalid_name');
  return key;
}

export async function createGuest(name) {
  const key = normalizeGuestName(name);

  const existing = await one('SELECT id FROM users WHERE guest_key = ? LIMIT 1', [key]);
  if (existing) {
    await touchGuest(existing.id);
    const stillExists = await one('SELECT id FROM users WHERE id = ? AND guest_key = ? LIMIT 1', [existing.id, key]);
    if (stillExists) return { id: existing.id, name: key, major: null, semester: null };
  }

  const legacy = await one(
    `SELECT id FROM users
      WHERE is_guest = 1 AND guest_key IS NULL
        AND LOWER(REPLACE(TRIM(name), ' ', '-')) = ?
      ORDER BY last_active_at DESC, id DESC
      LIMIT 1`,
    [key]
  );

  if (legacy) {
    try {
      const updated = await execute(
        `UPDATE users SET name = ?, guest_key = ?, last_active_at = NOW()
          WHERE id = ? AND is_guest = 1 AND guest_key IS NULL`,
        [key, key, legacy.id]
      );
      if (updated.affectedRows) {
        return { id: legacy.id, name: key, major: null, semester: null };
      }
    } catch (error) {
      if (error?.code !== 'ER_DUP_ENTRY') throw error;
    }
  }

  const result = await execute(
    `INSERT INTO users (name, guest_key, faculty, major, semester, is_guest, last_active_at)
     VALUES (?, ?, NULL, NULL, NULL, 1, NOW())
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), last_active_at = NOW()`,
    [key, key]
  );
  return { id: result.insertId, name: key, major: null, semester: null };
}

export async function touchGuest(userId) {
  await execute('UPDATE users SET last_active_at = NOW() WHERE id = ? AND is_guest = 1', [userId]);
}

async function hasSavedActivity(connection, userId) {
  const [rows] = await connection.execute(
    `SELECT EXISTS (SELECT 1 FROM quiz_sessions WHERE user_id = ?) OR
            EXISTS (SELECT 1 FROM room_participants WHERE user_id = ?) OR
            EXISTS (SELECT 1 FROM chat_messages WHERE sender_id = ?) AS has_activity`,
    [userId, userId, userId]
  );
  return Boolean(rows[0]?.has_activity);
}

async function deleteGuestData(connection, userId) {
  const [rooms] = await connection.execute('SELECT room_id FROM room_participants WHERE user_id = ?', [userId]);
  await connection.execute("DELETE FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data, '$.userId')) = ?", [String(userId)]);
  await connection.execute('DELETE FROM quiz_sessions WHERE user_id = ?', [userId]);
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
}

export async function endGuestSession(userId) {
  if (!userId) return;
  await transaction(async (connection) => {
    const [users] = await connection.execute('SELECT id FROM users WHERE id = ? AND is_guest = 1 FOR UPDATE', [userId]);
    if (!users.length) return;

    if (await hasSavedActivity(connection, userId)) {
      await connection.execute(
        `UPDATE match_requests SET status = 'cancelled'
          WHERE user_id = ? AND status IN ('searching', 'offered')`,
        [userId]
      );
      await connection.execute(
        `UPDATE match_offers mo JOIN match_requests mr ON mr.id = mo.request_id
            SET mo.status = 'declined'
          WHERE mr.user_id = ? AND mo.status = 'pending'`,
        [userId]
      );
      await connection.execute(
        `UPDATE match_offers SET status = 'declined'
          WHERE candidate_user_id = ? AND status = 'pending'`,
        [userId]
      );
      return;
    }

    await deleteGuestData(connection, userId);
  });
}

export async function deleteExpiredGuests() {
  const rows = await query(
    `SELECT u.id FROM users u
      WHERE u.is_guest = 1
        AND u.last_active_at < NOW() - INTERVAL ? SECOND
        AND NOT EXISTS (SELECT 1 FROM quiz_sessions qs WHERE qs.user_id = u.id)
        AND NOT EXISTS (SELECT 1 FROM room_participants rp WHERE rp.user_id = u.id)
        AND NOT EXISTS (SELECT 1 FROM chat_messages cm WHERE cm.sender_id = u.id)
      LIMIT 100`,
    [GUEST_TTL_SECONDS]
  );
  for (const row of rows) {
    await transaction(async (connection) => {
      const [users] = await connection.execute(
        `SELECT id FROM users
          WHERE id = ? AND is_guest = 1
            AND last_active_at < NOW() - INTERVAL ? SECOND
          LIMIT 1 FOR UPDATE`,
        [row.id, GUEST_TTL_SECONDS]
      );
      if (!users.length || await hasSavedActivity(connection, row.id)) return;
      await deleteGuestData(connection, row.id);
    });
  }
}

