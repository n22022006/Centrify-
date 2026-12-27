import { Router } from 'express';
import multer from 'multer';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  getAiStatus,
  generateCertificate,
  cleanupCsv,
} from '../controllers/aiController.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 }, // 3 MB max raw messy file
});

router.use(authenticate, requireRole('general', 'admin'));

router.get('/status', getAiStatus);
router.post('/generate-certificate', generateCertificate);
router.post('/cleanup-csv', upload.single('file'), cleanupCsv);

export default router;
