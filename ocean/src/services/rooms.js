import { execute, one, query } from '../config/database.js';
import { AppError, assert } from '../utils/errors.js';

export async function getRoomForUser(roomId, userId) {
  const room = await one(
    `SELECT r.id, r.course_id, r.material_id, r.match_type, r.group_size, r.status,
            r.created_at, r.updated_at, r.ended_at,
            c.major, c.semester, c.course_code, c.course_name, c.lecturer_name,
            m.title AS material_title, m.meeting_number, m.cheat_sheet_md, m.file_url
       FROM study_rooms r
       JOIN room_participants rp ON rp.room_id = r.id AND rp.user_id = ?
       JOIN courses c ON c.id = r.course_id
       LEFT JOIN materials m ON m.id = r.material_id
      WHERE r.id = ?
      LIMIT 1`,
    [userId, roomId]
  );

  if (!room) {
    return null;
  }

  const participants = await query(
    `SELECT u.id, u.name, u.semester, u.major, rp.joined_at
       FROM room_participants rp
       JOIN users u ON u.id = rp.user_id
      WHERE rp.room_id = ?
      ORDER BY rp.joined_at ASC, u.name ASC`,
    [roomId]
  );

  const messages = await query(
    `SELECT *
       FROM (
             SELECT cm.id, cm.room_id, cm.sender_id, cm.message_type, cm.content, cm.created_at,
                    u.name AS sender_name
               FROM chat_messages cm
               JOIN users u ON u.id = cm.sender_id
              WHERE cm.room_id = ?
              ORDER BY cm.id DESC
              LIMIT 200
            ) recent
      ORDER BY id ASC`,
    [roomId]
  );

  return {
    room,
    participants,
    partner: participants.find((participant) => Number(participant.id) !== Number(userId)) ?? null,
    messages,
  };
}

export async function getRoomMemberSummary(roomId) {
  const room = await one(
    `SELECT id, group_size, status FROM study_rooms WHERE id = ? LIMIT 1`,
    [roomId]
  );

  if (!room) {
    return null;
  }

  const row = await one(
    `SELECT COUNT(*) AS member_count FROM room_participants WHERE room_id = ?`,
    [roomId]
  );

  return {
    roomId: room.id,
    count: Number(row?.member_count || 0),
    capacity: Number(room.group_size),
    status: room.status,
  };
}

export async function sendMessage({ roomId, userId, content, messageType = 'text' }) {
  const cleanType = ['text', 'snippet'].includes(messageType) ? messageType : 'text';
  const clean = String(content ?? '').replace(/\r\n/g, '\n').trim();
  const maxLength = cleanType === 'snippet' ? 4000 : 2000;

  assert(clean.length > 0, 'Pesan tidak boleh kosong.', 400, 'empty_message');
  assert(clean.length <= maxLength, `Pesan maksimal ${maxLength} karakter.`, 400, 'message_too_long');

  const access = await one(
    `SELECT r.status
       FROM study_rooms r
       JOIN room_participants rp ON rp.room_id = r.id
      WHERE r.id = ? AND rp.user_id = ?
      LIMIT 1`,
    [roomId, userId]
  );

  if (!access) {
    throw new AppError('Kamu bukan peserta ruang ini.', 403, 'forbidden');
  }

  if (access.status !== 'active') {
    throw new AppError('Sesi belajar sudah selesai.', 409, 'room_ended');
  }

  const result = await execute(
    `INSERT INTO chat_messages (room_id, sender_id, message_type, content)
     VALUES (?, ?, ?, ?)`,
    [roomId, userId, cleanType, clean]
  );

  await execute('UPDATE study_rooms SET updated_at = NOW() WHERE id = ?', [roomId]);

  return one(
    `SELECT cm.id, cm.room_id, cm.sender_id, cm.message_type, cm.content, cm.created_at,
            u.name AS sender_name
       FROM chat_messages cm
       JOIN users u ON u.id = cm.sender_id
      WHERE cm.id = ?
      LIMIT 1`,
    [result.insertId]
  );
}

export async function endRoom(roomId, userId) {
  const access = await one(
    `SELECT r.id, r.status
       FROM study_rooms r
       JOIN room_participants rp ON rp.room_id = r.id
      WHERE r.id = ? AND rp.user_id = ?
      LIMIT 1`,
    [roomId, userId]
  );

  if (!access) {
    throw new AppError('Kamu bukan peserta ruang ini.', 403, 'forbidden');
  }

  if (access.status === 'active') {
    await execute(
      `UPDATE study_rooms SET status = 'ended', ended_at = NOW(), updated_at = NOW() WHERE id = ?`,
      [roomId]
    );

    const sender = await one(
      `SELECT user_id FROM room_participants WHERE room_id = ? ORDER BY joined_at ASC LIMIT 1`,
      [roomId]
    );

    if (sender) {
      await execute(
        `INSERT INTO chat_messages (room_id, sender_id, message_type, content)
         VALUES (?, ?, 'system', 'Sesi belajar telah diselesaikan. Percakapan tetap tersimpan sebagai riwayat.')`,
        [roomId, sender.user_id]
      );
    }
  }

  return { roomId };
}

export async function listRoomSummaries(userId, limit = 20) {
  return query(
    `SELECT r.id, r.match_type, r.status, r.created_at, r.updated_at, r.ended_at,
            c.course_name, c.course_code, m.title AS material_title,
            GROUP_CONCAT(u.name ORDER BY u.name SEPARATOR ', ') AS partner_names,
            (SELECT cm.content FROM chat_messages cm
              WHERE cm.room_id = r.id ORDER BY cm.id DESC LIMIT 1) AS last_message,
            (SELECT cm.created_at FROM chat_messages cm
              WHERE cm.room_id = r.id ORDER BY cm.id DESC LIMIT 1) AS last_message_at,
            (SELECT COUNT(*) FROM chat_messages cm
              WHERE cm.room_id = r.id AND cm.message_type <> 'system') AS message_count
       FROM study_rooms r
       JOIN room_participants rp ON rp.room_id = r.id AND rp.user_id = ?
       JOIN courses c ON c.id = r.course_id
       LEFT JOIN materials m ON m.id = r.material_id
       JOIN room_participants rp2 ON rp2.room_id = r.id AND rp2.user_id <> ?
       JOIN users u ON u.id = rp2.user_id
      GROUP BY r.id
      ORDER BY (r.status = 'active') DESC, r.updated_at DESC
      LIMIT ?`,
    [userId, userId, limit]
  );
}