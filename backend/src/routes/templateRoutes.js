import { Router } from 'express';
import multer from 'multer';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  analyzeTemplate,
  reanalyzeTemplate,
  saveTemplate,
  listTemplates,
  updateTemplate,
  deleteTemplate,
  downloadSampleStampedPdf,
} from '../controllers/templateController.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max template file
  fileFilter: (_req, file, cb) => {
    const allowedMimes = ['image/png', 'image/jpeg', 'image/jpg', 'application/pdf'];
    const lower = String(file.originalname || '').toLowerCase();
    const allowedExt = lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.pdf');
    if (allowedMimes.includes(String(file.mimetype || '').toLowerCase()) || allowedExt) {
      cb(null, true);
    } else {
      cb(new Error('Only PNG, JPG, and PDF certificate templates are supported.'));
    }
  },
});

router.use(authenticate, requireRole('general', 'admin'));

router.get('/', listTemplates);
router.post('/analyze', upload.single('file'), analyzeTemplate);
router.post('/reanalyze', reanalyzeTemplate);
router.post('/', saveTemplate);
router.patch('/:id', updateTemplate);
router.delete('/:id', deleteTemplate);
router.get('/:id/sample-pdf', downloadSampleStampedPdf);

export default router;
