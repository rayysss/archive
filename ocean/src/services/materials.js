import { execute, one, query } from '../config/database.js';
import { AppError, assert } from '../utils/errors.js';

const DEFAULT_PER_PAGE = 12;

export async function listMaterials({ q = '', courseId = '', page = 1, perPage = DEFAULT_PER_PAGE } = {}) {
  const clauses = [];
  const params = [];

  const search = String(q ?? '').trim();
  if (search) {
    clauses.push('(m.title LIKE ? OR m.cheat_sheet_md LIKE ? OR c.course_name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const course = Number(courseId) || 0;
  if (course > 0) {
    clauses.push('m.course_id = ?');
    params.push(course);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const totalRow = await one(
    `SELECT COUNT(*) AS total
       FROM materials m
       JOIN courses c ON c.id = m.course_id
       ${where}`,
    params
  );

  const total = Number(totalRow?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / perPage));
  const safePage = Math.min(Math.max(1, Number(page) || 1), pages);
  const offset = (safePage - 1) * perPage;

  const rows = await query(
    `SELECT m.id, m.course_id, m.meeting_number, m.title, m.file_url, m.file_name,
            m.file_size, m.file_mime, m.created_at,
            c.course_code, c.course_name, c.faculty, c.major, c.semester
       FROM materials m
       JOIN courses c ON c.id = m.course_id
       ${where}
      ORDER BY m.id DESC
      LIMIT ? OFFSET ?`,
    [...params, perPage, offset]
  );

  return { rows, total, page: safePage, pages, perPage };
}

export async function getAdminMaterial(id) {
  return one(
    `SELECT m.*, c.course_code, c.course_name, c.faculty, c.major, c.semester
       FROM materials m
       JOIN courses c ON c.id = m.course_id
      WHERE m.id = ?
      LIMIT 1`,
    [id]
  );
}

export async function listCourseOptions() {
  return query(
    `SELECT id, faculty, major, semester, course_code, course_name
       FROM courses
      ORDER BY faculty ASC, major ASC, semester ASC, course_name ASC`
  );
}

export async function createMaterial(values, file = null) {
  const result = await execute(
    `INSERT INTO materials
       (course_id, meeting_number, title, cheat_sheet_md, full_content_md,
        file_url, file_name, file_size, file_mime, file_uploaded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      values.courseId,
      values.meetingNumber,
      values.title,
      values.cheatSheetMd,
      values.fullContentMd,
      file?.fileUrl ?? null,
      file?.fileName ?? null,
      file?.fileSize ?? null,
      file?.fileMime ?? null,
      file ? new Date() : null,
    ]
  );

  return result.insertId;
}

/**
 * fileChange: undefined = biarkan lampiran lama, null = hapus lampiran,
 * objek = ganti dengan lampiran baru.
 */
export async function updateMaterial(id, values, fileChange = undefined) {
  const sets = [
    'course_id = ?',
    'meeting_number = ?',
    'title = ?',
    'cheat_sheet_md = ?',
    'full_content_md = ?',
  ];
  const params = [
    values.courseId,
    values.meetingNumber,
    values.title,
    values.cheatSheetMd,
    values.fullContentMd,
  ];

  if (fileChange === null) {
    sets.push('file_url = NULL', 'file_name = NULL', 'file_size = NULL', 'file_mime = NULL', 'file_uploaded_at = NULL');
  } else if (fileChange) {
    sets.push('file_url = ?', 'file_name = ?', 'file_size = ?', 'file_mime = ?', 'file_uploaded_at = ?');
    params.push(
      fileChange.fileUrl,
      fileChange.fileName,
      fileChange.fileSize,
      fileChange.fileMime,
      new Date()
    );
  }

  params.push(id);

  const result = await execute(`UPDATE materials SET ${sets.join(', ')} WHERE id = ?`, params);
  assert(result.affectedRows > 0, 'Materi tidak ditemukan.', 404, 'material_not_found');
}

export async function deleteMaterial(id) {
  const material = await one('SELECT id, title, file_url FROM materials WHERE id = ? LIMIT 1', [id]);
  assert(material, 'Materi tidak ditemukan.', 404, 'material_not_found');

  const usage = await one(
    'SELECT COUNT(*) AS total FROM quiz_sessions WHERE material_id = ?',
    [id]
  );

  if (Number(usage?.total ?? 0) > 0) {
    throw new AppError(
      'Materi ini sudah dipakai pada sesi kuis. Hapus riwayat kuis terkait terlebih dahulu.',
      409,
      'material_in_use'
    );
  }

  await execute('DELETE FROM materials WHERE id = ?', [id]);
  return material;
}