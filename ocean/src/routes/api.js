import { Router } from 'express';
import {
  createIdentity,
  logout,
  academicOptions,
  materialsSearch,
  generateQuizHandler,
  answerQuizHandler,
  finishQuizHandler,
  matchSearchHandler,
  matchMoreHandler,
  matchAcceptHandler,
  matchOffersHandler,
  roomMessagesHandler,
  roomStateHandler,
  roomEndHandler,
} from '../controllers/api.js';
import { requireApiUser, verifyCsrf } from '../middleware/context.js';
import { wrap } from '../lib/handler.js';

const router = Router();

router.post('/identity', verifyCsrf, wrap(createIdentity));
router.post('/logout', verifyCsrf, wrap(logout));
router.get('/academic', requireApiUser, wrap(academicOptions));
router.get('/materials', requireApiUser, wrap(materialsSearch));

router.post('/quiz/generate', requireApiUser, verifyCsrf, wrap(generateQuizHandler));
router.post('/quiz/:id/answer', requireApiUser, verifyCsrf, wrap(answerQuizHandler));
router.post('/quiz/:id/finish', requireApiUser, verifyCsrf, wrap(finishQuizHandler));

router.post('/match/search', requireApiUser, verifyCsrf, wrap(matchSearchHandler));
router.get('/match/:id/offers', requireApiUser, wrap(matchOffersHandler));
router.post('/match/:id/more', requireApiUser, verifyCsrf, wrap(matchMoreHandler));
router.post('/match/offer/:id/accept', requireApiUser, verifyCsrf, wrap(matchAcceptHandler));

router.get('/rooms/:id', requireApiUser, wrap(roomStateHandler));
router.post('/rooms/:id/messages', requireApiUser, verifyCsrf, wrap(roomMessagesHandler));
router.post('/rooms/:id/end', requireApiUser, verifyCsrf, wrap(roomEndHandler));

export default router;