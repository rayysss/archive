/**
 * Smoke test end-to-end untuk OceanStudy.
 *
 * Prasyarat:
 *   1. MySQL XAMPP berjalan.
 *   2. Server aplikasi sudah hidup (`npm run demo`) pada BASE_URL.
 *   3. .env berisi ADMIN_PASSWORD.
 *
 * Jalankan: npm test
 *
 * Tes ini membuat data percobaan (satu mata kuliah + satu materi), lalu
 * menghapusnya kembali. Data demo lain tidak diubah.
 */

import fs from 'node:fs';
import path from 'node:path';
import { one, execute, pool } from '../src/config/database.js';
import { config } from '../src/config/index.js';
import { hashToken, hashResetToken } from '../src/utils/token.js';

const BASE_URL = process.env.BASE_URL || config.appUrl;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || config.admin.password;
const STAMP = Date.now().toString().slice(-6);
const TEST_TOKEN = '482910';
const NEW_TOKEN = '739251';

const results = [];
let testUserId = null;
const groupUserIds = [];
const groupRoomIds = [];
let groupRoomId = null;

function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${condition || !detail ? '' : ` — ${detail}`}`);
}

class CookieJar {
  constructor() {
    this.cookies = new Map();
  }

  header() {
    return [...this.cookies.entries()].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  absorb(response) {
    const list = response.headers.getSetCookie?.() ?? [];

    for (const raw of list) {
      const pair = raw.split(';')[0];
      const index = pair.indexOf('=');

      if (index > 0) {
        this.cookies.set(pair.slice(0, index), pair.slice(index + 1));
      }
    }
  }
}

async function request(jar, pathname, options = {}) {
  const { method = 'GET', form, json, headers = {} } = options;
  const url = pathname.startsWith('http') ? pathname : `${BASE_URL}${pathname}`;
  const init = { method, redirect: 'manual', headers: { ...headers } };

  if (jar && jar.header()) {
    init.headers.cookie = jar.header();
  }

  if (form) {
    init.body = new URLSearchParams(form).toString();
    init.headers['content-type'] = 'application/x-www-form-urlencoded';
  }

  if (json) {
    init.body = JSON.stringify(json);
    init.headers['content-type'] = 'application/json';
  }

  const response = await fetch(url, init);
  jar?.absorb(response);
  const text = await response.text();

  return {
    status: response.status,
    location: response.headers.get('location') || '',
    setCookie: response.headers.getSetCookie?.() ?? [],
    text,
  };
}

async function requestMultipart(jar, pathname, formData, headers = {}) {
  const url = pathname.startsWith('http') ? pathname : `${BASE_URL}${pathname}`;
  const init = { method: 'POST', redirect: 'manual', headers: { ...headers }, body: formData };

  if (jar && jar.header()) {
    init.headers.cookie = jar.header();
  }

  const response = await fetch(url, init);
  jar?.absorb(response);
  const text = await response.text();

  return {
    status: response.status,
    location: response.headers.get('location') || '',
    setCookie: response.headers.getSetCookie?.() ?? [],
    text,
  };
}

function csrfFrom(html) {
  const match = html.match(/id="app-context">([\s\S]*?)<\/script>/);
  if (!match) return '';

  try {
    return JSON.parse(match[1]).csrfToken || '';
  } catch {
    return '';
  }
}

function formToken(html) {
  const match = html.match(/name="_token" value="([^"]+)"/);
  return match ? match[1] : csrfFrom(html);
}

async function main() {
  console.log(`Smoke test OceanStudy di ${BASE_URL}\n`);

  // ---------- Halaman publik ----------
  const home = await request(null, '/');
  check('GET / mengembalikan 200', home.status === 200, `status ${home.status}`);
  check('Halaman awal memuat form login token', home.text.includes('login-form'));

  const missing = await request(null, '/halaman-tidak-ada');
  check('Halaman tidak dikenal mengembalikan 404', missing.status === 404, `status ${missing.status}`);
  check('Halaman 404 memakai layout aplikasi', missing.text.includes('OceanStudy'));

  const apiGuest = await request(null, '/api/academic');
  check('API tanpa identitas mengembalikan 401', apiGuest.status === 401, `status ${apiGuest.status}`);

  check('Halaman awal memuat tab peran admin', home.text.includes('data-role-tab="admin"'));

  const adminRolePage = await request(null, '/?role=admin');
  check('Halaman awal ?role=admin 200', adminRolePage.status === 200, `status ${adminRolePage.status}`);
  check('Panel admin tampil tanpa kelas hidden', /id="panel-admin"[^>]*class="(?![^"]*hidden)/.test(adminRolePage.text));

  // ---------- Saran identitas ----------
  const shortSuggest = await request(null, '/api/identity/suggest?q=ab');
  check('Saran nama < 3 karakter mengembalikan 200', shortSuggest.status === 200, `status ${shortSuggest.status}`);

  try {
    const payload = JSON.parse(shortSuggest.text);
    check('Saran nama pendek kosong', Array.isArray(payload.suggestions) && payload.suggestions.length === 0);
  } catch {
    check('Saran nama pendek berupa JSON', false, shortSuggest.text.slice(0, 80));
  }

  const knownUser = await one('SELECT name FROM users WHERE CHAR_LENGTH(name) >= 4 ORDER BY id ASC LIMIT 1');

  if (!knownUser) {
    check('Data pengguna tersedia untuk tes saran nama', false, 'tabel users kosong');
  } else {
    const term = encodeURIComponent(knownUser.name.slice(0, 4));
    const suggest = await request(null, `/api/identity/suggest?q=${term}`);

    check('Saran nama 200 untuk kata kunci valid', suggest.status === 200, `status ${suggest.status}`);

    try {
      const payload = JSON.parse(suggest.text);
      const items = payload.suggestions || [];
      const valid = items.length > 0 && items.length <= 5 &&
        items.every((item) => item.name && item.faculty && item.major);

      check('Saran nama berisi maksimal 5 data lengkap', valid, `jumlah ${items.length}`);
    } catch {
      check('Saran nama berupa JSON valid', false, suggest.text.slice(0, 80));
    }

    const wildcard = await request(null, '/api/identity/suggest?q=%25%25%25');
    check('Saran nama aman terhadap wildcard LIKE', wildcard.status === 200, `status ${wildcard.status}`);
  }

  // ---------- Admin ----------
  if (!ADMIN_PASSWORD) {
    check('ADMIN_PASSWORD tersedia untuk tes admin', false, 'isi ADMIN_PASSWORD di .env');
  } else {
    const admin = new CookieJar();

    const guard = await request(admin, '/admin');
    check('Admin tanpa sesi diarahkan ke login', guard.status === 302 && guard.location === '/admin/login');

    const loginPage = await request(admin, '/admin/login');
    check('Halaman login admin 200', loginPage.status === 200, `status ${loginPage.status}`);
    const loginToken = formToken(loginPage.text);

    const wrong = await request(admin, '/admin/login', {
      method: 'POST',
      form: { _token: loginToken, password: 'salah-sekali', next: '/admin' },
    });
    check('Password salah ditolak', wrong.status === 302 && wrong.location === '/admin/login');

    const login = await request(admin, '/admin/login', {
      method: 'POST',
      form: { _token: loginToken, password: ADMIN_PASSWORD, next: '/admin' },
    });
    check('Login admin berhasil', login.status === 302 && login.location === '/admin', `${login.status} ${login.location}`);

    const dashboard = await request(admin, '/admin');
    check('Dashboard admin 200', dashboard.status === 200, `status ${dashboard.status}`);
    check('Dashboard menampilkan ringkasan', dashboard.text.includes('Dashboard admin'));
    const adminToken = csrfFrom(dashboard.text);

    // Validasi kosong.
    const emptyCourse = await request(admin, '/admin/courses', {
      method: 'POST',
      form: { _token: adminToken, major: '', semester: '', courseCode: '', courseName: '', lecturerName: '' },
    });
    check('Form mata kuliah kosong ditolak 422', emptyCourse.status === 422, `status ${emptyCourse.status}`);
    check('Pesan validasi prodi tampil', emptyCourse.text.includes('Program studi wajib'));

    // Buat mata kuliah uji.
    const courseCode = `SMK-${STAMP}`;
    const coursePayload = {
      _token: adminToken,
      major: 'Informatika',
      semester: '3',
      courseCode,
      courseName: `Mata Kuliah Uji ${STAMP}`,
      lecturerName: 'Dosen Penguji',
    };

    const createCourse = await request(admin, '/admin/courses', { method: 'POST', form: coursePayload });
    check('Tambah mata kuliah berhasil', createCourse.status === 302 && createCourse.location === '/admin/courses', `${createCourse.status} ${createCourse.location}`);

    const course = await one('SELECT id FROM courses WHERE course_code = ? LIMIT 1', [courseCode]);
    check('Mata kuliah tersimpan di database', Boolean(course));

    const duplicateCourse = await request(admin, '/admin/courses', { method: 'POST', form: coursePayload });
    check('Mata kuliah duplikat ditolak 422', duplicateCourse.status === 422, `status ${duplicateCourse.status}`);
    check('Pesan duplikat mata kuliah tampil', duplicateCourse.text.includes('sudah ada'));

    // Buat materi uji.
    const materialTitle = `Materi Uji ${STAMP}`;
    const materialPayload = {
      _token: adminToken,
      courseId: String(course?.id ?? ''),
      meetingNumber: '4',
      title: materialTitle,
      cheatSheetMd: `Ringkasan uji otomatis ${STAMP}: tiga poin utama untuk verifikasi.`,
      fullContentMd: `Modul uji otomatis ${STAMP}. Bagian ini cukup panjang untuk lolos validasi minimal lima puluh karakter.`,
    };

    const createMaterial = await request(admin, '/admin/materials', { method: 'POST', form: materialPayload });
    check('Tambah materi berhasil', createMaterial.status === 302, `status ${createMaterial.status}`);

    const material = await one('SELECT id FROM materials WHERE title = ? LIMIT 1', [materialTitle]);
    check('Materi tersimpan di database', Boolean(material));

    const duplicateMaterial = await request(admin, '/admin/materials', { method: 'POST', form: materialPayload });
    check('Materi duplikat ditolak 422', duplicateMaterial.status === 422, `status ${duplicateMaterial.status}`);

    // Edit materi.
    const editMaterial = await request(admin, `/admin/materials/${material?.id}`, {
      method: 'POST',
      form: { ...materialPayload, title: `${materialTitle} revisi` },
    });
    check('Edit materi berhasil', editMaterial.status === 302, `status ${editMaterial.status}`);

    // Hapus mata kuliah yang masih punya materi harus gagal.
    const blocked = await request(admin, `/admin/courses/${course?.id}/delete`, {
      method: 'POST',
      form: { _token: adminToken },
    });
    check('Hapus mata kuliah berisi materi ditolak', blocked.status === 302, `status ${blocked.status}`);

    const blockedPage = await request(admin, '/admin/courses');
    check('Pesan penolakan hapus tampil', blockedPage.text.includes('masih dipakai'));

    // Hapus materi lalu mata kuliah uji.
    const deleteMaterial = await request(admin, `/admin/materials/${material?.id}/delete`, {
      method: 'POST',
      form: { _token: adminToken },
    });
    check('Hapus materi berhasil', deleteMaterial.status === 302, `status ${deleteMaterial.status}`);

    const deletedMaterial = await one('SELECT id FROM materials WHERE id = ? LIMIT 1', [material?.id]);
    check('Materi benar-benar hilang dari database', deletedMaterial === null);

    // ---------- Upload PDF materi ----------
    const pdfTitle = `Materi PDF ${STAMP}`;
    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

    const pdfForm = new FormData();
    pdfForm.set('_token', adminToken);
    pdfForm.set('courseId', String(course?.id ?? ''));
    pdfForm.set('meetingNumber', '5');
    pdfForm.set('title', pdfTitle);
    pdfForm.set('cheatSheetMd', `Ringkasan PDF uji otomatis ${STAMP} dengan tiga poin utama.`);
    pdfForm.set('fullContentMd', `Modul PDF uji otomatis ${STAMP}. Isi paragraf ini cukup panjang untuk lolos validasi minimal lima puluh karakter.`);
    pdfForm.set('file', new Blob([pdfBytes], { type: 'application/pdf' }), `uji-${STAMP}.pdf`);

    const pdfCreate = await requestMultipart(admin, '/admin/materials', pdfForm);
    check('Upload PDF materi berhasil', pdfCreate.status === 302, `status ${pdfCreate.status}`);

    const pdfMaterial = await one(
      'SELECT id, file_url, file_name, file_size FROM materials WHERE title = ? LIMIT 1',
      [pdfTitle]
    );
    const pdfDiskPath = pdfMaterial?.file_url
      ? path.join(process.cwd(), 'public', pdfMaterial.file_url.replace(/^\//, ''))
      : '';

    check('Metadata PDF tersimpan di database', Boolean(pdfMaterial?.file_name) && Number(pdfMaterial?.file_size) > 0);
    check('File PDF tersimpan di public/uploads/pdfs', Boolean(pdfDiskPath) && fs.existsSync(pdfDiskPath));
    check('Path PDF memakai folder uploads', String(pdfMaterial?.file_url ?? '').startsWith('/uploads/pdfs/'));

    const badPdfForm = new FormData();
    badPdfForm.set('_token', adminToken);
    badPdfForm.set('courseId', String(course?.id ?? ''));
    badPdfForm.set('meetingNumber', '6');
    badPdfForm.set('title', `PDF Palsu ${STAMP}`);
    badPdfForm.set('cheatSheetMd', `Ringkasan PDF palsu ${STAMP} dengan tiga poin utama.`);
    badPdfForm.set('fullContentMd', `Modul PDF palsu ${STAMP}. Isi paragraf ini cukup panjang untuk lolos validasi minimal lima puluh karakter.`);
    badPdfForm.set('file', new Blob([Buffer.from('bukan pdf sama sekali')], { type: 'application/pdf' }), `palsu-${STAMP}.pdf`);

    const badPdf = await requestMultipart(admin, '/admin/materials', badPdfForm);
    check('File dengan isi bukan PDF ditolak 422', badPdf.status === 422, `status ${badPdf.status}`);
    check('Pesan PDF tidak valid tampil', badPdf.text.includes('tidak dikenali sebagai PDF'));

    const wrongTypeForm = new FormData();
    wrongTypeForm.set('_token', adminToken);
    wrongTypeForm.set('courseId', String(course?.id ?? ''));
    wrongTypeForm.set('meetingNumber', '7');
    wrongTypeForm.set('title', `File Teks ${STAMP}`);
    wrongTypeForm.set('cheatSheetMd', `Ringkasan file teks ${STAMP} dengan tiga poin utama.`);
    wrongTypeForm.set('fullContentMd', `Modul file teks ${STAMP}. Isi paragraf ini cukup panjang untuk lolos validasi minimal lima puluh karakter.`);
    wrongTypeForm.set('file', new Blob([Buffer.from('catatan teks')], { type: 'text/plain' }), `catatan-${STAMP}.txt`);

    const wrongType = await requestMultipart(admin, '/admin/materials', wrongTypeForm);
    check('Upload selain PDF ditolak 422', wrongType.status === 422, `status ${wrongType.status}`);
    check('Pesan format PDF tampil', wrongType.text.includes('harus berupa file PDF'));

    const pdfBaseFields = {
      courseId: String(course?.id ?? ''),
      meetingNumber: '5',
      title: pdfTitle,
      cheatSheetMd: `Ringkasan PDF uji otomatis ${STAMP} dengan tiga poin utama.`,
      fullContentMd: `Modul PDF uji otomatis ${STAMP}. Isi paragraf ini cukup panjang untuk lolos validasi minimal lima puluh karakter.`,
    };

    const replaceForm = new FormData();
    replaceForm.set('_token', adminToken);
    for (const [key, value] of Object.entries(pdfBaseFields)) replaceForm.set(key, value);
    replaceForm.set('file', new Blob([pdfBytes], { type: 'application/pdf' }), `ganti-${STAMP}.pdf`);

    const replacePdf = await requestMultipart(admin, `/admin/materials/${pdfMaterial?.id}`, replaceForm);
    check('Ganti lampiran PDF berhasil', replacePdf.status === 302, `status ${replacePdf.status}`);

    const replacedRow = await one('SELECT file_url FROM materials WHERE id = ? LIMIT 1', [pdfMaterial?.id]);
    const replacedPath = replacedRow?.file_url
      ? path.join(process.cwd(), 'public', replacedRow.file_url.replace(/^\//, ''))
      : '';

    check('File lama terhapus setelah diganti', Boolean(pdfDiskPath) && !fs.existsSync(pdfDiskPath));
    check('File pengganti tersimpan di disk', Boolean(replacedPath) && fs.existsSync(replacedPath));

    const removePdf = await request(admin, `/admin/materials/${pdfMaterial?.id}`, {
      method: 'POST',
      form: { _token: adminToken, ...pdfBaseFields, removeFile: '1' },
    });
    check('Hapus lampiran lewat formulir edit berhasil', removePdf.status === 302, `status ${removePdf.status}`);

    const removedRow = await one('SELECT file_url, file_name FROM materials WHERE id = ? LIMIT 1', [pdfMaterial?.id]);
    check('Metadata lampiran dikosongkan', removedRow?.file_url === null && removedRow?.file_name === null);
    check('File lampiran terhapus saat removeFile', Boolean(replacedPath) && !fs.existsSync(replacedPath));

    const finalForm = new FormData();
    finalForm.set('_token', adminToken);
    for (const [key, value] of Object.entries(pdfBaseFields)) finalForm.set(key, value);
    finalForm.set('file', new Blob([pdfBytes], { type: 'application/pdf' }), `akhir-${STAMP}.pdf`);

    const finalUpload = await requestMultipart(admin, `/admin/materials/${pdfMaterial?.id}`, finalForm);
    check('Upload ulang lampiran setelah dihapus berhasil', finalUpload.status === 302, `status ${finalUpload.status}`);

    const finalRow = await one('SELECT file_url FROM materials WHERE id = ? LIMIT 1', [pdfMaterial?.id]);
    const finalPath = finalRow?.file_url
      ? path.join(process.cwd(), 'public', finalRow.file_url.replace(/^\//, ''))
      : '';

    const pdfDelete = await request(admin, `/admin/materials/${pdfMaterial?.id}/delete`, {
      method: 'POST',
      form: { _token: adminToken },
    });
    check('Hapus materi PDF berhasil', pdfDelete.status === 302, `status ${pdfDelete.status}`);
    check('File PDF ikut terhapus dari disk', Boolean(finalPath) && !fs.existsSync(finalPath));

    const deleteCourse = await request(admin, `/admin/courses/${course?.id}/delete`, {
      method: 'POST',
      form: { _token: adminToken },
    });
    check('Hapus mata kuliah berhasil', deleteCourse.status === 302, `status ${deleteCourse.status}`);

    const deletedCourse = await one('SELECT id FROM courses WHERE id = ? LIMIT 1', [course?.id]);
    check('Mata kuliah benar-benar hilang dari database', deletedCourse === null);
  }

  // ---------- Mahasiswa: identitas ----------
  const student = new CookieJar();
  const welcome = await request(student, '/');
  const studentToken = csrfFrom(welcome.text);
  const academicMatch = welcome.text.match(/id="academic-data">([\s\S]*?)<\/script>/);
  let academic = { prodi: [] };

  try {
    academic = JSON.parse(academicMatch?.[1] ?? '{"prodi":[]}');
  } catch {
    academic = { prodi: [] };
  }

  const prodiOptions = Array.isArray(academic.prodi) ? academic.prodi : [];
  const prodiName = prodiOptions[0]?.name;

  if (!prodiName) {
    check('Data program studi tersedia untuk tes identitas', false, 'tidak ada prodi pada halaman awal');
  } else {
    check('Halaman awal hanya menawarkan prodi kurasi', prodiOptions.length === 2, `${prodiOptions.length} prodi`);

    const smokeEmail = `smoke.${STAMP}@demo.oceanstudy.local`;

    const shortToken = await request(student, '/api/register', {
      method: 'POST',
      headers: { 'x-csrf-token': studentToken },
      json: { name: `Smoke ${STAMP}`, major: prodiName, semester: 3, email: smokeEmail, token: '123', tokenConfirm: '123' },
    });
    check('Registrasi token kurang dari 6 digit ditolak', shortToken.status === 422, `status ${shortToken.status}`);

    const mismatchToken = await request(student, '/api/register', {
      method: 'POST',
      headers: { 'x-csrf-token': studentToken },
      json: { name: `Smoke ${STAMP}`, major: prodiName, semester: 3, email: smokeEmail, token: TEST_TOKEN, tokenConfirm: '000000' },
    });
    check('Konfirmasi token berbeda ditolak', mismatchToken.status === 422, `status ${mismatchToken.status}`);

    const identity = await request(student, '/api/register', {
      method: 'POST',
      headers: { 'x-csrf-token': studentToken },
      json: {
        name: `Smoke ${STAMP}`,
        major: prodiName,
        semester: 3,
        email: smokeEmail,
        token: TEST_TOKEN,
        tokenConfirm: TEST_TOKEN,
      },
    });
    check('Registrasi mahasiswa dengan token 6 digit berhasil', identity.status === 201, `status ${identity.status} ${identity.text.slice(0, 120)}`);

    let refreshedToken = studentToken;

    try {
      const identityPayload = JSON.parse(identity.text);
      testUserId = identityPayload?.user?.id ?? null;
      refreshedToken = identityPayload?.csrfToken || studentToken;
      check(
        'Respons registrasi tidak memuat fakultas',
        identityPayload?.user && !Object.hasOwn(identityPayload.user, 'faculty')
      );
    } catch {
      testUserId = null;
    }

    const duplicateRegister = await request(student, '/api/register', {
      method: 'POST',
      headers: { 'x-csrf-token': refreshedToken },
      json: {
        name: `Smoke ${STAMP}`,
        major: prodiName,
        semester: 3,
        email: `lain.${STAMP}@demo.oceanstudy.local`,
        token: TEST_TOKEN,
        tokenConfirm: TEST_TOKEN,
      },
    });
    check('Registrasi identitas duplikat ditolak 409', duplicateRegister.status === 409, `status ${duplicateRegister.status}`);

    const loginJar = new CookieJar();
    const loginPage = await request(loginJar, '/');
    const loginCsrf = csrfFrom(loginPage.text);

    const wrongToken = await request(loginJar, '/api/login', {
      method: 'POST',
      headers: { 'x-csrf-token': loginCsrf },
      json: { name: `Smoke ${STAMP}`, major: prodiName, semester: 3, token: '000000' },
    });
    check('Login dengan token salah ditolak 401', wrongToken.status === 401, `status ${wrongToken.status}`);

    const login = await request(loginJar, '/api/login', {
      method: 'POST',
      headers: { 'x-csrf-token': loginCsrf },
      json: { name: `Smoke ${STAMP}`, major: prodiName, semester: 3, token: TEST_TOKEN },
    });
    check('Login dengan token benar berhasil', login.status === 200, `status ${login.status} ${login.text.slice(0, 120)}`);

    const loginMenu = await request(loginJar, '/menu');
    check('Menu mahasiswa 200 setelah login token', loginMenu.status === 200, `status ${loginMenu.status}`);

    const menu = await request(student, '/menu');
    check('Menu mahasiswa 200 setelah registrasi', menu.status === 200, `status ${menu.status}`);

    const academicApi = await request(student, '/api/academic');
    check('API akademik 200 untuk pengguna', academicApi.status === 200, `status ${academicApi.status}`);

    // ---------- Otorisasi ruang & tawaran ----------
    const room = await one('SELECT id FROM study_rooms ORDER BY id ASC LIMIT 1');

    if (room) {
      const roomState = await request(student, `/api/rooms/${room.id}`);
      check('Ruang milik orang lain tidak dapat dibaca', roomState.status === 403, `status ${roomState.status}`);

      const roomMessage = await request(student, `/api/rooms/${room.id}/messages`, {
        method: 'POST',
        headers: { 'x-csrf-token': refreshedToken },
        json: { content: 'Pesan uji tanpa izin' },
      });
      check('Kirim pesan ke ruang bukan miliknya ditolak', roomMessage.status === 403, `status ${roomMessage.status}`);
    }

    const foreignRequest = await one(
      'SELECT id FROM match_requests WHERE user_id <> ? ORDER BY id ASC LIMIT 1',
      [testUserId ?? 0]
    );

    if (foreignRequest) {
      const offers = await request(student, `/api/match/${foreignRequest.id}/offers`);
      check('Tawaran partner milik orang lain tidak dapat dibaca', offers.status === 404, `status ${offers.status}`);
    }

    // ---------- Kuis ----------
    const material = await one('SELECT id FROM materials ORDER BY id ASC LIMIT 1');

    if (!material) {
      check('Materi tersedia untuk tes kuis', false, 'database tidak punya materi');
    } else {
      const generate = await request(student, '/api/quiz/generate', {
        method: 'POST',
        headers: { 'x-csrf-token': refreshedToken },
        json: { materialId: material.id, skillLevel: 'pemula', questionType: 'conceptual', goal: 'uji otomatis', count: 3 },
      });
      check('Generate kuis berhasil', generate.status === 201, `status ${generate.status} ${generate.text.slice(0, 120)}`);

      let quiz = null;
      try {
        quiz = JSON.parse(generate.text);
      } catch {
        quiz = null;
      }

      if (quiz?.sessionId) {
        const earlyFinish = await request(student, `/api/quiz/${quiz.sessionId}/finish`, {
          method: 'POST',
          headers: { 'x-csrf-token': refreshedToken },
        });
        check('Kuis tidak bisa diselesaikan sebelum semua soal dijawab', earlyFinish.status === 400, `status ${earlyFinish.status}`);

        let answered = 0;

        for (let index = 0; index < quiz.total; index += 1) {
          const answer = await request(student, `/api/quiz/${quiz.sessionId}/answer`, {
            method: 'POST',
            headers: { 'x-csrf-token': refreshedToken },
            json: { index, choice: 'A' },
          });

          if (answer.status === 200) {
            answered += 1;
          }
        }

        check('Semua soal dapat dijawab', answered === quiz.total, `${answered}/${quiz.total}`);

        const finish = await request(student, `/api/quiz/${quiz.sessionId}/finish`, {
          method: 'POST',
          headers: { 'x-csrf-token': refreshedToken },
        });
        check('Selesaikan kuis berhasil', finish.status === 200, `status ${finish.status} ${finish.text.slice(0, 120)}`);

        const result = await request(student, `/quiz/result/${quiz.sessionId}`);
        check('Halaman hasil kuis 200', result.status === 200, `status ${result.status}`);
      }
    }

    // ---------- Dua peran dalam satu browser ----------
    if (ADMIN_PASSWORD) {
      const adminFromStudent = await request(student, '/admin/login');
      const dualToken = formToken(adminFromStudent.text);

      const dualLogin = await request(student, '/admin/login', {
        method: 'POST',
        form: { _token: dualToken, password: ADMIN_PASSWORD, next: '/admin' },
      });
      check(
        'Login admin dari sesi mahasiswa berhasil',
        dualLogin.status === 302 && dualLogin.location === '/admin',
        `${dualLogin.status} ${dualLogin.location}`
      );

      const stillStudent = await request(student, '/menu');
      check('Sesi mahasiswa tetap aktif setelah login admin', stillStudent.status === 200, `status ${stillStudent.status}`);

      const adminAccess = await request(student, '/admin');
      check('Sesi admin aktif di browser yang sama', adminAccess.status === 200, `status ${adminAccess.status}`);
    }
  }

  // ---------- Grup belajar 3 sampai 5 ----------
  let groupMaterial = await one(
    `SELECT m.id AS material_id, m.title, c.id AS course_id, c.semester, c.course_name
       FROM materials m
       JOIN courses c ON c.id = m.course_id
      WHERE NOT EXISTS (
        SELECT 1 FROM match_requests mr
         WHERE mr.material_id = m.id
           AND mr.semester = c.semester
           AND mr.status IN ('searching', 'offered', 'matched')
      )
      ORDER BY m.id ASC
      LIMIT 1`
  );

  if (!groupMaterial) {
    groupMaterial = await one(
      `SELECT m.id AS material_id, m.title, c.id AS course_id, c.semester, c.course_name
         FROM materials m
         JOIN courses c ON c.id = m.course_id
        ORDER BY m.id ASC
        LIMIT 1`
    );
  }

  if (!groupMaterial) {
    check('Materi tersedia untuk tes grup', false, 'database tidak punya materi');
  } else {
    const groupJars = [];
    const groupTokens = [];

    for (let index = 0; index < 4; index += 1) {
      const jar = new CookieJar();
      const page = await request(jar, '/');
      const token = csrfFrom(page.text);
      const created = await request(jar, '/api/register', {
        method: 'POST',
        headers: { 'x-csrf-token': token },
        json: {
          name: `Grup ${index + 1} ${STAMP}`,
          major: prodiName,
          semester: groupMaterial.semester,
          email: `grup.${index + 1}.${STAMP}@demo.oceanstudy.local`,
          token: TEST_TOKEN,
          tokenConfirm: TEST_TOKEN,
        },
      });

      let id = null;
      try {
        id = JSON.parse(created.text)?.user?.id ?? null;
      } catch {
        id = null;
      }

      if (created.status === 201 && id) {
        groupUserIds.push(id);
        groupJars.push(jar);
        groupTokens.push(csrfFrom((await request(jar, '/menu')).text) || token);
      }
    }

    check('Empat identitas uji grup dibuat', groupJars.length === 4, `${groupJars.length}/4`);

    if (groupJars.length === 4) {
      const searchBody = {
        courseId: groupMaterial.course_id,
        materialId: groupMaterial.material_id,
        semester: groupMaterial.semester,
        groupSize: 5,
      };
      const outcomes = [];

      for (let index = 0; index < 3; index += 1) {
        const response = await request(groupJars[index], '/api/match/search', {
          method: 'POST',
          headers: { 'x-csrf-token': groupTokens[index] },
          json: searchBody,
        });

        let payload = null;
        try {
          payload = JSON.parse(response.text);
        } catch {
          payload = null;
        }
        outcomes.push(payload);
      }

      for (const outcome of outcomes) {
        if (outcome?.roomId) groupRoomIds.push(outcome.roomId);
      }

      check(
        'Anggota pertama menunggu kuorum',
        outcomes[0]?.status === 'waiting' && Number(outcomes[0]?.waitingCount) === 1,
        `${outcomes[0]?.status} ${outcomes[0]?.waitingCount}`
      );
      check(
        'Anggota kedua menunggu kuorum',
        outcomes[1]?.status === 'waiting' && Number(outcomes[1]?.waitingCount) === 2,
        `${outcomes[1]?.status} ${outcomes[1]?.waitingCount}`
      );
      check(
        'Anggota ketiga membentuk grup',
        outcomes[2]?.status === 'matched' && Number(outcomes[2]?.groupSize) === 5,
        `${outcomes[2]?.status} ${outcomes[2]?.groupSize}`
      );

      groupRoomId = outcomes[2]?.roomId ?? null;

      if (groupRoomId) {
        const roomRow = await one('SELECT group_size FROM study_rooms WHERE id = ? LIMIT 1', [groupRoomId]);
        check('Ruang grup memakai kapasitas 5', Number(roomRow?.group_size) === 5, `group_size ${roomRow?.group_size}`);

        const joinSearch = await request(groupJars[3], '/api/match/search', {
          method: 'POST',
          headers: { 'x-csrf-token': groupTokens[3] },
          json: searchBody,
        });

        let joinPayload = null;
        try {
          joinPayload = JSON.parse(joinSearch.text);
        } catch {
          joinPayload = null;
        }

        check(
          'Anggota keempat ditawari join room',
          joinPayload?.status === 'join'
            && Number(joinPayload?.memberCount) === 3
            && Number(joinPayload?.capacity) === 5,
          `${joinPayload?.status} ${joinPayload?.memberCount}/${joinPayload?.capacity}`
        );

        if (joinPayload?.status === 'join') {
          const join = await request(groupJars[3], '/api/match/join', {
            method: 'POST',
            headers: { 'x-csrf-token': groupTokens[3] },
            json: { roomId: joinPayload.roomId, requestId: joinPayload.requestId },
          });
          check('Join room grup berhasil', join.status === 200, `status ${join.status} ${join.text.slice(0, 120)}`);

          const roomState = await request(groupJars[3], `/api/rooms/${joinPayload.roomId}`);
          let statePayload = null;
          try {
            statePayload = JSON.parse(roomState.text);
          } catch {
            statePayload = null;
          }

          check('Ruang grup berisi 4 anggota', statePayload?.participants?.length === 4, `${statePayload?.participants?.length ?? 0}/4`);

          const roomPage = await request(groupJars[3], `/room/${joinPayload.roomId}`);
          check('Halaman ruang grup 200', roomPage.status === 200, `status ${roomPage.status}`);
        }
      }
    }
  }

  // ---------- Logout mahasiswa ----------
  const logoutJar = new CookieJar();
  const logoutPage = await request(logoutJar, '/');
  const logoutToken = csrfFrom(logoutPage.text);
  const logoutIdentity = await request(logoutJar, '/api/register', {
    method: 'POST',
    headers: { 'x-csrf-token': logoutToken },
    json: {
      name: `Logout ${STAMP}`,
      major: prodiName,
      semester: 2,
      email: `logout.${STAMP}@demo.oceanstudy.local`,
      token: TEST_TOKEN,
      tokenConfirm: TEST_TOKEN,
    },
  });

  let logoutUserId = null;
  try {
    logoutUserId = JSON.parse(logoutIdentity.text)?.user?.id ?? null;
  } catch {
    logoutUserId = null;
  }

  check('Identitas untuk tes logout dibuat', logoutIdentity.status === 201 && Boolean(logoutUserId));

  const logoutMenu = await request(logoutJar, '/menu');
  const logoutCsrf = csrfFrom(logoutMenu.text) || logoutToken;

  const logout = await request(logoutJar, '/api/logout', {
    method: 'POST',
    headers: { 'x-csrf-token': logoutCsrf },
  });

  let logoutPayload = null;
  try {
    logoutPayload = JSON.parse(logout.text);
  } catch {
    logoutPayload = null;
  }

  check('Logout mahasiswa berhasil', logout.status === 200 && logoutPayload?.ok === true, `status ${logout.status}`);
  check(
    'Cookie sesi dibersihkan saat logout',
    logout.setCookie.some((cookie) => cookie.startsWith('ocean.sid=') && /Expires=Thu, 01 Jan 1970/i.test(cookie)),
    logout.setCookie.join(' | ').slice(0, 160)
  );

  const afterLogoutPage = await request(logoutJar, '/menu');
  check(
    'Menu tidak dapat diakses setelah logout',
    afterLogoutPage.status === 302 && afterLogoutPage.location === '/',
    `${afterLogoutPage.status} ${afterLogoutPage.location}`
  );

  const afterLogoutApi = await request(logoutJar, '/api/academic');
  check('API akademik 401 setelah logout', afterLogoutApi.status === 401, `status ${afterLogoutApi.status}`);

  if (logoutUserId) {
    await execute('DELETE FROM users WHERE id = ?', [logoutUserId]).catch(() => {});
  }

  // ---------- Lupa token dan reset ----------
  const resetUser = await one(
    `SELECT id, name, major, semester, email
       FROM users
      WHERE id BETWEEN 101 AND 108 AND email IS NOT NULL
      ORDER BY id ASC
      LIMIT 1`
  );

  if (!resetUser) {
    check('Akun seed dengan email tersedia untuk tes reset', false, 'tidak ada akun seed beremail');
  } else {
    const forgotJar = new CookieJar();
    const forgotPage = await request(forgotJar, '/forgot-token');
    check('Halaman lupa token 200', forgotPage.status === 200, `status ${forgotPage.status}`);
    check('Halaman lupa token memuat formulir', forgotPage.text.includes('Minta tautan reset'));

    const forgotToken = formToken(forgotPage.text);
    const identityPayload = {
      name: resetUser.name,
      major: resetUser.major,
      semester: String(resetUser.semester),
    };

    const wrongEmail = await request(forgotJar, '/forgot-token', {
      method: 'POST',
      form: { _token: forgotToken, ...identityPayload, email: `beda.${STAMP}@contoh.local` },
    });
    check('Reset dengan email berbeda ditolak 422', wrongEmail.status === 422, `status ${wrongEmail.status}`);
    check('Pesan email terkunci tampil', wrongEmail.text.includes('Email tidak sama dengan email yang terdaftar'));

    const forgotAgain = await request(forgotJar, '/forgot-token');
    const forgotToken2 = formToken(forgotAgain.text);
    const matchingEmail = await request(forgotJar, '/forgot-token', {
      method: 'POST',
      form: { _token: forgotToken2, ...identityPayload, email: resetUser.email },
    });
    check('Reset dengan email terdaftar diterima', matchingEmail.status === 302 && matchingEmail.location === '/forgot-token', `${matchingEmail.status} ${matchingEmail.location}`);

    // Simulasi tautan reset yang valid tanpa menunggu email sungguhan.
    const rawReset = `smoke${STAMP}${Date.now()}`.padEnd(64, 'a').slice(0, 64);
    await execute('DELETE FROM token_resets WHERE user_id = ?', [resetUser.id]);
    await execute(
      `INSERT INTO token_resets (user_id, token_hash, requested_email, expires_at, requested_ip)
       VALUES (?, ?, ?, ?, '127.0.0.1')`,
      [resetUser.id, hashResetToken(rawReset), resetUser.email, new Date(Date.now() + 10 * 60_000)]
    );

    const resetJar = new CookieJar();
    const resetPage = await request(resetJar, `/reset-token?token=${rawReset}`);
    check('Halaman reset token valid 200', resetPage.status === 200, `status ${resetPage.status}`);
    check('Halaman reset menampilkan formulir token baru', resetPage.text.includes('Buat token baru'));

    const resetCsrf = formToken(resetPage.text);
    const mismatchReset = await request(resetJar, '/reset-token', {
      method: 'POST',
      form: { _token: resetCsrf, token: rawReset, newToken: NEW_TOKEN, confirmToken: '111111' },
    });
    check('Konfirmasi token baru berbeda ditolak 422', mismatchReset.status === 422, `status ${mismatchReset.status}`);

    const resetCsrf2 = formToken(mismatchReset.text);
    const resetSubmit = await request(resetJar, '/reset-token', {
      method: 'POST',
      form: { _token: resetCsrf2, token: rawReset, newToken: NEW_TOKEN, confirmToken: NEW_TOKEN },
    });
    check('Reset token baru berhasil', resetSubmit.status === 302 && resetSubmit.location === '/', `${resetSubmit.status} ${resetSubmit.location}`);

    const reusedReset = await request(new CookieJar(), `/reset-token?token=${rawReset}`);
    check('Tautan reset tidak bisa dipakai dua kali', reusedReset.status === 400, `status ${reusedReset.status}`);

    const oldLoginJar = new CookieJar();
    const oldLoginPage = await request(oldLoginJar, '/');
    const oldLoginCsrf = csrfFrom(oldLoginPage.text);
    const oldTokenLogin = await request(oldLoginJar, '/api/login', {
      method: 'POST',
      headers: { 'x-csrf-token': oldLoginCsrf },
      json: { name: resetUser.name, major: resetUser.major, semester: Number(resetUser.semester), token: config.auth.demoToken },
    });
    check('Token lama tidak berlaku setelah reset', oldTokenLogin.status === 401, `status ${oldTokenLogin.status}`);

    const newTokenLogin = await request(oldLoginJar, '/api/login', {
      method: 'POST',
      headers: { 'x-csrf-token': oldLoginCsrf },
      json: { name: resetUser.name, major: resetUser.major, semester: Number(resetUser.semester), token: NEW_TOKEN },
    });
    check('Login dengan token baru berhasil', newTokenLogin.status === 200, `status ${newTokenLogin.status} ${newTokenLogin.text.slice(0, 120)}`);

    await execute('UPDATE users SET token_hash = ?, token_updated_at = NOW() WHERE id = ?', [hashToken(config.auth.demoToken), resetUser.id]);
    await execute('DELETE FROM token_resets WHERE user_id = ?', [resetUser.id]);
  }

  // ---------- Bersihkan data uji ----------
if (testUserId) {
  await execute('DELETE FROM quiz_sessions WHERE user_id = ?', [testUserId]).catch(() => {});
  await execute('DELETE FROM users WHERE id = ?', [testUserId]).catch(() => {});
}

if (groupRoomIds.length > 0) {
  for (const roomId of new Set(groupRoomIds)) {
    await execute('DELETE FROM study_rooms WHERE id = ?', [roomId]).catch(() => {});
  }
}

for (const id of groupUserIds) {
  await execute('DELETE FROM quiz_sessions WHERE user_id = ?', [id]).catch(() => {});
  await execute('DELETE FROM users WHERE id = ?', [id]).catch(() => {});
}

// ---------- Rekap ----------
  const failed = results.filter((entry) => !entry.ok);
  console.log(`\n${results.length - failed.length}/${results.length} pemeriksaan lulus.`);

  if (failed.length > 0) {
    console.log('\nYang perlu diperbaiki:');
    failed.forEach((entry) => console.log(`- ${entry.name}${entry.detail ? `: ${entry.detail}` : ''}`));
    process.exitCode = 1;
  }
}

try {
  await main();
} catch (error) {
  console.error('\nSmoke test gagal dijalankan:', error);
  process.exitCode = 1;
} finally {
  await pool.end().catch(() => {});
}