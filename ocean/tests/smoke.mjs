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

import { one, execute, pool } from '../src/db.js';
import { config } from '../src/config.js';

const BASE_URL = process.env.BASE_URL || config.appUrl;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || config.admin.password;
const STAMP = Date.now().toString().slice(-6);

const results = [];
let testUserId = null;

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
  check('Halaman awal memuat form identitas', home.text.includes('identity-form'));

  const missing = await request(null, '/halaman-tidak-ada');
  check('Halaman tidak dikenal mengembalikan 404', missing.status === 404, `status ${missing.status}`);
  check('Halaman 404 memakai layout aplikasi', missing.text.includes('OceanStudy'));

  const apiGuest = await request(null, '/api/academic');
  check('API tanpa identitas mengembalikan 401', apiGuest.status === 401, `status ${apiGuest.status}`);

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
      form: { _token: adminToken, faculty: '', major: '', semester: '', courseCode: '', courseName: '', lecturerName: '' },
    });
    check('Form mata kuliah kosong ditolak 422', emptyCourse.status === 422, `status ${emptyCourse.status}`);
    check('Pesan validasi fakultas tampil', emptyCourse.text.includes('Fakultas harus'));

    // Buat mata kuliah uji.
    const courseCode = `SMK-${STAMP}`;
    const coursePayload = {
      _token: adminToken,
      faculty: 'Fakultas Uji Otomatis',
      major: `Prodi Uji ${STAMP}`,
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
      fileUrl: '',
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
  let academic = { faculties: [] };

  try {
    academic = JSON.parse(academicMatch?.[1] ?? '{"faculties":[]}');
  } catch {
    academic = { faculties: [] };
  }

  const faculty = academic.faculties[0];

  if (!faculty || !faculty.majors?.length) {
    check('Data akademik tersedia untuk tes identitas', false, 'tidak ada fakultas/prodi pada database');
  } else {
    const identity = await request(student, '/api/identity', {
      method: 'POST',
      headers: { 'x-csrf-token': studentToken },
      json: { name: `Smoke ${STAMP}`, faculty: faculty.name, major: faculty.majors[0], semester: 3 },
    });
    check('Buat identitas mahasiswa berhasil', identity.status === 200, `status ${identity.status} ${identity.text.slice(0, 120)}`);

    try {
      testUserId = JSON.parse(identity.text)?.user?.id ?? null;
    } catch {
      testUserId = null;
    }

    const menu = await request(student, '/menu');
    check('Menu mahasiswa 200 setelah identitas', menu.status === 200, `status ${menu.status}`);

    const academicApi = await request(student, '/api/academic');
    check('API akademik 200 untuk pengguna', academicApi.status === 200, `status ${academicApi.status}`);

    // ---------- Otorisasi ruang & tawaran ----------
    const room = await one('SELECT id FROM study_rooms ORDER BY id ASC LIMIT 1');

    if (room) {
      const roomState = await request(student, `/api/rooms/${room.id}`);
      check('Ruang milik orang lain tidak dapat dibaca', roomState.status === 403, `status ${roomState.status}`);

      const roomMessage = await request(student, `/api/rooms/${room.id}/messages`, {
        method: 'POST',
        headers: { 'x-csrf-token': studentToken },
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
        headers: { 'x-csrf-token': studentToken },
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
          headers: { 'x-csrf-token': studentToken },
        });
        check('Kuis tidak bisa diselesaikan sebelum semua soal dijawab', earlyFinish.status === 400, `status ${earlyFinish.status}`);

        let answered = 0;

        for (let index = 0; index < quiz.total; index += 1) {
          const answer = await request(student, `/api/quiz/${quiz.sessionId}/answer`, {
            method: 'POST',
            headers: { 'x-csrf-token': studentToken },
            json: { index, choice: 'A' },
          });

          if (answer.status === 200) {
            answered += 1;
          }
        }

        check('Semua soal dapat dijawab', answered === quiz.total, `${answered}/${quiz.total}`);

        const finish = await request(student, `/api/quiz/${quiz.sessionId}/finish`, {
          method: 'POST',
          headers: { 'x-csrf-token': studentToken },
        });
        check('Selesaikan kuis berhasil', finish.status === 200, `status ${finish.status} ${finish.text.slice(0, 120)}`);

        const result = await request(student, `/quiz/result/${quiz.sessionId}`);
        check('Halaman hasil kuis 200', result.status === 200, `status ${result.status}`);
      }
    }
  }

  // ---------- Bersihkan data uji ----------
if (testUserId) {
  await execute('DELETE FROM quiz_sessions WHERE user_id = ?', [testUserId]).catch(() => {});
  await execute('DELETE FROM users WHERE id = ?', [testUserId]).catch(() => {});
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