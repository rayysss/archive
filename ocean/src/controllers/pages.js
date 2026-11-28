import { config, semesterOptions } from '../config.js';
import { renderPage, renderError } from '../lib/render.js';
import { renderMarkdown, stripMarkdown } from '../lib/markdown.js';
import { getAcademicOptions, getCatalog, browseMaterials, getMaterial, relatedMaterials, featuredForUser, getStats } from '../services/catalog.js';
import { getQuizSession, buildResult, listQuizSessions } from '../services/quizzes.js';
import { listRoomSummaries, getRoomForUser } from '../services/rooms.js';
import { publicQuestions } from '../services/quiz.js';
import { parseId } from '../lib/parse.js';

export async function welcomePage(req, res) {
  if (req.currentUser) {
    res.redirect('/menu');
    return;
  }

  const academic = await getAcademicOptions();

  await renderPage(res, 'welcome', {
    pageTitle: 'Mulai belajar',
    academic,
    semesters: semesterOptions,
  });
}

export async function menuPage(req, res) {
  const user = req.currentUser;
  const [stats, featured, rooms, quizzes] = await Promise.all([
    getStats(user.id),
    featuredForUser(user, 3),
    listRoomSummaries(user.id, 4),
    listQuizSessions(user.id, 4),
  ]);

  const activeRooms = rooms.filter((room) => room.status === 'active');
  const activeQuizzes = quizzes.filter((quiz) => !quiz.finished_at);

  await renderPage(res, 'menu', {
    pageTitle: 'Menu awal',
    stats,
    featured,
    activeRooms,
    activeQuizzes,
  });
}

export async function materialsPage(req, res) {
  const catalog = await getCatalog();
  const filters = {
    faculty: String(req.query.faculty ?? ''),
    major: String(req.query.major ?? ''),
    semester: Number(req.query.semester) || '',
    courseId: Number(req.query.course) || '',
    materialId: Number(req.query.material) || '',
    q: String(req.query.q ?? '').trim(),
  };

  const materials = await browseMaterials(filters);
  const selectedCourse = filters.courseId
    ? catalog.courses.find((course) => Number(course.id) === Number(filters.courseId)) ?? null
    : null;

  await renderPage(res, 'materials', {
    pageTitle: 'Repositori materi',
    catalog,
    filters,
    materials,
    selectedCourse,
    semesters: semesterOptions,
  });
}

export async function materialPage(req, res) {
  const id = parseId(req.params.id);

  if (!id) {
    await renderError(res, 404, 'Materi tidak ditemukan.');
    return;
  }

  const material = await getMaterial(id);

  if (!material) {
    await renderError(res, 404, 'Materi tidak ditemukan.');
    return;
  }

  const related = await relatedMaterials(material.course_id, material.id, 3);
  const readMinutes = Math.max(2, Math.ceil(String(material.full_content_md).length / 1100));

  await renderPage(res, 'material', {
    pageTitle: material.title,
    material,
    cheatHtml: renderMarkdown(material.cheat_sheet_md),
    fullHtml: renderMarkdown(material.full_content_md),
    related,
    readMinutes,
    excerpt: stripMarkdown(material.cheat_sheet_md, 180),
  });
}

export async function quizSetupPage(req, res) {
  const materialId = parseId(req.query.material_id ?? req.query.material);
  const material = materialId ? await getMaterial(materialId) : null;

  if (!material) {
    req.flash('error', 'Pilih materi terlebih dahulu sebelum menyusun kuis.');
    res.redirect('/materials');
    return;
  }

  await renderPage(res, 'quiz-setup', {
    pageTitle: 'Konfigurasi kuis',
    material,
    levels: config.quiz.levels,
    types: config.quiz.types,
    counts: config.quiz.counts,
  });
}

export async function quizSessionPage(req, res) {
  const id = parseId(req.params.id);

  if (!id) {
    await renderError(res, 404, 'Sesi kuis tidak ditemukan.');
    return;
  }

  const session = await getQuizSession(id, req.currentUser.id);

  if (!session) {
    await renderError(res, 404, 'Sesi kuis tidak ditemukan.');
    return;
  }

  if (session.finished_at) {
    res.redirect(`/quiz/result/${session.id}`);
    return;
  }

  const answered = new Set(session.answers.map((answer) => Number(answer.index)));

  await renderPage(res, 'quiz-session', {
    pageTitle: 'Kuis adaptif',
    session,
    questions: publicQuestions(session.questions),
    answeredCount: session.answers.length,
    answeredIndexes: [...answered],
    total: session.questions.length,
    levelLabel: config.quiz.levels.find((level) => level.id === session.skill_level)?.label ?? session.skill_level,
  });
}

export async function quizResultPage(req, res) {
  const id = parseId(req.params.id);

  if (!id) {
    await renderError(res, 404, 'Hasil kuis tidak ditemukan.');
    return;
  }

  const session = await getQuizSession(id, req.currentUser.id);

  if (!session) {
    await renderError(res, 404, 'Hasil kuis tidak ditemukan.');
    return;
  }

  if (!session.finished_at) {
    res.redirect(`/quiz/session/${session.id}`);
    return;
  }

  const result = buildResult(session);

  await renderPage(res, 'quiz-result', {
    pageTitle: 'Hasil kuis',
    session,
    result,
    levelLabel: config.quiz.levels.find((level) => level.id === session.skill_level)?.label ?? session.skill_level,
  });
}

export async function partnerPage(req, res) {
  const catalog = await getCatalog();
  const preselectedCourse = parseId(req.query.course_id ?? req.query.course);
  const preselectedMaterial = parseId(req.query.material_id ?? req.query.material);
  const course = preselectedCourse
    ? catalog.courses.find((item) => Number(item.id) === preselectedCourse) ?? null
    : null;

  await renderPage(res, 'partner', {
    pageTitle: 'Cari partner belajar',
    catalog,
    semesters: semesterOptions,
    preselected: {
      courseId: course?.id ?? '',
      materialId: course ? preselectedMaterial : '',
      faculty: course?.faculty ?? req.currentUser.faculty,
      major: course?.major ?? req.currentUser.major,
      semester: course?.semester ?? req.currentUser.semester,
    },
  });
}

export async function roomPage(req, res) {
  const id = parseId(req.params.id);
  const user = req.currentUser;

  if (!id) {
    await renderError(res, 404, 'Ruang belajar tidak ditemukan.');
    return;
  }

  const data = await getRoomForUser(id, user.id);

  if (!data) {
    await renderError(res, 403, 'Kamu bukan peserta ruang belajar ini.');
    return;
  }

  const { room, participants, partner, messages } = data;

  await renderPage(res, 'room', {
    pageTitle: `Ruang belajar · ${room.course_name}`,
    room,
    participants,
    partner,
    messages,
    cheatHtml: room.cheat_sheet_md ? renderMarkdown(room.cheat_sheet_md) : '',
    quickPrompts: [
      'Boleh bantu jelasin bagian ini?',
      'Yuk bahas latihan soal nomor 2.',
      'Aku sudah paham bagian awal, lanjut ke contoh kasus?',
      'Ringkas dulu poin pentingnya, lalu kita cocokkan.',
    ],
    roomData: {
      roomId: room.id,
      userId: user.id,
      status: room.status,
      partnerName: partner?.name ?? 'Partner',
    },
  });
}

export async function sessionsPage(req, res) {
  const user = req.currentUser;
  const [rooms, quizzes] = await Promise.all([
    listRoomSummaries(user.id, 30),
    listQuizSessions(user.id, 30),
  ]);

  await renderPage(res, 'sessions', {
    pageTitle: 'Sesi belajar',
    activeRooms: rooms.filter((room) => room.status === 'active'),
    endedRooms: rooms.filter((room) => room.status !== 'active'),
    activeQuizzes: quizzes.filter((quiz) => !quiz.finished_at),
    finishedQuizzes: quizzes.filter((quiz) => quiz.finished_at),
  });
}