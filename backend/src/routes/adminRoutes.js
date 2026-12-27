import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  getAdminStats,
  listGenerals,
  createGeneral,
  toggleGeneralStatus,
  resetGeneralPassword,
  listAllCertificates,
  deleteCertificate,
  listAuditLogs,
} from '../controllers/adminController.js';

const router = Router();

router.use(authenticate, requireRole('admin'));

router.get('/stats', getAdminStats);
router.get('/generals', listGenerals);
router.post('/generals', createGeneral);
router.patch('/generals/:id/status', toggleGeneralStatus);
router.post('/generals/:id/reset-password', resetGeneralPassword);
router.get('/certificates', listAllCertificates);
router.delete('/certificates/:id', deleteCertificate);
router.get('/audit-logs', listAuditLogs);

export default router;
