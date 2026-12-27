import { Router } from 'express';
import multer from 'multer';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  getGeneralStats,
  issueSingleCertificate,
  bulkUploadCsv,
  bulkIssueJson,
  getMyCertificates,
  revokeCertificate,
} from '../controllers/generalController.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max CSV
  fileFilter: (_req, file, cb) => {
    const allowed = ['text/csv', 'application/vnd.ms-excel', 'text/plain'];
    const isCsvExt = file.originalname.toLowerCase().endsWith('.csv');
    if (allowed.includes(file.mimetype) || isCsvExt) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files (.csv) are accepted for bulk upload.'));
    }
  },
});

router.use(authenticate, requireRole('general', 'admin'));

router.get('/stats', getGeneralStats);
router.get('/certificates', getMyCertificates);
router.post('/certificates', issueSingleCertificate);
router.post('/certificates/bulk', upload.single('file'), bulkUploadCsv);
router.post('/certificates/bulk-json', bulkIssueJson);
router.post('/certificates/:id/revoke', revokeCertificate);

export default router;
