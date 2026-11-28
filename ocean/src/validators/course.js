function clean(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

export function validateCourseInput(input) {
  const values = {
    faculty: clean(input.faculty),
    major: clean(input.major),
    semester: Number(input.semester),
    courseCode: clean(input.courseCode ?? input.course_code).toUpperCase(),
    courseName: clean(input.courseName ?? input.course_name),
    lecturerName: clean(input.lecturerName ?? input.lecturer_name),
  };

  const errors = {};

  if (values.faculty.length < 3 || values.faculty.length > 80) {
    errors.faculty = 'Fakultas harus 3–80 karakter.';
  }

  if (values.major.length < 3 || values.major.length > 80) {
    errors.major = 'Program studi harus 3–80 karakter.';
  }

  if (!Number.isInteger(values.semester) || values.semester < 1 || values.semester > 8) {
    errors.semester = 'Semester harus 1–8.';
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