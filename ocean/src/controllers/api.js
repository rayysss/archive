import { config, semesterOptions } from '../config.js';
import { one, execute } from '../db.js';
import { assert } from '../lib/errors.js';
import { getAcademicOptions, getMaterial, browseMaterials } from '../services/catalog.js';
import { generateQuiz, sanitizeQuizPreferences, publicQuestions } from '../services/quiz.js';
import { createQuizSession, getQuizSession, submitAnswer, finishQuiz, buildResult } from '../services/quizzes.js';
import { searchPartners, findMoreOffers, acceptOffer, listOffers } from '../services/matching.js';
import { sendMessage, endRoom, getRoomForUser } from '../services/rooms.js';
import { parseId } from '../lib/parse.js';

export async function createIdentity(req, res) {
  const name = String(req.body.name ?? '').trim();
  const faculty = String(req.body.faculty ?? '').trim();
  const major = String(req.body.major ?? '').trim();
  const semester = Number(req.body.semester);

  assert(name.length >= 2 && name.length <= 80, 'Nama harus 2–80 karakter.');
  assert(faculty.length > 0 && faculty.length <= 80, 'Fakultas wajib diisi.');
  assert(major.length > 0 && major.length <= 80, 'Program studi wajib diisi.');
  assert(semesterOptions.includes(semester), 'Semester harus antara 1 sampai 7.');

  const academic = await getAcademicOptions();
  const facultyEntry = academic.faculties.find((entry) => entry.name === faculty);
  assert(facultyEntry, 'Fakultas tidak dikenali.');
  assert(facultyEntry.majors.includes(major), 'Program studi tidak sesuai dengan fakultas.');

  const result = await execute(
    `INSERT INTO users (name, faculty, major, semester, last_active_at)
     VALUES (?, ?, ?, ?, NOW())`,
    [name, faculty, major, semester]
  );

  req.session.userId = result.insertId;
  const returnTo = req.session.returnTo;
  delete req.session.returnTo;

  res.json({
    ok: true,
    user: { id: result.insertId, name, faculty, major, semester },
    redirectTo: returnTo || '/menu',
  });
}

export async function logout(req, res) {
  req.session.destroy(() => {
    res.clearCookie('ocean.sid');
    res.json({ ok: true, redirectTo: '/' });
  });
}

export async function academicOptions(req, res) {
  const academic = await getAcademicOptions(true);
  res.json(academic);
}

export async function materialsSearch(req, res) {
  const rows = await browseMaterials({
    faculty: String(req.query.faculty ?? ''),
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
      io.to(`user:${outcome.candidateUserId}`).emit('match:new', {
        roomId: outcome.roomId,
        partnerName: req.currentUser.name,
        courseName: outcome.partner?.courseName ?? '',
      });
    }

    res.json({
      ok: true,
      status: 'matched',
      roomId: outcome.roomId,
      partner: outcome.partner,
      matchType: outcome.matchType,
      redirectTo: `/room/${outcome.roomId}`,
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