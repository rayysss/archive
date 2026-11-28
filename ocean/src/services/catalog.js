import { query, one } from '../db.js';
import { stripMarkdown } from '../lib/markdown.js';

let academicCache = null;
let academicCacheAt = 0;

export async function getAcademicOptions(force = false) {
  if (!force && academicCache && Date.now() - academicCacheAt < 60_000) {
    return academicCache;
  }

  const rows = await query(
    `SELECT DISTINCT faculty, major FROM courses ORDER BY faculty ASC, major ASC`
  );

  const faculties = [];

  for (const row of rows) {
    let faculty = faculties.find((item) => item.name === row.faculty);

    if (!faculty) {
      faculty = { name: row.faculty, majors: [] };
      faculties.push(faculty);
    }

    if (!faculty.majors.includes(row.major)) {
      faculty.majors.push(row.major);
    }
  }

  academicCache = { faculties };
  academicCacheAt = Date.now();

  return academicCache;
}

export function invalidateAcademicCache() {
  academicCache = null;
  academicCacheAt = 0;
}

export async function getCatalog() {
  const courses = await query(
    `SELECT c.id, c.faculty, c.major, c.semester, c.course_code, c.course_name,
            c.lecturer_name, COUNT(m.id) AS material_count
       FROM courses c
       LEFT JOIN materials m ON m.course_id = c.id
      GROUP BY c.id
      ORDER BY c.faculty ASC, c.major ASC, c.semester ASC, c.course_name ASC`
  );

  const materials = await query(
    `SELECT id, course_id, meeting_number, title
       FROM materials
      ORDER BY meeting_number ASC, title ASC`
  );

  return { courses, materials };
}

export async function getCourses() {
  return query(
    `SELECT id, faculty, major, semester, course_code, course_name, lecturer_name
       FROM courses
      ORDER BY faculty ASC, major ASC, semester ASC, course_name ASC`
  );
}

export async function browseMaterials(filters = {}) {
  const clauses = [];
  const params = [];

  const add = (column, value) => {
    if (value === undefined || value === null || value === '') {
      return;
    }
    clauses.push(`${column} = ?`);
    params.push(value);
  };

  add('c.faculty', filters.faculty);
  add('c.major', filters.major);
  add('c.semester', Number(filters.semester) || null);
  add('c.id', Number(filters.courseId) || null);
  add('m.id', Number(filters.materialId) || null);

  const search = String(filters.q ?? '').trim();
  if (search !== '') {
    clauses.push('(m.title LIKE ? OR m.cheat_sheet_md LIKE ? OR c.course_name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await query(
    `SELECT m.id, m.course_id, m.meeting_number, m.title, m.cheat_sheet_md,
            c.faculty, c.major, c.semester, c.course_code, c.course_name, c.lecturer_name
       FROM materials m
       JOIN courses c ON c.id = m.course_id
       ${where}
      ORDER BY c.faculty ASC, c.major ASC, c.semester ASC, c.course_name ASC, m.meeting_number ASC`,
    params
  );

  return rows.map((row) => ({
    ...row,
    excerpt: stripMarkdown(row.cheat_sheet_md, 145),
  }));
}

export async function getMaterial(id) {
  return one(
    `SELECT m.*, c.faculty, c.major, c.semester, c.course_code, c.course_name, c.lecturer_name
       FROM materials m
       JOIN courses c ON c.id = m.course_id
      WHERE m.id = ?
      LIMIT 1`,
    [id]
  );
}

export async function relatedMaterials(courseId, excludeId, limit = 3) {
  const rows = await query(
    `SELECT id, meeting_number, title
       FROM materials
      WHERE course_id = ? AND id <> ?
      ORDER BY meeting_number ASC
      LIMIT ?`,
    [courseId, excludeId, limit]
  );

  return rows;
}

export async function featuredForUser(user, limit = 3) {
  const rows = await query(
    `SELECT m.id, m.meeting_number, m.title, m.cheat_sheet_md,
            c.course_name, c.course_code, c.semester, c.major, c.lecturer_name
       FROM materials m
       JOIN courses c ON c.id = m.course_id
      WHERE c.major = ? AND c.semester = ?
      ORDER BY m.meeting_number ASC
      LIMIT ?`,
    [user.major, user.semester, limit]
  );

  if (rows.length >= limit) {
    return rows.map((row) => ({ ...row, excerpt: stripMarkdown(row.cheat_sheet_md, 120) }));
  }

  const ids = rows.map((row) => row.id);
  const fillers = await query(
    `SELECT m.id, m.meeting_number, m.title, m.cheat_sheet_md,
            c.course_name, c.course_code, c.semester, c.major, c.lecturer_name
       FROM materials m
       JOIN courses c ON c.id = m.course_id
      ${ids.length ? `WHERE m.id NOT IN (${ids.map(() => '?').join(',')})` : ''}
      ORDER BY m.id DESC
      LIMIT ?`,
    [...ids, limit - rows.length]
  );

  return [...rows, ...fillers].map((row) => ({
    ...row,
    excerpt: stripMarkdown(row.cheat_sheet_md, 120),
  }));
}

export async function getStats(userId) {
  const row = await one(
    `SELECT
       (SELECT COUNT(*) FROM materials) AS material_total,
       (SELECT COUNT(*) FROM courses) AS course_total,
       (SELECT COUNT(*) FROM room_participants rp
          JOIN study_rooms r ON r.id = rp.room_id
         WHERE rp.user_id = ? AND r.status = 'active') AS active_rooms,
       (SELECT COUNT(*) FROM quiz_sessions
         WHERE user_id = ? AND finished_at IS NULL) AS active_quizzes`,
    [userId, userId]
  );

  return row;
}