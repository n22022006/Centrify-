import { Router } from 'express';
import { verifyCertificate } from '../controllers/verifyController.js';
import { verifyRateLimiter } from '../middleware/rateLimit.js';

const router = Router();

// Public verification route protected by 20 req/min/IP rate limiter
router.get('/:code', verifyRateLimiter, verifyCertificate);

export default router;
