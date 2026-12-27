import { supabaseAdmin, requireSupabase } from '../config/supabase.js';
import { normalizeCode, isValidCodeFormat } from '../services/codeGen.js';

/**
 * GET /api/verify/:code
 * High-speed public verification endpoint using the B-Tree index on verification_code.
 * Rate-limited to 20 requests/min/IP.
 */
export async function verifyCertificate(req, res) {
  const started = performance.now();
  const normalized = normalizeCode(req.params.code);

  if (!normalized || !isValidCodeFormat(normalized)) {
    const elapsedMs = Math.round((performance.now() - started) * 10) / 10;
    res.set('X-Response-Time-Ms', String(elapsedMs));
    return res.status(404).json({
      status: 'INVALID',
      verification_code: normalized || String(req.params.code || ''),
      message: 'Unrecognized verification code format. Genuine codes are 6 characters (e.g. X8K9M2) or legacy CENT-YYYY-XXXXXX without 0, O, 1, I, or L.',
      response_time_ms: elapsedMs,
    });
  }

  if (!requireSupabase(res)) return;

  try {
    const { data, error } = await supabaseAdmin
      .from('certificates')
      .select(`
        verification_code,
        student_name,
        roll_no,
        course_or_event,
        achievement,
        issue_date,
        status,
        revoke_reason,
        revoked_at,
        citation,
        template_preset,
        created_at,
        issuer:profiles!issued_by (
          full_name,
          department
        )
      `)
      .eq('verification_code', normalized)
      .maybeSingle();

    const elapsedMs = Math.round((performance.now() - started) * 10) / 10;
    res.set('X-Response-Time-Ms', String(elapsedMs));

    if (error) {
      console.error('[verifyCertificate] DB error:', error.message);
      return res.status(500).json({ error: 'Verification lookup failed. Please retry.' });
    }

    if (!data) {
      return res.status(404).json({
        status: 'INVALID',
        verification_code: normalized,
        message: 'No matching credential was found in the official DEI Centrify registry.',
        response_time_ms: elapsedMs,
      });
    }

    return res.json({
      status: data.status, // 'ACTIVE' or 'REVOKED'
      certificate: {
        verification_code: data.verification_code,
        student_name: data.student_name,
        roll_no: data.roll_no,
        course_or_event: data.course_or_event,
        achievement: data.achievement,
        issue_date: data.issue_date,
        status: data.status,
        revoke_reason: data.revoke_reason,
        revoked_at: data.revoked_at,
        citation: data.citation,
        template_preset: data.template_preset,
        department: data.issuer?.department || 'Dayalbagh Educational Institute',
        issued_by_name: data.issuer?.full_name || 'Authorized Issuing Officer',
        created_at: data.created_at,
      },
      response_time_ms: elapsedMs,
    });
  } catch (err) {
    console.error('[verifyCertificate] Unexpected error:', err.message);
    return res.status(500).json({ error: 'Verification service error.' });
  }
}
