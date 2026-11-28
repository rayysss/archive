import { semesterOptions, resolveAcademic } from '../config/index.js';

function clean(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

export function validateCourseInput(input) {
  const majorInput = clean(input.major);
  const academic = resolveAcademic(majorInput);

  const values = {
    faculty: academic?.faculty ?? '',
    major: academic?.major ?? majorInput,
    semester: Number(input.semester),
    courseCode: clean(input.courseCode ?? input.course_code).toUpperCase(),
    courseName: clean(input.courseName ?? input.course_name),
    lecturerName: clean(input.lecturerName ?? input.lecturer_name),
  };

  const errors = {};

  if (!academic) {
    errors.major = 'Program studi wajib Informatika atau Sistem Informasi.';
  }

  if (!semesterOptions.includes(values.semester)) {
    errors.semester = 'Semester harus 1-7.';
  }

  if (!/^[A-Z0-9-]{2,20}$/.test(values.courseCode)) {
    errors.courseCode = 'Kode mata kuliah 2–20 karakter, hanya huruf, angka, dan tanda hubung.';
  }

  if (values.courseName.length < 3 || values.courseName.length > 150) {
    errors.courseName = 'Nama mata kuliah harus 3–150 karakter.';
  }

  if (values.lecturerName.length < 3 || values.lecturerName.length > 120) {
    errors.lecturerName = 'Nama dosen harus 3–120 karakter.';
  }

  return { values, errors, valid: Object.keys(errors).length === 0 };
}