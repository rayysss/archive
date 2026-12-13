import { Router } from 'express';
import * as pages from '../controllers/pages.js';
import { requirePageUser } from '../middlewares/context.js';
import { wrap } from '../utils/handler.js';

const router = Router();

router.get('/', wrap(pages.welcomePage));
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
