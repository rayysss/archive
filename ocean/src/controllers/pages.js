import { config, semesterOptions, isKnownProdi } from '../config/index.js';
import { renderPage, renderError } from '../utils/render.js';
import { renderMarkdown, stripMarkdown } from '../utils/markdown.js';
import { AppError } from '../utils/errors.js';
import { isValidToken } from '../utils/token.js';
import { regenerateSession } from '../utils/session.js';
import { getAcademicOptions, getCatalog, browseMaterials, getMaterial, relatedMaterials, featuredForUser, getStats } from '../services/catalog.js';
import { getQuizSession, buildResult, listQuizSessions } from '../services/quizzes.js';
import { listRoomSummaries, getRoomForUser } from '../services/rooms.js';
import { publicQuestions } from '../services/quiz.js';
import { prepareTokenReset, findResetByToken, consumeTokenReset } from '../services/auth.js';
import { buildResetUrl, sendTokenResetEmail } from '../services/mail.js';
import { parseId } from '../utils/parse.js';

function maskEmail(value) {
  const email = String(value ?? '');
  const at = email.indexOf('@');

  if (at < 1) {
    return '';
  }

  const local = email.slice(0, at);
  const domain = email.slice(at);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}${domain}`;
}

function readIdentity(body) {
  return {
    name: String(body.name ?? '').trim().replace(/\s+/g, ' '),
    major: String(body.major ?? '').trim(),
    semester: Number(body.semester),
    email: String(body.email ?? '').trim(),
  };
}

export async function welcomePage(req, res) {
  const wantsAdmin = req.query.role === 'admin';

  // Mahasiswa yang sudah aktif diarahkan ke menu, kecuali sedang
  // membuka tab admin secara eksplisit.
  if (req.currentUser && !wantsAdmin) {
    res.redirect('/menu');
    return;
  }

  const academic = await getAcademicOptions();

  await renderPage(res, 'welcome', {
    pageTitle: wantsAdmin ? 'Masuk panel admin' : 'Mulai belajar',
    academic,
    semesters: semesterOptions,
    activeRole: wantsAdmin ? 'admin' : 'student',
    adminConfigured: Boolean(config.admin.password),
  });
}

export async function registerPage(req, res) {
  if (req.currentUser) {
    res.redirect('/menu');
    return;
  }

  const academic = await getAcademicOptions();

  await renderPage(res, 'register', {
    pageTitle: 'Daftar akun',
    academic,
    semesters: semesterOptions,
  });
}

export async function forgotTokenPage(req, res) {
  const academic = await getAcademicOptions();

  await renderPage(res, 'forgot-token', {
    pageTitle: 'Lupa token',
    academic,
    semesters: semesterOptions,
    values: {},
    errors: {},
  });
}

export async function forgotTokenSubmit(req, res) {
  const identity = readIdentity(req.body);
  const errors = {};

  if (identity.name.length < 2) errors.name = 'Masukkan nama sesuai saat mendaftar.';
  if (!identity.major) errors.major = 'Pilih program studi.';
  if (!identity.semester) errors.semester = 'Pilih semester.';
  if (!identity.email) errors.email = 'Masukkan email yang terdaftar.';

  if (Object.keys(errors).length > 0) {
    const academic = await getAcademicOptions();
    await renderPage(res, 'forgot-token', {
      pageTitle: 'Lupa token',
      academic,
      semesters: semesterOptions,
      values: identity,
      errors,
    }, { status: 422 });
    return;
  }

  let result;

  try {
    result = await prepareTokenReset({
      ...identity,
      ip: req.ip,
    });
  } catch (error) {
    if (error instanceof AppError) {
      const academic = await getAcademicOptions();
      await renderPage(res, 'forgot-token', {
        pageTitle: 'Lupa token',
        academic,
        semesters: semesterOptions,
        values: identity,
        errors: { email: error.message },
      }, { status: 422 });
      return;
    }

    throw error;
  }

  if (result.user) {
    const url = buildResetUrl(result.rawToken);
    await sendTokenResetEmail({
      to: result.requestedEmail,
      name: result.user.name,
      url,
    });
  }

  // Pesan selalu sama agar keberadaan akun tidak mudah ditebak.
  req.flash(
    'success',
    'Bila data cocok dengan akun terdaftar, tautan reset sudah dikirim ke email tersebut. Periksa juga terminal server bila SMTP belum diatur.'
  );
  res.redirect('/forgot-token');
}

export async function resetTokenPage(req, res) {
  const token = String(req.query.token ?? '').trim();
  const reset = token ? await findResetByToken(token) : null;

  if (!reset) {
    await renderPage(res, 'reset-token', {
      pageTitle: 'Ubah token',
      valid: false,
    }, { status: 400 });
    return;
  }

  await renderPage(res, 'reset-token', {
    pageTitle: 'Ubah token',
    valid: true,
    token,
    maskedEmail: maskEmail(reset.email || reset.requested_email),
    userName: reset.name,
    errors: {},
  });
}

export async function resetTokenSubmit(req, res) {
  const token = String(req.body.token ?? '').trim();
  const newToken = String(req.body.newToken ?? '').trim();
  const confirmToken = String(req.body.confirmToken ?? '').trim();
  const reset = token ? await findResetByToken(token) : null;

  if (!reset) {
    await renderPage(res, 'reset-token', {
      pageTitle: 'Ubah token',
      valid: false,
    }, { status: 400 });
    return;
  }

  const errors = {};

  if (!isValidToken(newToken)) {
    errors.newToken = 'Token baru harus tepat 6 digit angka.';
  } else if (newToken !== confirmToken) {
    errors.confirmToken = 'Konfirmasi token tidak sama.';
  }

  if (Object.keys(errors).length > 0) {
    await renderPage(res, 'reset-token', {
      pageTitle: 'Ubah token',
      valid: true,
      token,
      maskedEmail: maskEmail(reset.email || reset.requested_email),
      userName: reset.name,
      errors,
    }, { status: 422 });
    return;
  }

  try {
    await consumeTokenReset({ rawToken: token, newToken });
  } catch (error) {
    if (error instanceof AppError) {
      await renderPage(res, 'reset-token', {
        pageTitle: 'Ubah token',
        valid: false,
      }, { status: 400 });
      return;
    }

    throw error;
  }

  const isAdmin = Boolean(req.session?.isAdmin);
  const adminAt = req.session?.adminAt;

  await regenerateSession(req);

  if (isAdmin) {
    req.session.isAdmin = true;
    req.session.adminAt = adminAt;
  }

  req.flash('success', 'Token berhasil diubah. Masuk kembali memakai token baru.');
  res.redirect('/');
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
  const majorQuery = String(req.query.major ?? '').trim();
  const filters = {
    major: isKnownProdi(majorQuery) ? majorQuery : '',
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
      groupSize: Number(room.group_size),
      memberCount: participants.length,
      participants: participants.map((participant) => ({
        id: Number(participant.id),
        name: participant.name,
      })),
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