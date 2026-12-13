import { Router } from 'express';
import {
  guestHandler,
  presenceHandler,
  logoutHandler,
  academicOptionsHandler,
  materialsSearchHandler,
  generateQuizHandler,
  answerQuizHandler,
  finishQuizHandler,
  matchSearchHandler,
  matchJoinHandler,
  matchMoreHandler,
  matchAcceptHandler,
  matchOffersHandler,
  roomMessagesHandler,
  roomStateHandler,
  roomEndHandler,
} from '../controllers/api.js';
import { requireApiUser, verifyCsrf } from '../middlewares/context.js';
import { createRateLimiter } from '../middlewares/auth.js';
import { wrap } from '../utils/handler.js';

const router = Router();

const guestLimiter = createRateLimiter({ scope: 'guest-session', windowMs: 10 * 60_000, max: 20 });

router.post('/guest', guestLimiter, verifyCsrf, wrap(guestHandler));
router.post('/logout', verifyCsrf, wrap(logoutHandler));
router.post('/presence', requireApiUser, verifyCsrf, wrap(presenceHandler));
router.get('/academic', requireApiUser, wrap(academicOptionsHandler));
router.get('/materials', requireApiUser, wrap(materialsSearchHandler));

router.post('/quiz/generate', requireApiUser, verifyCsrf, wrap(generateQuizHandler));
router.post('/quiz/:id/answer', requireApiUser, verifyCsrf, wrap(answerQuizHandler));
router.post('/quiz/:id/finish', requireApiUser, verifyCsrf, wrap(finishQuizHandler));

router.post('/match/search', requireApiUser, verifyCsrf, wrap(matchSearchHandler));
router.post('/match/join', requireApiUser, verifyCsrf, wrap(matchJoinHandler));
router.get('/match/:id/offers', requireApiUser, wrap(matchOffersHandler));
router.post('/match/:id/more', requireApiUser, verifyCsrf, wrap(matchMoreHandler));
router.post('/match/offer/:id/accept', requireApiUser, verifyCsrf, wrap(matchAcceptHandler));

router.get('/rooms/:id', requireApiUser, wrap(roomStateHandler));
router.post('/rooms/:id/messages', requireApiUser, verifyCsrf, wrap(roomMessagesHandler));
router.post('/rooms/:id/end', requireApiUser, verifyCsrf, wrap(roomEndHandler));

export default router;
