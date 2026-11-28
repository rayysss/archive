import { execute, one, query, transaction } from '../config/database.js';
import { AppError, assert } from '../utils/errors.js';

function activeRoomExistsSql(alias = 'u') {
  return `NOT EXISTS (
    SELECT 1
      FROM room_participants rp1
      JOIN room_participants rp2 ON rp2.room_id = rp1.room_id
      JOIN study_rooms sr ON sr.id = rp1.room_id
     WHERE rp1.user_id = ? AND rp2.user_id = ${alias}.id AND sr.status = 'active'
  )`;
}

const GROUP_MIN = 3;
const GROUP_MAX = 5;

function normalizeGroupSize(value) {
  const size = Number(value);

  if (size === 2) {
    return 2;
  }

  if ([GROUP_MIN, 4, GROUP_MAX].includes(size)) {
    return size;
  }

  return 2;
}

async function getCourse(courseId) {
  return one(
    `SELECT id, faculty, major, semester, course_code, course_name, lecturer_name
       FROM courses WHERE id = ? LIMIT 1`,
    [courseId]
  );
}

async function getMaterial(materialId, courseId) {
  if (!materialId) {
    return null;
  }

  const material = await one(
    `SELECT id, course_id, meeting_number, title FROM materials WHERE id = ? LIMIT 1`,
    [materialId]
  );

  assert(material, 'Materi yang dipilih tidak ditemukan.', 400, 'material_not_found');
  assert(
    Number(material.course_id) === Number(courseId),
    'Materi tidak termasuk dalam mata kuliah yang dipilih.',
    400,
    'material_mismatch'
  );

  return material;
}

async function createRoomForPair({
  userId,
  candidateId,
  courseId,
  materialId,
  matchType,
  groupSize,
  requestId,
  candidateRequestId,
  systemMessage,
}) {
  assert(candidateRequestId, 'Permintaan partner kandidat tidak tersedia.', 409, 'candidate_unavailable');

  const roomId = await transaction(async (connection) => {
    const [requests] = await connection.query(
      `SELECT id, user_id, status FROM match_requests
        WHERE id IN (?, ?)
        FOR UPDATE`,
      [requestId, candidateRequestId]
    );

    const own = requests.find((row) => Number(row.id) === Number(requestId));
    const candidate = requests.find((row) => Number(row.id) === Number(candidateRequestId));

    if (
      !own ||
      !candidate ||
      !['searching', 'offered'].includes(own.status) ||
      !['searching', 'offered'].includes(candidate.status)
    ) {
      throw new AppError(
        'Kandidat sudah tidak tersedia. Silakan cari partner lagi.',
        409,
        'candidate_unavailable'
      );
    }

    const [duplicate] = await connection.query(
      `SELECT 1
         FROM room_participants rp1
         JOIN room_participants rp2 ON rp2.room_id = rp1.room_id
         JOIN study_rooms sr ON sr.id = rp1.room_id
        WHERE rp1.user_id = ? AND rp2.user_id = ? AND sr.status = 'active'
        LIMIT 1`,
      [userId, candidateId]
    );

    if (duplicate.length) {
      throw new AppError('Kalian sudah memiliki ruang belajar aktif.', 409, 'room_exists');
    }

    const [roomResult] = await connection.execute(
      `INSERT INTO study_rooms (course_id, material_id, match_type, group_size)
       VALUES (?, ?, ?, ?)`,
      [courseId, materialId ?? null, matchType, Math.max(2, Math.min(GROUP_MAX, Number(groupSize) || 2))]
    );

    const newRoomId = roomResult.insertId;

    await connection.execute(
      `INSERT INTO room_participants (room_id, user_id) VALUES (?, ?), (?, ?)`,
      [newRoomId, userId, newRoomId, candidateId]
    );

    await connection.execute(
      `UPDATE match_requests SET status = 'matched'
        WHERE id IN (?, ?)`,
      [requestId, candidateRequestId]
    );

    await connection.execute(
      `UPDATE match_requests SET status = 'cancelled'
        WHERE user_id IN (?, ?) AND status IN ('searching', 'offered')
          AND id NOT IN (?, ?)`,
      [userId, candidateId, requestId, candidateRequestId]
    );

    await connection.execute(
      `UPDATE match_offers mo
         JOIN match_requests mr ON mr.id = mo.request_id
          SET mo.status = 'declined'
        WHERE mo.status = 'pending'
          AND (mo.candidate_user_id IN (?, ?) OR mr.user_id IN (?, ?))`,
      [userId, candidateId, userId, candidateId]
    );

    await connection.execute(
      `INSERT INTO chat_messages (room_id, sender_id, message_type, content)
       VALUES (?, ?, 'system', ?)`,
      [newRoomId, userId, systemMessage]
    );

    return newRoomId;
  });

  return roomId;
}

async function findJoinableGroupRoom({ userId, courseId, materialId }) {
  return one(
    `SELECT r.id, r.group_size, r.course_id, r.material_id,
            (SELECT COUNT(*) FROM room_participants rp WHERE rp.room_id = r.id) AS member_count
       FROM study_rooms r
      WHERE r.status = 'active'
        AND r.group_size >= ?
        AND r.course_id = ?
        AND r.material_id <=> ?
        AND (SELECT COUNT(*) FROM room_participants rp WHERE rp.room_id = r.id) < r.group_size
        AND NOT EXISTS (
              SELECT 1 FROM room_participants own
               WHERE own.room_id = r.id AND own.user_id = ?
            )
      ORDER BY r.created_at ASC
      LIMIT 1`,
    [GROUP_MIN, courseId, materialId ?? null, userId]
  );
}

async function groupCandidates({ userId, requestId, courseId, materialId, semester, limit }) {
  return query(
    `SELECT mr.id AS candidate_request_id, mr.user_id, u.name, u.semester, u.major
       FROM match_requests mr
       JOIN users u ON u.id = mr.user_id
      WHERE mr.id <> ?
        AND mr.user_id <> ?
        AND mr.status = 'searching'
        AND mr.course_id = ?
        AND mr.material_id <=> ?
        AND mr.semester = ?
        AND mr.group_size >= ?
        AND u.last_active_at >= NOW() - INTERVAL 7 DAY
        AND ${activeRoomExistsSql()}
      ORDER BY mr.created_at ASC
      LIMIT ?`,
    [requestId, userId, courseId, materialId ?? null, semester, GROUP_MIN, userId, limit]
  );
}

async function createGroupRoom({
  user,
  userId,
  requestId,
  candidates,
  courseId,
  materialId,
  capacity,
}) {
  const selected = candidates.slice(0, Math.max(0, capacity - 1));

  if (selected.length === 0) {
    throw new AppError('Belum cukup anggota untuk membentuk grup.', 409, 'not_enough_members');
  }

  const requestIds = [requestId, ...selected.map((row) => row.candidate_request_id)];
  const userIds = [userId, ...selected.map((row) => Number(row.user_id))];
  const placeholders = requestIds.map(() => '?').join(', ');
  const participantValues = userIds.map(() => '(?, ?)').join(', ');

  return transaction(async (connection) => {
    const [requests] = await connection.query(
      `SELECT id, user_id, status FROM match_requests
        WHERE id IN (${placeholders})
        FOR UPDATE`,
      requestIds
    );

    const active = requests.filter((row) => ['searching', 'offered'].includes(row.status));

    if (active.length !== requestIds.length) {
      throw new AppError(
        'Sebagian anggota sudah tidak tersedia. Silakan cari grup lagi.',
        409,
        'candidate_unavailable'
      );
    }

    const [roomResult] = await connection.execute(
      `INSERT INTO study_rooms (course_id, material_id, match_type, group_size)
       VALUES (?, ?, ?, ?)`,
      [courseId, materialId ?? null, materialId ? 'exact_material' : 'course_level_offer', capacity]
    );

    const roomId = roomResult.insertId;
    const participantParams = [];

    for (const id of userIds) {
      participantParams.push(roomId, id);
    }

    await connection.execute(
      `INSERT INTO room_participants (room_id, user_id) VALUES ${participantValues}`,
      participantParams
    );

    await connection.query(
      `UPDATE match_requests SET status = 'matched' WHERE id IN (${placeholders})`,
      requestIds
    );

    await connection.query(
      `UPDATE match_requests SET status = 'cancelled'
        WHERE user_id IN (${userIds.map(() => '?').join(', ')})
          AND status IN ('searching', 'offered')
          AND id NOT IN (${placeholders})`,
      [...userIds, ...requestIds]
    );

    await connection.query(
      `UPDATE match_offers mo
         JOIN match_requests mr ON mr.id = mo.request_id
          SET mo.status = 'declined'
        WHERE mo.status = 'pending'
          AND (mo.candidate_user_id IN (${userIds.map(() => '?').join(', ')})
            OR mr.user_id IN (${userIds.map(() => '?').join(', ')}))`,
      [...userIds, ...userIds]
    );

    await connection.execute(
      `INSERT INTO chat_messages (room_id, sender_id, message_type, content)
       VALUES (?, ?, 'system', ?)`,
      [
        roomId,
        userId,
        `Grup belajar terbentuk dengan ${userIds.length} anggota. Mulai dengan perkenalan singkat, lalu tentukan bagian materi yang ingin dibahas.`,
      ]
    );

    return {
      roomId,
      capacity,
      participants: [
        { id: userId, name: user.name },
        ...selected.map((row) => ({ id: Number(row.user_id), name: row.name })),
      ],
      notifyUserIds: selected.map((row) => Number(row.user_id)),
    };
  });
}

export async function joinGroupRoom(user, roomId, requestId) {
  return transaction(async (connection) => {
    const [rooms] = await connection.query(
      `SELECT id, course_id, material_id, group_size, status
         FROM study_rooms WHERE id = ? FOR UPDATE`,
      [roomId]
    );

    const room = rooms[0];

    if (!room) {
      throw new AppError('Ruang belajar tidak ditemukan.', 404, 'room_not_found');
    }

    if (room.status !== 'active') {
      throw new AppError('Ruang belajar ini sudah selesai.', 409, 'room_ended');
    }

    if (Number(room.group_size) < GROUP_MIN) {
      throw new AppError('Ruang ini bukan grup belajar.', 409, 'not_a_group');
    }

    const [requests] = await connection.query(
      `SELECT id, user_id, course_id, material_id, status
         FROM match_requests WHERE id = ? AND user_id = ? FOR UPDATE`,
      [requestId, user.id]
    );

    const request = requests[0];

    if (!request || !['searching', 'offered'].includes(request.status)) {
      throw new AppError('Permintaan partner sudah tidak aktif.', 409, 'request_inactive');
    }

    const sameCourse = Number(request.course_id) === Number(room.course_id);
    const sameMaterial = (request.material_id ?? null) === (room.material_id ?? null);

    if (!sameCourse || !sameMaterial) {
      throw new AppError('Ruang ini membahas materi yang berbeda.', 409, 'room_mismatch');
    }

    const [counts] = await connection.query(
      `SELECT COUNT(*) AS member_count FROM room_participants WHERE room_id = ?`,
      [roomId]
    );

    const memberCount = Number(counts[0]?.member_count || 0);

    const [existing] = await connection.query(
      `SELECT 1 FROM room_participants WHERE room_id = ? AND user_id = ? LIMIT 1`,
      [roomId, user.id]
    );

    if (existing.length) {
      return { roomId, memberCount, capacity: Number(room.group_size), message: null };
    }

    if (memberCount >= Number(room.group_size)) {
      throw new AppError('Ruang grup sudah penuh.', 409, 'room_full');
    }

    await connection.execute(
      `INSERT INTO room_participants (room_id, user_id) VALUES (?, ?)`,
      [roomId, user.id]
    );

    await connection.execute(
      `UPDATE match_requests SET status = 'matched' WHERE id = ?`,
      [requestId]
    );

    await connection.execute(
      `UPDATE match_requests SET status = 'cancelled'
        WHERE user_id = ? AND status IN ('searching', 'offered') AND id <> ?`,
      [user.id, requestId]
    );

    await connection.execute(
      `UPDATE match_offers SET status = 'declined'
        WHERE candidate_user_id = ? AND status = 'pending'`,
      [user.id]
    );

    const nextCount = memberCount + 1;
    const result = await connection.execute(
      `INSERT INTO chat_messages (room_id, sender_id, message_type, content)
       VALUES (?, ?, 'system', ?)`,
      [
        roomId,
        user.id,
        `${user.name} bergabung. Grup kini berisi ${nextCount}/${room.group_size} anggota.`,
      ]
    );

    const [messages] = await connection.query(
      `SELECT cm.id, cm.room_id, cm.sender_id, cm.message_type, cm.content, cm.created_at,
              u.name AS sender_name
         FROM chat_messages cm
         JOIN users u ON u.id = cm.sender_id
        WHERE cm.id = ? LIMIT 1`,
      [result.insertId]
    );

    return {
      roomId,
      memberCount: nextCount,
      capacity: Number(room.group_size),
      message: messages[0] ?? null,
    };
  });
}

async function findExactCandidate({ userId, requestId, courseId, materialId, semester, groupSize, materialTitle, courseName }) {
  if (!materialId) {
    return null;
  }

  const candidate = await one(
    `SELECT mr.id AS candidate_request_id,
            u.id AS candidate_user_id, u.name, u.semester, u.major,
            c.course_name, m.title AS material_title
       FROM match_requests mr
       JOIN users u ON u.id = mr.user_id
       JOIN courses c ON c.id = mr.course_id
       LEFT JOIN materials m ON m.id = mr.material_id
      WHERE mr.status = 'searching'
        AND mr.user_id <> ?
        AND mr.course_id = ?
        AND mr.material_id = ?
        AND mr.semester = ?
        AND u.last_active_at >= NOW() - INTERVAL 7 DAY
        AND ${activeRoomExistsSql()}
      ORDER BY mr.created_at ASC
      LIMIT 1`,
    [userId, courseId, materialId, semester, userId]
  );

  if (!candidate) {
    return null;
  }

  const roomId = await createRoomForPair({
    userId,
    candidateId: candidate.candidate_user_id,
    courseId,
    materialId,
    matchType: 'exact_material',
    groupSize,
    requestId,
    candidateRequestId: candidate.candidate_request_id,
    systemMessage:
      `Match ditemukan! ${candidate.name} juga mempelajari "${materialTitle}" pada ${courseName}. ` +
      'Mulai dengan menyapa dan samakan bagian yang ingin dibahas.',
  });

  return {
    roomId,
    candidateUserId: candidate.candidate_user_id,
    partner: {
      name: candidate.name,
      semester: candidate.semester,
      courseName: candidate.course_name,
      materialTitle: candidate.material_title,
    },
    matchType: 'exact_material',
  };
}

async function fallbackCandidates({ userId, requestId, courseId, materialId, semester, major }) {
  const rows = await query(
    `SELECT u.id AS candidate_user_id, u.name, u.semester, u.major,
            cr.id AS candidate_request_id,
            cr.course_id AS candidate_course_id,
            cr.material_id AS candidate_material_id,
            cc.course_name AS candidate_course_name,
            cm.title AS candidate_material_title
       FROM users u
       LEFT JOIN match_requests cr
              ON cr.user_id = u.id
             AND cr.status IN ('searching', 'offered')
             AND cr.id = (
                   SELECT MAX(x.id) FROM match_requests x
                    WHERE x.user_id = u.id AND x.status IN ('searching', 'offered')
                 )
       LEFT JOIN courses cc ON cc.id = cr.course_id
       LEFT JOIN materials cm ON cm.id = cr.material_id
      WHERE u.id <> ?
        AND u.last_active_at >= NOW() - INTERVAL 7 DAY
        AND cr.id IS NOT NULL
        AND u.semester <= ?
        AND cr.semester <= ?
        AND (cr.course_id = ? OR (u.major = ? AND u.semester = ?))
        AND ${activeRoomExistsSql()}
        AND NOT EXISTS (
              SELECT 1 FROM match_offers mo
               WHERE mo.request_id = ? AND mo.candidate_user_id = u.id
            )
      ORDER BY (cr.course_id = ?) DESC, u.semester DESC, cr.created_at ASC
      LIMIT 8`,
    [
      userId,
      semester,
      semester,
      courseId,
      major,
      semester,
      userId,
      requestId,
      courseId,
    ]
  );

  const seen = new Set();
  const candidates = [];

  for (const row of rows) {
    if (seen.has(row.candidate_user_id)) {
      continue;
    }
    seen.add(row.candidate_user_id);
    candidates.push(row);
  }

  return candidates;
}

function buildOffer(row, { materialTitle, courseName, courseId }) {
  const sameCourse = Number(row.candidate_course_id) === Number(courseId);
  const targetTopic = materialTitle || courseName || 'topik ini';
  const candidateTopic = row.candidate_material_title
    ? ` · ${row.candidate_material_title}`
    : '';

  const reason = row.candidate_course_id && Number(row.candidate_course_id) > 0
    ? `Belum ada yang membahas ${targetTopic}, tetapi ${row.name} semester ${row.semester} sedang aktif belajar ${row.candidate_course_name}${candidateTopic}.`
    : `${row.name} dari ${row.major} semester ${row.semester} juga aktif mencari partner belajar dan terbuka untuk diskusi.`;

  return {
    candidateId: row.candidate_user_id,
    candidateRequestId: row.candidate_request_id,
    name: row.name,
    semester: row.semester,
    major: row.major,
    courseName: row.candidate_course_name,
    materialTitle: row.candidate_material_title,
    reason,
    sameCourse,
  };
}

async function createOffers({ userId, requestId, courseId, materialId, semester, major, materialTitle, courseName }) {
  const candidates = await fallbackCandidates({ userId, requestId, courseId, materialId, semester, major });

  if (candidates.length === 0) {
    return [];
  }

  const selected = candidates.slice(0, 3);
  const created = [];

  for (const row of selected) {
    const offer = buildOffer(row, { materialTitle, courseName, courseId });

    const result = await execute(
      `INSERT IGNORE INTO match_offers
         (request_id, candidate_user_id, candidate_request_id, reason, status)
       VALUES (?, ?, ?, ?, 'pending')`,
      [requestId, row.candidate_user_id, row.candidate_request_id, offer.reason]
    );

    if (result.affectedRows > 0) {
      created.push({ id: result.insertId, ...offer });
    }
  }

  if (created.length > 0) {
    await execute(`UPDATE match_requests SET status = 'offered' WHERE id = ?`, [requestId]);
  }

  return created;
}

export async function searchPartners(user, input) {
  const courseId = Number(input.courseId) || 0;
  const semester = Number(input.semester) || 0;
  const groupSize = normalizeGroupSize(input.groupSize);
  const materialId = input.materialId ? Number(input.materialId) : null;

  const course = await getCourse(courseId);
  assert(course, 'Mata kuliah tidak ditemukan.', 400, 'course_not_found');
  assert(
    Number(course.semester) === semester,
    'Semester tidak sesuai dengan mata kuliah yang dipilih.',
    400,
    'semester_mismatch'
  );

  const material = await getMaterial(materialId, courseId);

  await execute(
    `UPDATE match_requests SET status = 'cancelled'
      WHERE user_id = ? AND status IN ('searching', 'offered')`,
    [user.id]
  );
  await execute('UPDATE users SET last_active_at = NOW() WHERE id = ?', [user.id]);

  const requestResult = await execute(
    `INSERT INTO match_requests (user_id, course_id, material_id, semester, group_size, status)
     VALUES (?, ?, ?, ?, ?, 'searching')`,
    [user.id, courseId, materialId, semester, groupSize]
  );

  const requestId = requestResult.insertId;
  const topicTitle = material?.title ?? course.course_name;
  const matchType = materialId ? 'exact_material' : 'course_level_offer';

  if (groupSize >= GROUP_MIN) {
    const joinable = await findJoinableGroupRoom({
      userId: user.id,
      courseId,
      materialId,
    });

    if (joinable) {
      return {
        status: 'join',
        requestId,
        roomId: joinable.id,
        memberCount: Number(joinable.member_count),
        capacity: Number(joinable.group_size),
        courseName: course.course_name,
        materialTitle: topicTitle,
        matchType: joinable.material_id ? 'exact_material' : 'course_level_offer',
      };
    }

    const candidates = await groupCandidates({
      userId: user.id,
      requestId,
      courseId,
      materialId,
      semester,
      limit: groupSize - 1,
    });

    const waitingCount = 1 + candidates.length;

    if (waitingCount >= GROUP_MIN) {
      const formed = await createGroupRoom({
        user,
        userId: user.id,
        requestId,
        candidates,
        courseId,
        materialId,
        capacity: groupSize,
      });

      return {
        status: 'matched',
        roomId: formed.roomId,
        matchType,
        groupSize: formed.capacity,
        participants: formed.participants,
        notifyUserIds: formed.notifyUserIds,
        courseName: course.course_name,
        materialTitle: topicTitle,
      };
    }

    return {
      status: 'waiting',
      requestId,
      waitingCount,
      required: GROUP_MIN,
      capacity: groupSize,
      courseName: course.course_name,
      materialTitle: topicTitle,
    };
  }

  const exact = await findExactCandidate({
    userId: user.id,
    requestId,
    courseId,
    materialId,
    semester,
    groupSize,
    materialTitle: material?.title ?? course.course_name,
    courseName: course.course_name,
  });

  if (exact) {
    return { status: 'matched', ...exact };
  }

  const offers = await createOffers({
    userId: user.id,
    requestId,
    courseId,
    materialId,
    semester,
    major: course.major,
    materialTitle: material?.title ?? course.course_name,
    courseName: course.course_name,
  });

  if (offers.length === 0) {
    return { status: 'none', requestId };
  }

  return { status: 'offered', requestId, offers };
}

export async function findMoreOffers(user, requestId) {
  const request = await one(
    `SELECT mr.*, c.course_name, c.major, m.title AS material_title
       FROM match_requests mr
       JOIN courses c ON c.id = mr.course_id
       LEFT JOIN materials m ON m.id = mr.material_id
      WHERE mr.id = ? AND mr.user_id = ?
      LIMIT 1`,
    [requestId, user.id]
  );

  assert(request, 'Permintaan partner tidak ditemukan.', 404, 'request_not_found');
  assert(
    ['searching', 'offered'].includes(request.status),
    'Permintaan ini sudah tidak aktif.',
    409,
    'request_inactive'
  );

  await execute(
    `UPDATE match_offers SET status = 'declined'
      WHERE request_id = ? AND status = 'pending'`,
    [requestId]
  );

  const offers = await createOffers({
    userId: user.id,
    requestId,
    courseId: request.course_id,
    materialId: request.material_id,
    semester: request.semester,
    major: request.major,
    materialTitle: request.material_title ?? request.course_name,
    courseName: request.course_name,
  });

  if (offers.length === 0) {
    await execute(`UPDATE match_requests SET status = 'searching' WHERE id = ?`, [requestId]);
    return { status: 'none', requestId };
  }

  return { status: 'offered', requestId, offers };
}

export async function acceptOffer(user, offerId) {
  const offer = await one(
    `SELECT mo.*, mr.user_id AS requester_id, mr.course_id, mr.material_id, mr.group_size,
            mr.status AS request_status, mr.material_id AS request_material_id,
            u.name AS candidate_name, u.semester AS candidate_semester,
            c.course_name
       FROM match_offers mo
       JOIN match_requests mr ON mr.id = mo.request_id
       JOIN users u ON u.id = mo.candidate_user_id
       JOIN courses c ON c.id = mr.course_id
      WHERE mo.id = ?
      LIMIT 1`,
    [offerId]
  );

  assert(offer, 'Tawaran partner tidak ditemukan.', 404, 'offer_not_found');
  assert(Number(offer.requester_id) === Number(user.id), 'Tawaran ini bukan milikmu.', 403, 'forbidden');
  assert(offer.status === 'pending', 'Tawaran ini sudah diproses.', 409, 'offer_inactive');
  assert(
    ['searching', 'offered'].includes(offer.request_status),
    'Permintaan partner sudah tidak aktif.',
    409,
    'request_inactive'
  );

  const selectedMaterialId = offer.material_id ?? null;

  const roomId = await createRoomForPair({
    userId: user.id,
    candidateId: offer.candidate_user_id,
    courseId: offer.course_id,
    materialId: selectedMaterialId,
    matchType: 'course_level_offer',
    groupSize: offer.group_size,
    requestId: offer.request_id,
    candidateRequestId: offer.candidate_request_id,
    systemMessage:
      `Tawaran partner diterima. Sesi belajar ${offer.course_name} sudah dibuka. ` +
      'mulai dengan menyapa dan tentukan bagian materi yang ingin dibahas bersama.',
  });

  await transaction(async (connection) => {
    await connection.execute(`UPDATE match_offers SET status = 'accepted' WHERE id = ?`, [offer.id]);
    await connection.execute(
      `UPDATE match_offers SET status = 'declined'
        WHERE request_id = ? AND id <> ? AND status = 'pending'`,
      [offer.request_id, offer.id]
    );
    await connection.execute(
      `UPDATE match_offers SET status = 'declined'
        WHERE candidate_user_id = ? AND status = 'pending'`,
      [offer.candidate_user_id]
    );
  });

  return {
    roomId,
    candidateUserId: offer.candidate_user_id,
    partnerName: offer.candidate_name,
    courseName: offer.course_name,
  };
}

export async function listOffers(requestId, userId) {
  const request = await one(
    'SELECT id FROM match_requests WHERE id = ? AND user_id = ? LIMIT 1',
    [requestId, userId]
  );

  assert(request, 'Permintaan partner tidak ditemukan.', 404, 'request_not_found');

  return query(
    `SELECT mo.id, mo.reason, mo.status, u.name, u.semester, u.major
       FROM match_offers mo
       JOIN users u ON u.id = mo.candidate_user_id
      WHERE mo.request_id = ?
      ORDER BY mo.id ASC`,
    [requestId]
  );
}