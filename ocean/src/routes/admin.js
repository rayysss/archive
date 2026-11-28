import { Router } from 'express';
import * as admin from '../controllers/admin.js';
import { createRateLimiter, requireAdminPage, verifyCsrfPage } from '../middlewares/auth.js';
import { uploadPdf } from '../middlewares/uploadPdf.js';
import { wrap } from '../utils/handler.js';

const router = Router();

const loginLimiter = createRateLimiter({
  scope: 'admin-login',
  windowMs: 10 * 60_000,
  max: 12,
  // Login admin dibatasi per IP, bukan per pengguna, agar identitas
  // mahasiswa baru tidak bisa dipakai untuk mengakali batas percobaan.
  key: (req) => `ip:${req.ip}`,
});

// Publik: halaman login.
router.get('/login', wrap(admin.adminLoginPage));
router.post('/login', loginLimiter, verifyCsrfPage, wrap(admin.adminLogin));

// Semua route di bawah ini wajib sesi admin aktif.
router.use(requireAdminPage);

router.post('/logout', verifyCsrfPage, wrap(admin.adminLogout));

router.get('/', wrap(admin.adminDashboard));

router.get('/materials', wrap(admin.adminMaterialsPage));
router.get('/materials/new', wrap(admin.adminMaterialCreatePage));
router.post('/materials', uploadPdf, verifyCsrfPage, wrap(admin.adminCreateMaterial));
router.get('/materials/:id/edit', wrap(admin.adminMaterialEditPage));
router.post('/materials/:id', uploadPdf, verifyCsrfPage, wrap(admin.adminUpdateMaterial));
router.post('/materials/:id/delete', verifyCsrfPage, wrap(admin.adminDeleteMaterial));

router.get('/courses', wrap(admin.adminCoursesPage));
router.get('/courses/new', wrap(admin.adminCourseCreatePage));
router.post('/courses', verifyCsrfPage, wrap(admin.adminCreateCourse));
router.get('/courses/:id/edit', wrap(admin.adminCourseEditPage));
router.post('/courses/:id', verifyCsrfPage, wrap(admin.adminUpdateCourse));
router.post('/courses/:id/delete', verifyCsrfPage, wrap(admin.adminDeleteCourse));

export default router;