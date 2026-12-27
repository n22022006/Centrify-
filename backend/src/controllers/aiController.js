import { supabaseAdmin } from '../config/supabase.js';
import {
  getGeminiHealthSnapshot,
  generateCertificateDraft,
  cleanupStudentListWithAI,
} from '../services/ai.js';

/**
 * GET /api/ai/status
 * Reports whether Gemini AI Studio is configured along with the active fallback chain.
 */
export function getAiStatus(_req, res) {
  return res.json(getGeminiHealthSnapshot());
}

/**
 * POST /api/ai/generate-certificate
 * Uses Gemini API to generate formal certificate title, achievement, citation, and style preset.
 */
export async function generateCertificate(req, res) {
  const prompt = String(req.body.prompt || '').trim();
  if (!prompt || prompt.length < 5) {
    return res.status(400).json({
      error: 'Please enter a brief description of the course, workshop, or achievement (at least 5 characters).',
    });
  }

  try {
    const draft = await generateCertificateDraft({
      prompt,
      department: req.profile.department,
    });
    return res.json({ draft });
  } catch (err) {
    console.error('[generateCertificate]', err.message);
    const status = err.statusCode || 500;
    return res.status(status).json({
      error: err.message || 'AI generation failed. Please try again.',
      code: err.code || 'AI_ERROR',
    });
  }
}

/**
 * POST /api/ai/cleanup-csv
 * Parses messy CSV file upload or pasted raw text using Gemini AI, normalizes
 * names/dates, maps columns, and flags duplicates both in-batch and against DB.
 */
export async function cleanupCsv(req, res) {
  let rawInput = '';

  if (req.file && req.file.buffer) {
    rawInput = req.file.buffer.toString('utf8');
  } else if (req.body.raw_text) {
    rawInput = String(req.body.raw_text);
  }

  if (!rawInput.trim()) {
    return res.status(400).json({
      error: 'Please paste a messy student list or upload a CSV/text file to clean.',
    });
  }

  try {
    const cleaned = await cleanupStudentListWithAI({
      rawInput,
      defaultCourse: String(req.body.default_course || '').trim(),
      defaultAchievement: String(req.body.default_achievement || '').trim(),
      defaultIssueDate: String(req.body.default_issue_date || '').trim(),
    });

    // Cross-check against existing certificates in Supabase to warn about already-issued duplicates
    if (supabaseAdmin && cleaned.cleaned_rows.length > 0) {
      const rollNos = [...new Set(cleaned.cleaned_rows.map((r) => r.roll_no).filter(Boolean))];
      if (rollNos.length > 0) {
        const { data: existing } = await supabaseAdmin
          .from('certificates')
          .select('roll_no, course_or_event, verification_code, status')
          .in('roll_no', rollNos.slice(0, 500));

        const existingMap = new Map();
        for (const item of existing || []) {
          const key = `${item.roll_no.toLowerCase()}::${item.course_or_event.toLowerCase()}`;
          existingMap.set(key, item);
        }

        cleaned.cleaned_rows = cleaned.cleaned_rows.map((row) => {
          const key = `${row.roll_no.toLowerCase()}::${row.course_or_event.toLowerCase()}`;
          const match = existingMap.get(key);
          if (match) {
            return {
              ...row,
              is_duplicate: true,
              existing_code: match.verification_code,
              issues: [
                ...row.issues,
                `Already issued in DB (${match.verification_code} · ${match.status})`,
              ],
            };
          }
          return row;
        });

        cleaned.duplicate_count = cleaned.cleaned_rows.filter((r) => r.is_duplicate).length;
      }
    }

    return res.json(cleaned);
  } catch (err) {
    console.error('[cleanupCsv]', err.message);
    const status = err.statusCode || 500;
    return res.status(status).json({
      error: err.message || 'AI CSV cleanup failed. Please try again.',
      code: err.code || 'AI_ERROR',
    });
  }
}
