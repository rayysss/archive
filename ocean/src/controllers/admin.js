import { one } from '../config/database.js';
import { config } from '../config/index.js';
import { AppError } from '../utils/errors.js';
import { renderAdminPage, renderError } from '../utils/render.js';
import { parseId, parsePage } from '../utils/parse.js';
import {
  isAdmin,
  verifyAdminPassword,
  markAdminSession,
  clearAdminSession,
} from '../middlewares/auth.js';
import {
  listMaterials,
  getAdminMaterial,
  listCourseOptions,
  createMaterial,
  updateMaterial,
  deleteMaterial,
} from '../services/materials.js';
import {
  listCourses,
  getAdminCourse,
  createCourse,
  updateCourse,
  deleteCourse,
} from '../services/courses.js';
import { validateMaterialInput } from '../validators/material.js';
import { validateCourseInput } from '../validators/course.js';
import { savePdf, removeStoredFile } from '../services/uploads.js';

function safeNext(value) {
  const next = String(value ?? '');
  const isAdminPath = next === '/admin'
    || next.startsWith('/admin/')
    || next.startsWith('/admin?');

  // Tolak backslash dan karakter kontrol: browser dapat menormalkannya
  // menjadi //host sehingga membuka open redirect.
  if (!isAdminPath || next.startsWith('//') || next.includes('\\') || /[\r\n]/.test(next)) {
    return '/admin';
  }

  return next;
}

function buildQuery(params) {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== '' && value !== null && value !== undefined) {
      search.set(key, String(value));
    }
  }

  const query = search.toString();
  return query ? `?${query}` : '';
}

function paginationLinks(base, filters, page, pages) {
  const links = [];

  for (let index = 1; index <= pages; index += 1) {
    links.push({
      page: index,
      url: `${base}${buildQuery({ ...filters, page: index })}`,
      active: index === page,
    });
  }

  return links;
}

function materialValues(material) {
  if (!material) {
    return {
      courseId: '',
      meetingNumber: 1,
      title: '',
      cheatSheetMd: '',
      fullContentMd: '',
    };
  }

  return {
    courseId: material.course_id,
    meetingNumber: material.meeting_number,
    title: material.title,
    cheatSheetMd: material.cheat_sheet_md,
    fullContentMd: material.full_content_md,
  };
}

function courseValues(course) {
  if (!course) {
    return {
      major: '',
      semester: '',
      courseCode: '',
      courseName: '',
      lecturerName: '',
    };
  }

  return {
    major: course.major,
    semester: course.semester,
    courseCode: course.course_code,
    courseName: course.course_name,
    lecturerName: course.lecturer_name,
  };
}

function isDuplicate(error) {
  return error?.code === 'ER_DUP_ENTRY';
}

async function renderMaterialForm(res, { mode, material = null, values, errors, status = 200 }) {
  const courses = await listCourseOptions();
  res.status(status);

  await renderAdminPage(res, 'materials/form', {
    pageTitle: mode === 'edit' ? 'Edit materi' : 'Tambah materi',
    adminShell: true,
    mode,
    material,
    values,
    errors,
    courses,
    uploadMaxMb: config.upload.maxMb,
  });
}

export async function adminLoginPage(req, res) {
  if (isAdmin(req)) {
    res.redirect('/admin');
    return;
  }

  await renderAdminPage(res, 'login', {
    pageTitle: 'Masuk panel admin',
    adminShell: false,
    adminConfigured: Boolean(config.admin.password),
    next: safeNext(req.session.returnToAdmin || req.query.next),
  });
}

export async function adminLogin(req, res) {
  if (!config.admin.password) {
    await renderAdminPage(res, 'login', {
      pageTitle: 'Masuk panel admin',
      adminShell: false,
      adminConfigured: false,
      next: safeNext(req.body.next),
      loginError: 'ADMIN_PASSWORD belum diset di .env. Panel admin dinonaktifkan.',
    });
    return;
  }

  if (!verifyAdminPassword(String(req.body.password ?? ''))) {
    req.flash('error', 'Kata sandi admin salah. Coba lagi.');
    res.redirect('/admin/login');
    return;
  }

  await markAdminSession(req);
  delete req.session.returnToAdmin;
  req.flash('success', 'Selamat datang di panel admin.');
  res.redirect(safeNext(req.body.next));
}

export function adminLogout(req, res) {
  clearAdminSession(req);
  req.flash('success', 'Sesi admin berakhir.');
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');

  // Pastikan perubahan sesi tersimpan sebelum redirect agar tombol Back
  // tidak membuka panel admin dari cache.
  req.session.save(() => {
    res.redirect('/admin/login');
  });
}

export async function adminDashboard(req, res) {
  const [stats, recent] = await Promise.all([
    one(
      `SELECT
         (SELECT COUNT(*) FROM materials) AS materials,
         (SELECT COUNT(*) FROM courses) AS courses,
         (SELECT COUNT(*) FROM users) AS users,
         (SELECT COUNT(*) FROM study_rooms WHERE status = 'active') AS active_rooms,
         (SELECT COUNT(*) FROM quiz_sessions WHERE finished_at IS NULL) AS active_quizzes,
         (SELECT COUNT(*) FROM quiz_sessions WHERE DATE(created_at) = CURDATE()) AS quizzes_today`
    ),
    listMaterials({ perPage: 5 }),
  ]);

  await renderAdminPage(res, 'dashboard', {
    pageTitle: 'Dashboard admin',
    adminShell: true,
    stats,
    recent: recent.rows,
  });
}

export async function adminMaterialsPage(req, res) {
  const filters = {
    q: String(req.query.q ?? '').trim(),
    courseId: Number(req.query.course) || '',
    page: parsePage(req.query.page),
  };

  const [result, courses] = await Promise.all([
    listMaterials(filters),
    listCourseOptions(),
  ]);

  await renderAdminPage(res, 'materials/index', {
    pageTitle: 'Kelola materi',
    adminShell: true,
    materials: result.rows,
    total: result.total,
    page: result.page,
    pages: result.pages,
    filters,
    courses,
    pagination: paginationLinks('/admin/materials', {
      q: filters.q,
      course: filters.courseId,
    }, result.page, result.pages),
  });
}

export async function adminMaterialCreatePage(req, res) {
  const values = materialValues(null);
  values.courseId = Number(req.query.course) || '';

  await renderMaterialForm(res, {
    mode: 'create',
    values,
    errors: {},
  });
}

export async function adminMaterialEditPage(req, res) {
  const id = parseId(req.params.id);

  if (!id) {
    await renderError(res, 404, 'Materi tidak ditemukan.');
    return;
  }

  const material = await getAdminMaterial(id);

  if (!material) {
    await renderError(res, 404, 'Materi tidak ditemukan.');
    return;
  }

  await renderMaterialForm(res, {
    mode: 'edit',
    material,
    values: materialValues(material),
    errors: {},
  });
}

export async function adminCreateMaterial(req, res) {
  const { values, errors, valid } = validateMaterialInput(req.body);
  const courses = await listCourseOptions();

  if (req.uploadError) {
    errors.file = req.uploadError;
  }

  if (valid && !courses.some((course) => Number(course.id) === Number(values.courseId))) {
    errors.courseId = 'Mata kuliah yang dipilih tidak ditemukan.';
  }

  if (!valid || Object.keys(errors).length > 0) {
    await renderMaterialForm(res, {
      mode: 'create',
      values,
      errors,
      status: 422,
    });
    return;
  }

  let saved = null;

  try {
    if (req.file) {
      saved = await savePdf(req.file);
    }
  } catch (error) {
    if (error instanceof AppError) {
      await renderMaterialForm(res, {
        mode: 'create',
        values,
        errors: { file: error.message },
        status: 422,
      });
      return;
    }

    throw error;
  }

  try {
    await createMaterial(values, saved);
    req.flash('success', 'Materi berhasil ditambahkan.');
    res.redirect(buildQuery({ q: values.title }) ? `/admin/materials${buildQuery({ q: values.title })}` : '/admin/materials');
  } catch (error) {
    if (saved) {
      await removeStoredFile(saved.fileUrl);
    }

    if (isDuplicate(error)) {
      await renderMaterialForm(res, {
        mode: 'create',
        values,
        errors: { title: 'Materi dengan judul, pertemuan, dan mata kuliah yang sama sudah ada.' },
        status: 422,
      });
      return;
    }

    throw error;
  }
}

export async function adminUpdateMaterial(req, res) {
  const id = parseId(req.params.id);

  if (!id) {
    await renderError(res, 404, 'Materi tidak ditemukan.');
    return;
  }

  const material = await getAdminMaterial(id);

  if (!material) {
    await renderError(res, 404, 'Materi tidak ditemukan.');
    return;
  }

  const { values, errors, valid } = validateMaterialInput(req.body);
  const courses = await listCourseOptions();
  const removeFile = req.body.removeFile === '1';

  if (req.uploadError) {
    errors.file = req.uploadError;
  }

  if (valid && !courses.some((course) => Number(course.id) === Number(values.courseId))) {
    errors.courseId = 'Mata kuliah yang dipilih tidak ditemukan.';
  }

  if (!valid || Object.keys(errors).length > 0) {
    await renderMaterialForm(res, {
      mode: 'edit',
      material,
      values,
      errors,
      status: 422,
    });
    return;
  }

  let saved = null;

  try {
    if (req.file) {
      saved = await savePdf(req.file);
    }
  } catch (error) {
    if (error instanceof AppError) {
      await renderMaterialForm(res, {
        mode: 'edit',
        material,
        values,
        errors: { file: error.message },
        status: 422,
      });
      return;
    }

    throw error;
  }

  const fileChange = saved ? saved : (removeFile ? null : undefined);

  try {
    await updateMaterial(id, values, fileChange);
    req.flash('success', 'Perubahan materi berhasil disimpan.');
  } catch (error) {
    if (saved) {
      await removeStoredFile(saved.fileUrl);
    }

    if (isDuplicate(error)) {
      await renderMaterialForm(res, {
        mode: 'edit',
        material,
        values,
        errors: { title: 'Materi dengan judul, pertemuan, dan mata kuliah yang sama sudah ada.' },
        status: 422,
      });
      return;
    }

    throw error;
  }

  if (material.file_url && fileChange !== undefined) {
    await removeStoredFile(material.file_url);
  }

  res.redirect('/admin/materials');
}

export async function adminDeleteMaterial(req, res) {
  const id = parseId(req.params.id);

  if (!id) {
    req.flash('error', 'Materi tidak ditemukan.');
    res.redirect('/admin/materials');
    return;
  }

  try {
    const material = await deleteMaterial(id);

    if (material.file_url) {
      await removeStoredFile(material.file_url);
    }

    req.flash('success', `Materi "${material.title}" berhasil dihapus.`);
  } catch (error) {
    if (error instanceof AppError) {
      req.flash('error', error.message);
    } else {
      req.flash('error', 'Materi tidak dapat dihapus karena masih dipakai data lain.');
    }
  }

  res.redirect('/admin/materials');
}

export async function adminCoursesPage(req, res) {
  const q = String(req.query.q ?? '').trim();
  const courses = await listCourses({ q });

  await renderAdminPage(res, 'courses/index', {
    pageTitle: 'Kelola mata kuliah',
    adminShell: true,
    courses,
    q,
  });
}

export async function adminCourseCreatePage(req, res) {
  await renderAdminPage(res, 'courses/form', {
    pageTitle: 'Tambah mata kuliah',
    adminShell: true,
    mode: 'create',
    course: null,
    values: courseValues(null),
    errors: {},
  });
}

export async function adminCourseEditPage(req, res) {
  const id = parseId(req.params.id);

  if (!id) {
    await renderError(res, 404, 'Mata kuliah tidak ditemukan.');
    return;
  }

  const course = await getAdminCourse(id);

  if (!course) {
    await renderError(res, 404, 'Mata kuliah tidak ditemukan.');
    return;
  }

  await renderAdminPage(res, 'courses/form', {
    pageTitle: 'Edit mata kuliah',
    adminShell: true,
    mode: 'edit',
    course,
    values: courseValues(course),
    errors: {},
  });
}

export async function adminCreateCourse(req, res) {
  const { values, errors, valid } = validateCourseInput(req.body);

  if (!valid) {
    res.status(422);
    await renderAdminPage(res, 'courses/form', {
      pageTitle: 'Tambah mata kuliah',
      adminShell: true,
      mode: 'create',
      course: null,
      values,
      errors,
    });
    return;
  }

  try {
    await createCourse(values);
    req.flash('success', 'Mata kuliah berhasil ditambahkan.');
    res.redirect('/admin/courses');
  } catch (error) {
    if (isDuplicate(error)) {
      res.status(422);
      await renderAdminPage(res, 'courses/form', {
        pageTitle: 'Tambah mata kuliah',
        adminShell: true,
        mode: 'create',
        course: null,
        values,
        errors: { courseName: 'Mata kuliah dengan prodi, semester, dan nama yang sama sudah ada.' },
      });
      return;
    }

    throw error;
  }
}

export async function adminUpdateCourse(req, res) {
  const id = parseId(req.params.id);

  if (!id) {
    await renderError(res, 404, 'Mata kuliah tidak ditemukan.');
    return;
  }

  const course = await getAdminCourse(id);

  if (!course) {
    await renderError(res, 404, 'Mata kuliah tidak ditemukan.');
    return;
  }

  const { values, errors, valid } = validateCourseInput(req.body);

  if (!valid) {
    res.status(422);
    await renderAdminPage(res, 'courses/form', {
      pageTitle: 'Edit mata kuliah',
      adminShell: true,
      mode: 'edit',
      course,
      values,
      errors,
    });
    return;
  }

  try {
    await updateCourse(id, values);
    req.flash('success', 'Perubahan mata kuliah berhasil disimpan.');
    res.redirect('/admin/courses');
  } catch (error) {
    if (isDuplicate(error)) {
      res.status(422);
      await renderAdminPage(res, 'courses/form', {
        pageTitle: 'Edit mata kuliah',
        adminShell: true,
        mode: 'edit',
        course,
        values,
        errors: { courseName: 'Mata kuliah dengan prodi, semester, dan nama yang sama sudah ada.' },
      });
      return;
    }

    throw error;
  }
}

export async function adminDeleteCourse(req, res) {
  const id = parseId(req.params.id);

  if (!id) {
    req.flash('error', 'Mata kuliah tidak ditemukan.');
    res.redirect('/admin/courses');
    return;
  }

  try {
    const course = await deleteCourse(id);
    req.flash('success', `Mata kuliah ${course.course_code} berhasil dihapus.`);
  } catch (error) {
    if (error instanceof AppError) {
      req.flash('error', error.message);
    } else {
      req.flash('error', 'Mata kuliah tidak dapat dihapus karena masih dipakai data lain.');
    }
  }

  res.redirect('/admin/courses');
}