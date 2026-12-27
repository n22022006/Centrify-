import 'dotenv/config';
import path from 'path';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { isSupabaseConfigured } from './config/supabase.js';
import { isGeminiConfigured, getGeminiModelChain } from './services/ai.js';
import { bootstrapAdminFromEnv } from './services/bootstrapAdmin.js';
import { authenticate, requireRole } from './middleware/auth.js';
import { downloadCertificatePdf, getCertificateQr } from './controllers/generalController.js';

import authRoutes from './routes/authRoutes.js';
import verifyRoutes from './routes/verifyRoutes.js';
import generalRoutes from './routes/generalRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import templateRoutes from './routes/templateRoutes.js';

const app = express();
const PORT = Number(process.env.PORT) || 5000;

// Respect reverse proxies (needed for accurate IP rate limiting in production)
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser tools (curl, server-to-server) and configured origins
      if (!origin || allowedOrigins.includes(origin) || origin.startsWith('http://localhost:')) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not permitted by CORS.`));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true, limit: '4mb' }));

// Health check & integration readiness indicator
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Centrify Credential Verification API',
    institution: 'Dayalbagh Educational Institute (DEI)',
    integrations: {
      supabase: isSupabaseConfigured(),
      gemini: isGeminiConfigured(),
    },
    timestamp: new Date().toISOString(),
  });
});

// Serve uploaded certificate template files (PNG/JPG/PDF) for preview editor
const uploadsDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(path.join(uploadsDir, 'templates'), { recursive: true });
app.use('/uploads', express.static(uploadsDir));

// Core REST API Routes
app.use('/api/auth', authRoutes);
app.use('/api/verify', verifyRoutes);
app.use('/api/general', generalRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/templates', templateRoutes);

// Shared certificate artifact endpoints (owner General OR any Admin)
app.get('/api/certificates/:id/pdf', authenticate, requireRole('general', 'admin'), downloadCertificatePdf);
app.get('/api/certificates/:id/qr', authenticate, requireRole('general', 'admin'), getCertificateQr);

// 404 handler for unknown API routes
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Central error handler (including multer upload errors & CORS errors)
app.use((err, _req, res, _next) => {
  console.error('[server error]', err.message);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'Uploaded file is too large (maximum 5 MB).' });
  }
  const status = err.statusCode || 400;
  return res.status(status).json({ error: err.message || 'Internal server error.' });
});

app.listen(PORT, async () => {
  console.log(`\n  Centrify API running on http://localhost:${PORT}`);
  console.log(`  Supabase configured: ${isSupabaseConfigured() ? 'YES' : 'NO (set env vars in backend/.env)'}`);
  console.log(`  Gemini AI configured: ${isGeminiConfigured() ? `YES (chain: ${getGeminiModelChain().join(' -> ')})` : 'NO (set GEMINI_API_KEY in backend/.env)'}`);
  console.log(`  Allowed frontend origins: ${allowedOrigins.join(', ')}`);
  await bootstrapAdminFromEnv();
  console.log('');
});
