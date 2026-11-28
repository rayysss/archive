import { Router } from 'express';
import * as pages from '../controllers/pages.js';
import { requirePageUser } from '../middlewares/context.js';
import { createRateLimiter, verifyCsrfPage } from '../middlewares/auth.js';
import { wrap } from '../utils/handler.js';

const router = Router();

const forgotLimiter = createRateLimiter({
  scope: 'token-forgot',
  windowMs: 15 * 60_000,
  max: 5,
  key: (req) => `ip:${req.ip}`,
});

const resetLimiter = createRateLimiter({
  scope: 'token-reset',
  windowMs: 15 * 60_000,
  max: 10,
  key: (req) => `ip:${req.ip}`,
});

router.get('/', wrap(pages.welcomePage));
router.get('/register', wrap(pages.registerPage));
router.get('/forgot-token', wrap(pages.forgotTokenPage));
router.post('/forgot-token', forgotLimiter, verifyCsrfPage, wrap(pages.forgotTokenSubmit));
router.get('/reset-token', wrap(pages.resetTokenPage));
router.post('/reset-token', resetLimiter, verifyCsrfPage, wrap(pages.resetTokenSubmit));
router.get('/menu', requirePageUser, wrap(pages.menuPage));
router.get('/materials', requirePageUser, wrap(pages.materialsPage));
router.get('/materials/:id', requirePageUser, wrap(pages.materialPage));
router.get('/quiz/setup', requirePageUser, wrap(pages.quizSetupPage));
router.get('/quiz/session/:id', requirePageUser, wrap(pages.quizSessionPage));
router.get('/quiz/result/:id', requirePageUser, wrap(pages.quizResultPage));
router.get('/partner', requirePageUser, wrap(pages.partnerPage));
router.get('/room/:id', requirePageUser, wrap(pages.roomPage));
router.get('/sessions', requirePageUser, wrap(pages.sessionsPage));

export default router;