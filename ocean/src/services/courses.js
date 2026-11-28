import { execute, one, query } from '../db.js';
import { AppError, assert } from '../lib/errors.js';

export async function listCourses({ q = '' } = {}) {
  const search = String(q ?? '').trim();
  const params = [];

  let where = '';
  if (search) {
    where = `WHERE (c.faculty LIKE ? OR c.major LIKE ? OR c.course_code LIKE ? OR c.course_name LIKE ? OR c.lecturer_name LIKE ?)`;
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }

  return query(
    `SELECT c.id, c.faculty, c.major, c.semester, c.course_code, c.course_name, c.lecturer_name,
            c.created_at,
            (SELECT COUNT(*) FROM materials m WHERE m.course_id = c.id) AS material_count
       FROM courses c
       ${where}
      ORDER BY c.faculty ASC, c.major ASC, c.semester ASC, c.course_name ASC`,
    params
  );
}

export async function getAdminCourse(id) {
  return one(
    `SELECT id, faculty, major, semester, course_code, course_name, lecturer_name
       FROM courses WHERE id = ? LIMIT 1`,
    [id]
  );
}

export async function createCourse(values) {
  const result = await execute(
    `INSERT INTO courses (faculty, major, semester, course_code, course_name, lecturer_name)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [values.faculty, values.major, values.semester, values.courseCode, values.courseName, values.lecturerName]
  );

  return result.insertId;
}

export async function updateCourse(id, values) {
  const result = await execute(
    `UPDATE courses
        SET faculty = ?, major = ?, semester = ?, course_code = ?, course_name = ?, lecturer_name = ?
      WHERE id = ?`,
    [values.faculty, values.major, values.semester, values.courseCode, values.courseName, values.lecturerName, id]
  );

  assert(result.affectedRows > 0, 'Mata kuliah tidak ditemukan.', 404, 'course_not_found');
}

export async function deleteCourse(id) {
  const course = await one(
    'SELECT id, course_code, course_name FROM courses WHERE id = ? LIMIT 1',
    [id]
  );
  assert(course, 'Mata kuliah tidak ditemukan.', 404, 'course_not_found');

  const usage = await one(
    `SELECT
       (SELECT COUNT(*) FROM materials WHERE course_id = ?) AS materials,
       (SELECT COUNT(*) FROM match_requests WHERE course_id = ?) AS requests,
       (SELECT COUNT(*) FROM study_rooms WHERE course_id = ?) AS rooms`,
    [id, id, id]
  );

  const used = Number(usage?.materials ?? 0) + Number(usage?.requests ?? 0) + Number(usage?.rooms ?? 0);

  if (used > 0) {
    throw new AppError(
      'Mata kuliah masih dipakai oleh materi, permintaan partner, atau ruang belajar. Hapus turunannya terlebih dahulu.',
      409,
      'course_in_use'
    );
  }

  await execute('DELETE FROM courses WHERE id = ?', [id]);
  return course;
}