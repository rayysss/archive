import { Router } from 'express';
import {
  registerHandler,
  loginHandler,
  identitySuggestHandler,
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

// Pencarian nama bersifat publik, jadi dibatasi agar tidak dipakai
// untuk menebak-nebak data mahasiswa.
const suggestLimiter = createRateLimiter({ scope: 'identity-suggest', windowMs: 60_000, max: 60 });

const registerLimiter = createRateLimiter({
  scope: 'student-register',
  windowMs: 10 * 60_000,
  max: 20,
  key: (req) => `ip:${req.ip}`,
});

// Login memakai kombinasi identitas dan IP agar satu akun tidak bisa
// ditebak tokennya tanpa batas dari banyak koneksi sekaligus.
const loginLimiter = createRateLimiter({
  scope: 'student-login',
  windowMs: 10 * 60_000,
  max: 8,
  key: (req) => [
    `ip:${req.ip}`,
    `name:${String(req.body?.name ?? '').trim().toLowerCase()}`,
    `major:${String(req.body?.major ?? '')}`,
    `semester:${String(req.body?.semester ?? '')}`,
  ].join('|'),
});

router.get('/identity/suggest', suggestLimiter, wrap(identitySuggestHandler));
router.post('/register', registerLimiter, verifyCsrf, wrap(registerHandler));
router.post('/login', loginLimiter, verifyCsrf, wrap(loginHandler));
router.post('/logout', verifyCsrf, wrap(logoutHandler));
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