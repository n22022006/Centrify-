import { Readable } from 'stream';
import csvParser from 'csv-parser';
import { supabaseAdmin, requireSupabase } from '../config/supabase.js';
import {
  generateVerificationCode,
  generateUniqueCodes,
  buildVerifyUrl,
} from '../services/codeGen.js';
import {
  generateCertificatePdf,
  generateTemplateStampedPdf,
  generateQRCodeDataUrl,
} from '../services/pdf.js';
import { logAudit } from '../services/audit.js';

const VALID_PRESETS = new Set(['classic', 'modern', 'heritage', 'honors']);

function normalizeDate(value) {
  if (!value) return null;
  const raw = String(value).trim();
  if (!raw) return null;

  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const d = new Date(`${raw}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : raw;
  }

  // DD/MM/YYYY or DD-MM-YYYY (or 2-digit year DD/MM/YY) common in India
  const dmy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2}|\d{4})$/);
  if (dmy) {
    const [, dd, mm, rawYear] = dmy;
    const yyyy = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    const candidate = `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
    const d = new Date(`${candidate}T00:00:00Z`);
    if (!Number.isNaN(d.getTime()) && d.getUTCMonth() + 1 === Number(mm)) {
      return candidate;
    }
    return null;
  }

  // Fallback JS date parsing (e.g., "March 15, 2026")
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

function getField(row, candidates) {
  const keys = Object.keys(row);
  for (const candidate of candidates) {
    const match = keys.find(
      (k) => k.trim().toLowerCase().replace(/[\s_-]+/g, '') === candidate
    );
    if (match && row[match] !== undefined && row[match] !== null) {
      const val = String(row[match]).trim();
      if (val) return val;
    }
  }
  return '';
}

function parseCsvBuffer(buffer) {
  return new Promise((resolve, reject) => {
    const rows = [];
    Readable.from(buffer)
      .pipe(csvParser({ mapHeaders: ({ header }) => String(header || '').replace(/^\uFEFF/, '').trim() }))
      .on('data', (row) => rows.push(row))
      .on('end', () => resolve(rows))
      .on('error', reject);
  });
}

function sanitizePreset(preset) {
  const p = String(preset || 'classic').trim().toLowerCase();
  return VALID_PRESETS.has(p) ? p : 'classic';
}

/**
 * GET /api/general/stats
 * Dashboard summary for the signed-in General account.
 */
export async function getGeneralStats(req, res) {
  if (!requireSupabase(res)) return;

  try {
    const [totalRes, activeRes, revokedRes, recentRes] = await Promise.all([
      supabaseAdmin
        .from('certificates')
        .select('id', { count: 'exact', head: true })
        .eq('issued_by', req.profile.id),
      supabaseAdmin
        .from('certificates')
        .select('id', { count: 'exact', head: true })
        .eq('issued_by', req.profile.id)
        .eq('status', 'ACTIVE'),
      supabaseAdmin
        .from('certificates')
        .select('id', { count: 'exact', head: true })
        .eq('issued_by', req.profile.id)
        .eq('status', 'REVOKED'),
      supabaseAdmin
        .from('certificates')
        .select('id, verification_code, student_name, roll_no, course_or_event, achievement, issue_date, status, created_at')
        .eq('issued_by', req.profile.id)
        .order('created_at', { ascending: false })
        .limit(5),
    ]);

    return res.json({
      stats: {
        total_issued: totalRes.count || 0,
        active_count: activeRes.count || 0,
        revoked_count: revokedRes.count || 0,
      },
      recent_certificates: recentRes.data || [],
    });
  } catch (err) {
    console.error('[getGeneralStats]', err.message);
    return res.status(500).json({ error: 'Failed to load dashboard statistics.' });
  }
}

/**
 * POST /api/general/certificates
 * Issue a single certificate with a unique CENT-YYYY-XXXXXX verification code.
 */
export async function issueSingleCertificate(req, res) {
  if (!requireSupabase(res)) return;

  const student_name = String(req.body.student_name || '').trim();
  const roll_no = String(req.body.roll_no || '').trim().toUpperCase();
  let citation = req.body.citation ? String(req.body.citation).trim().slice(0, 500) : null;
  const template_preset = sanitizePreset(req.body.template_preset);
  const template_id = req.body.template_id ? String(req.body.template_id).trim() : null;

  let course_or_event = String(req.body.course_or_event || '').trim();
  let achievement = String(req.body.achievement || '').trim();
  let issue_date = normalizeDate(req.body.issue_date);

  // When issuing with a custom template, lock & fetch details directly from the saved template
  if (template_id && supabaseAdmin) {
    try {
      const { data: tpl } = await supabaseAdmin
        .from('templates')
        .select('name, text_boxes')
        .eq('id', template_id)
        .maybeSingle();
      const extracted = tpl?.text_boxes?.extracted_details || {};
      course_or_event = String(extracted.course_or_event || tpl?.name || course_or_event).trim();
      achievement = String(extracted.achievement || achievement || 'Certificate of Participation').trim();
      citation = String(extracted.citation || extracted.achievement || citation || '').trim().slice(0, 500) || null;
      issue_date = normalizeDate(extracted.issue_date) || issue_date || new Date().toISOString().slice(0, 10);
    } catch {
      // proceed with submitted fields
    }
  }

  const missing = [];
  if (!student_name) missing.push('student_name');
  if (!roll_no) missing.push('roll_no');
  if (!course_or_event) missing.push('course_or_event');
  if (!achievement) missing.push('achievement');
  if (!issue_date) missing.push('issue_date (valid YYYY-MM-DD)');

  if (missing.length > 0) {
    return res.status(400).json({
      error: `Missing or invalid required fields: ${missing.join(', ')}`,
    });
  }

  const issueYear = Number(issue_date.slice(0, 4)) || new Date().getFullYear();

  try {
    let inserted = null;
    let lastError = null;

    // Retry cleanly if an extraordinarily rare code collision occurs
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateVerificationCode(issueYear);
      const { data, error } = await supabaseAdmin
        .from('certificates')
        .insert({
          verification_code: code,
          student_name,
          roll_no,
          course_or_event,
          achievement,
          issue_date,
          citation,
          template_preset,
          ...(template_id ? { template_id } : {}),
          status: 'ACTIVE',
          issued_by: req.profile.id,
        })
        .select('*')
        .single();

      if (!error) {
        inserted = data;
        break;
      }

      if (error.code === '23505') {
        lastError = error;
        continue;
      }

      throw error;
    }

    if (!inserted) {
      throw lastError || new Error('Could not generate a unique verification code.');
    }

    await logAudit({
      actorId: req.profile.id,
      action: 'ISSUE_CERT',
      targetRef: inserted.verification_code,
      details: {
        student_name,
        roll_no,
        course_or_event,
        department: req.profile.department,
        template_preset,
      },
    });

    const qrDataUrl = await generateQRCodeDataUrl(inserted.verification_code);

    return res.status(201).json({
      certificate: {
        ...inserted,
        department: req.profile.department,
        issued_by_name: req.profile.full_name,
      },
      verify_url: buildVerifyUrl(inserted.verification_code),
      qr_data_url: qrDataUrl,
    });
  } catch (err) {
    console.error('[issueSingleCertificate]', err.message);
    return res.status(500).json({ error: 'Failed to issue certificate.' });
  }
}

/**
 * Helper to validate, deduplicate, and bulk insert certificate rows.
 */
async function performBulkInsert({
  rows,
  actorProfile,
  templatePreset = 'classic',
  templateId = null,
  citation = null,
  source = 'csv_upload',
  skipDuplicates = false,
}) {
  const validRecords = [];
  const rowErrors = [];
  const seenInBatch = new Set();

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowNumber = r.row_number || i + 1;
    const student_name = String(r.student_name || '').trim();
    const roll_no = String(r.roll_no || '').trim().toUpperCase();
    const course_or_event = String(r.course_or_event || '').trim();
    const achievement = String(r.achievement || '').trim();
    const issue_date = normalizeDate(r.issue_date);

    const issues = [];
    if (!student_name) issues.push('Missing student_name');
    if (!roll_no) issues.push('Missing roll_no');
    if (!course_or_event) issues.push('Missing course_or_event');
    if (!achievement) issues.push('Missing achievement');
    if (!issue_date) issues.push(`Invalid or missing issue_date ("${r.issue_date || ''}")`);

    if (issues.length > 0) {
      rowErrors.push({ row: rowNumber, data: r, reason: issues.join('; ') });
      continue;
    }

    const dedupeKey = `${roll_no.toLowerCase()}::${course_or_event.toLowerCase()}`;
    if (seenInBatch.has(dedupeKey)) {
      if (skipDuplicates) {
        rowErrors.push({
          row: rowNumber,
          data: r,
          reason: `Skipped duplicate within batch (${roll_no} - ${course_or_event})`,
        });
        continue;
      }
    } else {
      seenInBatch.add(dedupeKey);
    }

    const year = Number(issue_date.slice(0, 4)) || new Date().getFullYear();
    validRecords.push({
      rowNumber,
      student_name,
      roll_no,
      course_or_event,
      achievement,
      issue_date,
      year,
      citation: r.citation ? String(r.citation).trim().slice(0, 500) : citation,
      template_preset: sanitizePreset(r.template_preset || templatePreset),
      ...(templateId ? { template_id: templateId } : {}),
      status: 'ACTIVE',
      issued_by: actorProfile.id,
    });
  }

  if (validRecords.length === 0) {
    return {
      total_rows: rows.length,
      inserted_count: 0,
      error_count: rowErrors.length,
      errors: rowErrors,
      inserted: [],
    };
  }

  // Generate globally unique codes in bulk
  const codeSet = new Set();
  const payload = validRecords.map((rec) => {
    const [code] = generateUniqueCodes(1, codeSet, rec.year);
    codeSet.add(code);
    const { rowNumber: _rn, year: _y, ...dbRow } = rec;
    return {
      ...dbRow,
      verification_code: code,
    };
  });

  // Insert in chunks of 100 for reliable large CSV ingestion (>100 rows)
  const CHUNK_SIZE = 100;
  const inserted = [];
  for (let start = 0; start < payload.length; start += CHUNK_SIZE) {
    const chunk = payload.slice(start, start + CHUNK_SIZE);
    const { data, error } = await supabaseAdmin
      .from('certificates')
      .insert(chunk)
      .select('id, verification_code, student_name, roll_no, course_or_event, achievement, issue_date, status, template_preset');

    if (error) {
      throw error;
    }
    if (data) inserted.push(...data);
  }

  await logAudit({
    actorId: actorProfile.id,
    action: 'BULK_UPLOAD',
    targetRef: `${inserted.length} certificates`,
    details: {
      source,
      total_rows: rows.length,
      inserted_count: inserted.length,
      error_count: rowErrors.length,
      department: actorProfile.department,
      sample_codes: inserted.slice(0, 5).map((c) => c.verification_code),
    },
  });

  return {
    total_rows: rows.length,
    inserted_count: inserted.length,
    error_count: rowErrors.length,
    errors: rowErrors,
    inserted,
  };
}

/**
 * POST /api/general/certificates/bulk
 * Handles multipart CSV upload (>100 rows) with instant row-level error reporting.
 */
export async function bulkUploadCsv(req, res) {
  if (!requireSupabase(res)) return;

  if (!req.file || !req.file.buffer) {
    return res.status(400).json({ error: 'Please upload a valid CSV file.' });
  }

  try {
    const rawRows = await parseCsvBuffer(req.file.buffer);
    if (rawRows.length === 0) {
      return res.status(400).json({ error: 'The uploaded CSV file is empty.' });
    }

    const templateId = req.body.template_id || null;
    let templateDefaults = {};
    if (templateId && supabaseAdmin) {
      const { data: tpl } = await supabaseAdmin
        .from('templates')
        .select('name, text_boxes')
        .eq('id', templateId)
        .maybeSingle();
      const extracted = tpl?.text_boxes?.extracted_details || {};
      templateDefaults = {
        course_or_event: String(extracted.course_or_event || tpl?.name || '').trim(),
        achievement: String(extracted.achievement || 'Certificate of Participation').trim(),
        citation: String(extracted.citation || extracted.achievement || '').trim().slice(0, 500) || null,
        issue_date: normalizeDate(extracted.issue_date) || new Date().toISOString().slice(0, 10),
      };
    }

    const mappedRows = rawRows.map((row, idx) => ({
      row_number: idx + 2, // +2 accounts for 1-based indexing + header row
      student_name: getField(row, ['studentname', 'name', 'fullname', 'student', 'recipient', 'recipientname']),
      roll_no: getField(row, ['rollno', 'rollnumber', 'roll', 'enrollmentno', 'enrollment', 'id', 'studentid']),
      course_or_event:
        templateDefaults.course_or_event ||
        getField(row, ['courseorevent', 'course', 'event', 'eventname', 'program', 'workshop', 'title']),
      achievement:
        templateDefaults.achievement ||
        getField(row, ['achievement', 'award', 'position', 'prize', 'result', 'grade', 'recognition']),
      issue_date:
        templateDefaults.issue_date ||
        getField(row, ['issuedate', 'date', 'awarddate', 'completiondate', 'issuedon']),
      citation: templateDefaults.citation || getField(row, ['citation', 'description', 'remarks']),
    }));

    const result = await performBulkInsert({
      rows: mappedRows,
      actorProfile: req.profile,
      templatePreset: req.body.template_preset || 'classic',
      templateId,
      citation: templateDefaults.citation || req.body.citation || null,
      source: `csv:${req.file.originalname}`,
      skipDuplicates: req.body.skip_duplicates === 'true' || req.body.skip_duplicates === true,
    });

    const statusCode = result.inserted_count > 0 ? 201 : 400;
    return res.status(statusCode).json(result);
  } catch (err) {
    console.error('[bulkUploadCsv]', err.message);
    return res.status(500).json({ error: 'Bulk CSV ingestion failed: ' + err.message });
  }
}

/**
 * POST /api/general/certificates/bulk-json
 * Bulk issues pre-cleaned JSON records (from AI Certificate Studio review table).
 */
export async function bulkIssueJson(req, res) {
  if (!requireSupabase(res)) return;

  const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
  if (rows.length === 0) {
    return res.status(400).json({ error: 'Provide at least one student record to issue.' });
  }
  if (rows.length > 1000) {
    return res.status(400).json({ error: 'Maximum 1,000 rows per batch.' });
  }

  try {
    const result = await performBulkInsert({
      rows: rows.map((r, i) => ({ ...r, row_number: r.row_index || i + 1 })),
      actorProfile: req.profile,
      templatePreset: req.body.template_preset || 'classic',
      templateId: req.body.template_id || null,
      citation: req.body.citation || null,
      source: 'ai_studio_cleanup',
      skipDuplicates: req.body.skip_duplicates !== false,
    });

    const statusCode = result.inserted_count > 0 ? 201 : 400;
    return res.status(statusCode).json(result);
  } catch (err) {
    console.error('[bulkIssueJson]', err.message);
    return res.status(500).json({ error: 'Bulk issuance failed: ' + err.message });
  }
}

/**
 * GET /api/general/certificates
 * Returns certificates issued by the signed-in General user.
 */
export async function getMyCertificates(req, res) {
  if (!requireSupabase(res)) return;

  const search = String(req.query.search || '').trim();
  const status = String(req.query.status || '').trim().toUpperCase();
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const offset = Math.max(0, Number(req.query.offset) || 0);

  try {
    let query = supabaseAdmin
      .from('certificates')
      .select('*', { count: 'exact' })
      .eq('issued_by', req.profile.id)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (status === 'ACTIVE' || status === 'REVOKED') {
      query = query.eq('status', status);
    }

    if (search) {
      const safeSearch = search.replace(/[%_,()]/g, '');
      query = query.or(
        `student_name.ilike.%${safeSearch}%,roll_no.ilike.%${safeSearch}%,verification_code.ilike.%${safeSearch}%,course_or_event.ilike.%${safeSearch}%`
      );
    }

    const { data, error, count } = await query;
    if (error) throw error;

    return res.json({
      certificates: (data || []).map((c) => ({
        ...c,
        department: req.profile.department,
        issued_by_name: req.profile.full_name,
      })),
      total: count || 0,
      limit,
      offset,
    });
  } catch (err) {
    console.error('[getMyCertificates]', err.message);
    return res.status(500).json({ error: 'Failed to load certificates.' });
  }
}

/**
 * POST /api/general/certificates/:id/revoke
 * Revokes a certificate owned by the signed-in General user with a mandatory reason.
 */
export async function revokeCertificate(req, res) {
  if (!requireSupabase(res)) return;

  const certId = req.params.id;
  const reason = String(req.body.reason || '').trim();

  if (!reason || reason.length < 5) {
    return res.status(400).json({
      error: 'A mandatory revocation reason (at least 5 characters) is required.',
    });
  }

  try {
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('certificates')
      .select('id, verification_code, student_name, roll_no, status, issued_by')
      .eq('id', certId)
      .single();

    if (fetchError || !existing) {
      return res.status(404).json({ error: 'Certificate not found.' });
    }

    if (existing.issued_by !== req.profile.id && req.profile.role !== 'admin') {
      return res.status(403).json({
        error: 'You can only revoke certificates issued by your own account.',
      });
    }

    if (existing.status === 'REVOKED') {
      return res.status(409).json({ error: 'This certificate is already revoked.' });
    }

    const revokedAt = new Date().toISOString();
    const { data: updated, error: updateError } = await supabaseAdmin
      .from('certificates')
      .update({
        status: 'REVOKED',
        revoke_reason: reason.slice(0, 500),
        revoked_at: revokedAt,
      })
      .eq('id', certId)
      .select('*')
      .single();

    if (updateError) throw updateError;

    await logAudit({
      actorId: req.profile.id,
      action: 'REVOKE_CERT',
      targetRef: existing.verification_code,
      details: {
        student_name: existing.student_name,
        roll_no: existing.roll_no,
        reason: reason.slice(0, 500),
        revoked_at: revokedAt,
      },
    });

    return res.json({ certificate: updated });
  } catch (err) {
    console.error('[revokeCertificate]', err.message);
    return res.status(500).json({ error: 'Failed to revoke certificate.' });
  }
}

/**
 * GET /api/certificates/:id/pdf
 * Generates and streams a downloadable printable PDF with embedded QR code.
 * Accessible by the issuing General account or any Admin.
 */
export async function downloadCertificatePdf(req, res) {
  if (!requireSupabase(res)) return;

  try {
    const { data: cert, error } = await supabaseAdmin
      .from('certificates')
      .select(`
        *,
        issuer:profiles!issued_by (
          full_name,
          department
        )
      `)
      .eq('id', req.params.id)
      .single();

    if (error || !cert) {
      return res.status(404).json({ error: 'Certificate not found.' });
    }

    if (cert.issued_by !== req.profile.id && req.profile.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied to this certificate PDF.' });
    }

    let pdfBytes;
    const requestedTemplateId = req.query.template_id || cert.template_id || null;

    if (requestedTemplateId) {
      const { data: template } = await supabaseAdmin
        .from('templates')
        .select('*')
        .eq('id', requestedTemplateId)
        .maybeSingle();

      if (template) {
        pdfBytes = await generateTemplateStampedPdf(cert, template);
      }
    }

    if (!pdfBytes) {
      pdfBytes = await generateCertificatePdf({
        ...cert,
        department: cert.issuer?.department || 'Dayalbagh Educational Institute',
        issued_by_name: cert.issuer?.full_name || 'Authorized Issuing Officer',
      });
    }

    const filename = `Centrify-${cert.verification_code}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBytes.length);
    return res.send(Buffer.from(pdfBytes));
  } catch (err) {
    console.error('[downloadCertificatePdf]', err.message);
    return res.status(500).json({ error: 'Failed to generate certificate PDF.' });
  }
}

/**
 * GET /api/certificates/:id/qr
 * Returns QR code data URL and compact verification link for preview modals.
 */
export async function getCertificateQr(req, res) {
  if (!requireSupabase(res)) return;

  try {
    const { data: cert, error } = await supabaseAdmin
      .from('certificates')
      .select('id, verification_code, issued_by')
      .eq('id', req.params.id)
      .single();

    if (error || !cert) {
      return res.status(404).json({ error: 'Certificate not found.' });
    }

    if (cert.issued_by !== req.profile.id && req.profile.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const qrDataUrl = await generateQRCodeDataUrl(cert.verification_code, 320);
    return res.json({
      verification_code: cert.verification_code,
      verify_url: buildVerifyUrl(cert.verification_code),
      qr_data_url: qrDataUrl,
    });
  } catch (err) {
    console.error('[getCertificateQr]', err.message);
    return res.status(500).json({ error: 'Failed to generate QR code.' });
  }
}
