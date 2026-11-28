import { config, semesterOptions } from '../config/index.js';
import { execute } from '../config/database.js';
import { assert } from '../utils/errors.js';
import { getAcademicOptions, getMaterial, browseMaterials } from '../services/catalog.js';
import { generateQuiz, sanitizeQuizPreferences, publicQuestions } from '../services/quiz.js';
import { createQuizSession, getQuizSession, submitAnswer, finishQuiz, buildResult } from '../services/quizzes.js';
import { searchPartners, findMoreOffers, acceptOffer, listOffers, joinGroupRoom } from '../services/matching.js';
import { sendMessage, endRoom, getRoomForUser } from '../services/rooms.js';
import { suggestIdentities } from '../services/identity.js';
import { registerUser, loginUser } from '../services/auth.js';
import { parseId } from '../utils/parse.js';
import { logger } from '../utils/logger.js';
import {
  SESSION_COOKIE_NAME,
  sessionCookieClearOptions,
  startUserSession,
} from '../utils/session.js';

export async function registerHandler(req, res) {
  const token = String(req.body.token ?? '');
  const tokenConfirm = String(req.body.tokenConfirm ?? '');

  assert(token && token === tokenConfirm, 'Konfirmasi token tidak sama.', 422, 'token_mismatch');

  const user = await registerUser({
    name: req.body.name,
    major: req.body.major,
    semester: Number(req.body.semester),
    email: req.body.email,
    token,
  });

  const redirectTo = await startUserSession(req, user.id);

  res.status(201).json({
    ok: true,
    user: {
      id: user.id,
      name: user.name,
      major: user.major,
      semester: user.semester,
    },
    redirectTo,
    csrfToken: req.session.csrfToken,
  });
}

export async function loginHandler(req, res) {
  const user = await loginUser({
    name: req.body.name,
    major: req.body.major,
    semester: Number(req.body.semester),
    token: String(req.body.token ?? ''),
  });

  const redirectTo = await startUserSession(req, user.id);

  res.json({
    ok: true,
    user: {
      id: user.id,
      name: user.name,
      major: user.major,
      semester: user.semester,
    },
    redirectTo,
    csrfToken: req.session.csrfToken,
  });
}

export async function identitySuggestHandler(req, res) {
  const term = String(req.query.q ?? req.query.name ?? '').trim();
  res.set('Cache-Control', 'no-store');

  if (term.length < 3) {
    res.json({ ok: true, suggestions: [] });
    return;
  }

  const suggestions = await suggestIdentities(term);
  res.json({ ok: true, suggestions });
}

export function logoutHandler(req, res) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.set('Pragma', 'no-cache');

  const userId = Number(req.session?.userId) || 0;
  const io = req.app.get('io');

  req.session.destroy((error) => {
    if (error) {
      logger.error('[auth] Gagal menghancurkan sesi saat logout:', error);
    }

    if (userId && io) {
      io.in(`user:${userId}`).disconnectSockets(true);
    }

    res.clearCookie(SESSION_COOKIE_NAME, sessionCookieClearOptions);

    if (error) {
      res.status(500).json({ error: 'Sesi tidak dapat diakhiri. Coba lagi.' });
      return;
    }

    res.json({ ok: true, redirectTo: '/' });
  });
}

export async function academicOptionsHandler(req, res) {
  const academic = await getAcademicOptions();
  res.json({ prodi: academic.prodi.map((prodi) => prodi.name) });
}

export async function materialsSearchHandler(req, res) {
  const rows = await browseMaterials({
    major: String(req.query.major ?? ''),
    semester: Number(req.query.semester) || '',
    courseId: Number(req.query.course) || '',
    materialId: Number(req.query.material) || '',
    q: String(req.query.q ?? '').trim(),
  });

  res.json({
    materials: rows.map((row) => ({
      id: row.id,
      title: row.title,
      meetingNumber: row.meeting_number,
      courseId: row.course_id,
      courseName: row.course_name,
      courseCode: row.course_code,
      major: row.major,
      semester: row.semester,
      lecturer: row.lecturer_name,
      excerpt: row.excerpt,
    })),
  });
}

export async function generateQuizHandler(req, res) {
  const materialId = parseId(req.body.materialId ?? req.body.material_id);
  const skillLevel = String(req.body.skillLevel ?? req.body.skill_level ?? '');
  const questionType = String(req.body.questionType ?? req.body.question_type ?? 'conceptual');
  const goal = String(req.body.goal ?? '').slice(0, 240).trim();
  const count = Number(req.body.count ?? 5);

  assert(materialId, 'Materi tidak valid.');
  assert(config.quiz.levels.some((level) => level.id === skillLevel), 'Tingkat kemampuan tidak valid.');
  assert(config.quiz.types.some((type) => type.id === questionType), 'Jenis soal tidak valid.');
  assert(config.quiz.counts.includes(count), 'Jumlah soal harus 3, 5, atau 10.');

  const material = await getMaterial(materialId);
  assert(material, 'Materi tidak ditemukan.', 404, 'material_not_found');

  const preferences = sanitizeQuizPreferences({ questionType, goal, count });
  const generated = await generateQuiz({ material, skillLevel, questionType, goal, count });

  const sessionId = await createQuizSession({
    userId: req.currentUser.id,
    materialId,
    skillLevel,
    preferences,
    questions: generated.questions,
    source: generated.source,
  });

  await execute('UPDATE users SET last_active_at = NOW() WHERE id = ?', [req.currentUser.id]);

  res.status(201).json({
    ok: true,
    sessionId,
    source: generated.source,
    total: generated.questions.length,
    redirectTo: `/quiz/session/${sessionId}`,
  });
}

export async function answerQuizHandler(req, res) {
  const sessionId = parseId(req.params.id);
  assert(sessionId, 'Sesi kuis tidak valid.');

  const feedback = await submitAnswer(sessionId, req.currentUser.id, {
    index: req.body.index,
    choice: req.body.choice,
  });

  res.json({ ok: true, feedback });
}

export async function finishQuizHandler(req, res) {
  const sessionId = parseId(req.params.id);
  assert(sessionId, 'Sesi kuis tidak valid.');

  const summary = await finishQuiz(sessionId, req.currentUser.id);
  const session = await getQuizSession(sessionId, req.currentUser.id);
  const result = session ? buildResult(session) : null;

  res.json({
    ok: true,
    summary,
    redirectTo: `/quiz/result/${sessionId}`,
    result,
  });
}

export async function matchSearchHandler(req, res) {
  const courseId = parseId(req.body.courseId ?? req.body.course_id);
  const materialId = parseId(req.body.materialId ?? req.body.material_id);
  const semester = Number(req.body.semester);
  const groupSize = Number(req.body.groupSize ?? req.body.group_size ?? 2);

  assert(courseId, 'Pilih mata kuliah terlebih dahulu.');
  assert(semesterOptions.includes(semester), 'Semester tidak valid.');

  const outcome = await searchPartners(req.currentUser, {
    courseId,
    materialId,
    semester,
    groupSize,
  });

  if (outcome.status === 'matched') {
    const io = req.app.get('io');

    if (io) {
      const notifyIds = outcome.notifyUserIds
        ?? (outcome.candidateUserId ? [outcome.candidateUserId] : []);

      for (const userId of notifyIds) {
        io.to(`user:${userId}`).emit('match:new', {
          roomId: outcome.roomId,
          partnerName: req.currentUser.name,
          courseName: outcome.courseName ?? outcome.partner?.courseName ?? '',
          memberCount: outcome.participants?.length ?? 2,
        });
      }
    }

    res.json({
      ok: true,
      status: 'matched',
      roomId: outcome.roomId,
      partner: outcome.partner ?? null,
      participants: outcome.participants ?? [],
      groupSize: outcome.groupSize ?? 2,
      courseName: outcome.courseName ?? outcome.partner?.courseName ?? '',
      matchType: outcome.matchType,
      redirectTo: `/room/${outcome.roomId}`,
    });
    return;
  }

  if (outcome.status === 'join') {
    res.json({
      ok: true,
      status: 'join',
      requestId: outcome.requestId,
      roomId: outcome.roomId,
      memberCount: outcome.memberCount,
      capacity: outcome.capacity,
      courseName: outcome.courseName,
      materialTitle: outcome.materialTitle,
      matchType: outcome.matchType,
      redirectTo: `/room/${outcome.roomId}`,
    });
    return;
  }

  if (outcome.status === 'waiting') {
    res.json({
      ok: true,
      status: 'waiting',
      requestId: outcome.requestId,
      waitingCount: outcome.waitingCount,
      required: outcome.required,
      capacity: outcome.capacity,
      courseName: outcome.courseName,
      materialTitle: outcome.materialTitle,
    });
    return;
  }

  if (outcome.status === 'offered') {
    res.json({
      ok: true,
      status: 'offered',
      requestId: outcome.requestId,
      offers: outcome.offers,
    });
    return;
  }

  res.json({ ok: true, status: 'none', requestId: outcome.requestId });
}

export async function matchJoinHandler(req, res) {
  const roomId = parseId(req.body.roomId ?? req.body.room_id);
  const requestId = parseId(req.body.requestId ?? req.body.request_id);

  assert(roomId, 'Ruang belajar tidak valid.');
  assert(requestId, 'Permintaan partner tidak valid.');

  const result = await joinGroupRoom(req.currentUser, roomId, requestId);

  const io = req.app.get('io');
  if (io) {
    if (result.message) {
      io.to(`room:${roomId}`).emit('chat:new', result.message);
    }

    io.to(`room:${roomId}`).emit('room:members', {
      roomId,
      count: result.memberCount,
      capacity: result.capacity,
    });
  }

  res.json({
    ok: true,
    status: 'joined',
    roomId,
    memberCount: result.memberCount,
    capacity: result.capacity,
    redirectTo: `/room/${roomId}`,
  });
}

export async function matchMoreHandler(req, res) {
  const requestId = parseId(req.params.id);
  assert(requestId, 'Permintaan partner tidak valid.');

  const outcome = await findMoreOffers(req.currentUser, requestId);

  res.json({
    ok: true,
    status: outcome.status,
    requestId: outcome.requestId,
    offers: outcome.offers ?? [],
  });
}

export async function matchAcceptHandler(req, res) {
  const offerId = parseId(req.params.id);
  assert(offerId, 'Tawaran tidak valid.');

  const result = await acceptOffer(req.currentUser, offerId);

  const io = req.app.get('io');
  if (io) {
    io.to(`user:${result.candidateUserId}`).emit('match:new', {
      roomId: result.roomId,
      partnerName: req.currentUser.name,
      courseName: result.courseName,
    });
  }

  res.json({
    ok: true,
    status: 'matched',
    roomId: result.roomId,
    partnerName: result.partnerName,
    courseName: result.courseName,
    redirectTo: `/room/${result.roomId}`,
  });
}

export async function matchOffersHandler(req, res) {
  const requestId = parseId(req.params.id);
  assert(requestId, 'Permintaan partner tidak valid.');

  const offers = await listOffers(requestId, req.currentUser.id);
  res.json({ ok: true, offers });
}

export async function roomMessagesHandler(req, res) {
  const roomId = parseId(req.params.id);
  assert(roomId, 'Ruang belajar tidak valid.');

  const message = await sendMessage({
    roomId,
    userId: req.currentUser.id,
    content: req.body.content,
    messageType: req.body.messageType ?? req.body.message_type ?? 'text',
  });

  const io = req.app.get('io');
  if (io) {
    io.to(`room:${roomId}`).emit('chat:new', message);
  }

  res.status(201).json({ ok: true, message });
}

export async function roomStateHandler(req, res) {
  const roomId = parseId(req.params.id);
  assert(roomId, 'Ruang belajar tidak valid.');

  const data = await getRoomForUser(roomId, req.currentUser.id);
  assert(data, 'Kamu bukan peserta ruang ini.', 403, 'forbidden');

  res.json({
    ok: true,
    room: data.room,
    participants: data.participants,
    partner: data.partner,
    messages: data.messages,
  });
}

export async function roomEndHandler(req, res) {
  const roomId = parseId(req.params.id);
  assert(roomId, 'Ruang belajar tidak valid.');

  await endRoom(roomId, req.currentUser.id);

  const io = req.app.get('io');
  if (io) {
    io.to(`room:${roomId}`).emit('room:ended', { roomId });
  }

  res.json({ ok: true, redirectTo: '/sessions' });
}