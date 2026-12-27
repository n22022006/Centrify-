import { Router } from 'express';
import { login, getMe } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimit.js';

const router = Router();

// Closed auth — NO public sign-up route exists.
router.post('/login', authRateLimiter, login);
router.get('/me', authenticate, getMe);

export default router;
