import { Router } from 'express';
import * as admin from '../controllers/admin.js';
import { createRateLimiter, requireAdminPage, verifyCsrfPage } from '../middleware/auth.js';
import { wrap } from '../lib/handler.js';

const router = Router();

const loginLimiter = createRateLimiter({ windowMs: 10 * 60_000, max: 12 });

// Publik: halaman login.
router.get('/login', wrap(admin.adminLoginPage));
router.post('/login', loginLimiter, verifyCsrfPage, wrap(admin.adminLogin));

// Semua route di bawah ini wajib sesi admin aktif.
router.use(requireAdminPage);

router.post('/logout', verifyCsrfPage, wrap(admin.adminLogout));

router.get('/', wrap(admin.adminDashboard));

router.get('/materials', wrap(admin.adminMaterialsPage));
router.get('/materials/new', wrap(admin.adminMaterialCreatePage));
router.post('/materials', verifyCsrfPage, wrap(admin.adminCreateMaterial));
router.get('/materials/:id/edit', wrap(admin.adminMaterialEditPage));
router.post('/materials/:id', verifyCsrfPage, wrap(admin.adminUpdateMaterial));
router.post('/materials/:id/delete', verifyCsrfPage, wrap(admin.adminDeleteMaterial));

router.get('/courses', wrap(admin.adminCoursesPage));
router.get('/courses/new', wrap(admin.adminCourseCreatePage));
router.post('/courses', verifyCsrfPage, wrap(admin.adminCreateCourse));
router.get('/courses/:id/edit', wrap(admin.adminCourseEditPage));
router.post('/courses/:id', verifyCsrfPage, wrap(admin.adminUpdateCourse));
router.post('/courses/:id/delete', verifyCsrfPage, wrap(admin.adminDeleteCourse));

export default router;