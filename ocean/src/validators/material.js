function clean(value) {
  return String(value ?? '').trim();
}

export function validateMaterialInput(input) {
  const values = {
    courseId: Number(input.courseId ?? input.course_id),
    meetingNumber: Number(input.meetingNumber ?? input.meeting_number),
    title: clean(input.title),
    cheatSheetMd: clean(input.cheatSheetMd ?? input.cheat_sheet_md),
    fullContentMd: clean(input.fullContentMd ?? input.full_content_md),
    fileUrl: clean(input.fileUrl ?? input.file_url),
  };

  const errors = {};

  if (!Number.isInteger(values.courseId) || values.courseId <= 0) {
    errors.courseId = 'Pilih mata kuliah yang valid.';
  }

  if (!Number.isInteger(values.meetingNumber) || values.meetingNumber < 1 || values.meetingNumber > 16) {
    errors.meetingNumber = 'Pertemuan harus berupa angka 1 sampai 16.';
  }

  if (values.title.length < 4 || values.title.length > 180) {
    errors.title = 'Judul harus 4–180 karakter.';
  }

  if (values.cheatSheetMd.length < 20 || values.cheatSheetMd.length > 20000) {
    errors.cheatSheetMd = 'Cheat sheet harus 20–20.000 karakter.';
  }

  if (values.fullContentMd.length < 50 || values.fullContentMd.length > 200000) {
    errors.fullContentMd = 'Modul lengkap harus 50–200.000 karakter.';
  }

  if (values.fileUrl && !/^(\/files\/|https?:\/\/)/i.test(values.fileUrl)) {
    errors.fileUrl = 'Lampiran harus diawali /files/ atau http(s)://.';
  }

  return { values, errors, valid: Object.keys(errors).length === 0 };
}