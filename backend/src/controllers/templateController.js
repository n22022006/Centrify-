import path from 'path';
import crypto from 'crypto';
import { supabaseAdmin, requireSupabase } from '../config/supabase.js';
import {
  getTemplateDimensions,
  detectSafePlacementWithAI,
  sanitizePlacement,
} from '../services/templateLayout.js';
import { generateTemplateStampedPdf } from '../services/pdf.js';
import {
  storeTemplateFile,
  readTemplateBytes,
  isValidTemplateUrl,
  deleteTemplateFile,
} from '../services/templateStorage.js';

function extensionForMime(mimeType, originalName = '') {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/jpeg') return 'jpg';
  if (mimeType === 'application/pdf') return 'pdf';
  const ext = path.extname(originalName).replace('.', '').toLowerCase();
  if (['png', 'jpg', 'jpeg', 'pdf'].includes(ext)) return ext === 'jpeg' ? 'jpg' : ext;
  return 'png';
}

function normalizeMime(file) {
  const mime = String(file.mimetype || '').toLowerCase();
  if (mime === 'image/png') return 'image/png';
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'image/jpeg';
  if (mime === 'application/pdf') return 'application/pdf';
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.pdf') return 'application/pdf';
  return null;
}

/**
 * POST /api/templates/analyze
 * Uploads a certificate template (PNG, JPG, PDF) to Supabase Storage (with local
 * disk fallback) and runs a ONE-SHOT Gemini Vision analysis to detect qr_box,
 * code_box, student_name replacement box, and printed certificate details.
 */
export async function analyzeTemplate(req, res) {
  if (!req.file || !req.file.buffer) {
    return res.status(400).json({ error: 'Please upload a PNG, JPG, or PDF certificate template.' });
  }

  const fileType = normalizeMime(req.file);
  if (!fileType) {
    return res.status(400).json({
      error: 'Unsupported file format. Upload a PNG, JPG, or PDF certificate template.',
    });
  }

  try {
    const ext = extensionForMime(fileType, req.file.originalname);
    const filename = `${crypto.randomUUID()}.${ext}`;

    const dims = await getTemplateDimensions(req.file.buffer, fileType);
    const [{ fileUrl, storage }, placement] = await Promise.all([
      storeTemplateFile({ filename, buffer: req.file.buffer, contentType: fileType }),
      detectSafePlacementWithAI({
        buffer: req.file.buffer,
        mimeType: fileType,
        aspectRatio: dims.aspectRatio,
      }),
    ]);

    const suggestedName = path
      .basename(req.file.originalname || 'Certificate Template', path.extname(req.file.originalname || ''))
      .replace(/[-_]+/g, ' ')
      .trim()
      .slice(0, 80);

    return res.json({
      name: suggestedName || 'Certificate Template',
      file_url: fileUrl,
      file_type: fileType,
      storage,
      dimensions: dims,
      qr_box: placement.qr_box,
      code_box: placement.code_box,
      text_boxes: placement.text_boxes,
      ai_used: placement.ai_used,
      model: placement.model,
      confidence: placement.confidence,
      rationale: placement.rationale,
    });
  } catch (err) {
    console.error('[analyzeTemplate]', err.message);
    return res.status(500).json({ error: 'Template analysis failed: ' + err.message });
  }
}

/**
 * POST /api/templates/reanalyze
 * Re-runs Gemini Vision placement & detail extraction on an uploaded template file.
 */
export async function reanalyzeTemplate(req, res) {
  const fileUrl = String(req.body.file_url || '').trim();
  const fileType = String(req.body.file_type || '').trim();

  if (!isValidTemplateUrl(fileUrl) || !['image/png', 'image/jpeg', 'application/pdf'].includes(fileType)) {
    return res.status(400).json({ error: 'Valid file_url and file_type are required.' });
  }

  try {
    const buffer = await readTemplateBytes(fileUrl);
    const dims = await getTemplateDimensions(buffer, fileType);
    const placement = await detectSafePlacementWithAI({
      buffer,
      mimeType: fileType,
      aspectRatio: dims.aspectRatio,
    });
    return res.json({
      dimensions: dims,
      ...placement,
    });
  } catch (err) {
    console.error('[reanalyzeTemplate]', err.message);
    return res.status(500).json({ error: 'Failed to re-analyze template: ' + err.message });
  }
}

/**
 * POST /api/templates
 * Saves a finalized template & user-adjusted QR/code/student_name/details JSONB.
 */
export async function saveTemplate(req, res) {
  if (!requireSupabase(res)) return;

  const name = String(req.body.name || '').trim();
  const file_url = String(req.body.file_url || '').trim();
  const file_type = String(req.body.file_type || '').trim();

  if (!name) {
    return res.status(400).json({ error: 'Template name is required.' });
  }
  if (!isValidTemplateUrl(file_url)) {
    return res.status(400).json({ error: 'Invalid uploaded template URL.' });
  }
  if (!['image/png', 'image/jpeg', 'application/pdf'].includes(file_type)) {
    return res.status(400).json({ error: 'Unsupported template file type.' });
  }

  try {
    const buffer = await readTemplateBytes(file_url);
    const dims = await getTemplateDimensions(buffer, file_type);
    const sanitized = sanitizePlacement(
      req.body.qr_box,
      req.body.code_box,
      req.body.text_boxes,
      dims.aspectRatio
    );

    const { data, error } = await supabaseAdmin
      .from('templates')
      .insert({
        name: name.slice(0, 120),
        file_url,
        file_type,
        qr_box: sanitized.qr_box,
        code_box: sanitized.code_box,
        text_boxes: sanitized.text_boxes,
        created_by: req.profile.id,
      })
      .select('*')
      .single();

    if (error) throw error;

    return res.status(201).json({ template: data });
  } catch (err) {
    console.error('[saveTemplate]', err.message);
    return res.status(500).json({ error: 'Failed to save template: ' + err.message });
  }
}

/**
 * GET /api/templates
 * Lists saved templates (own templates for General; all templates for Admin).
 */
export async function listTemplates(req, res) {
  if (!requireSupabase(res)) return;

  try {
    let query = supabaseAdmin
      .from('templates')
      .select('*, owner:profiles!created_by(full_name, department)')
      .order('created_at', { ascending: false });

    if (req.profile.role !== 'admin') {
      query = query.eq('created_by', req.profile.id);
    }

    const { data, error } = await query;
    if (error) throw error;

    return res.json({ templates: data || [] });
  } catch (err) {
    console.error('[listTemplates]', err.message);
    return res.status(500).json({ error: 'Failed to load templates.' });
  }
}

/**
 * PATCH /api/templates/:id
 * Updates a saved template's name, overlay coordinates, or extracted details.
 */
export async function updateTemplate(req, res) {
  if (!requireSupabase(res)) return;

  try {
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('templates')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (fetchError || !existing) {
      return res.status(404).json({ error: 'Template not found.' });
    }
    if (existing.created_by !== req.profile.id && req.profile.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied to this template.' });
    }

    let aspectRatio = null;
    try {
      const buf = await readTemplateBytes(existing.file_url);
      const dims = await getTemplateDimensions(buf, existing.file_type);
      aspectRatio = dims.aspectRatio;
    } catch {
      // ignore if file unreachable
    }

    const sanitized = sanitizePlacement(
      req.body.qr_box || existing.qr_box,
      req.body.code_box || existing.code_box,
      req.body.text_boxes ?? existing.text_boxes,
      aspectRatio
    );

    const { data, error } = await supabaseAdmin
      .from('templates')
      .update({
        name: String(req.body.name || existing.name).trim().slice(0, 120),
        qr_box: sanitized.qr_box,
        code_box: sanitized.code_box,
        text_boxes: sanitized.text_boxes,
      })
      .eq('id', existing.id)
      .select('*')
      .single();

    if (error) throw error;
    return res.json({ template: data });
  } catch (err) {
    console.error('[updateTemplate]', err.message);
    return res.status(500).json({ error: 'Failed to update template.' });
  }
}

/**
 * DELETE /api/templates/:id
 * Deletes a saved template record and removes its stored file (Storage or disk).
 */
export async function deleteTemplate(req, res) {
  if (!requireSupabase(res)) return;

  try {
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('templates')
      .select('id, file_url, created_by')
      .eq('id', req.params.id)
      .single();

    if (fetchError || !existing) {
      return res.status(404).json({ error: 'Template not found.' });
    }
    if (existing.created_by !== req.profile.id && req.profile.role !== 'admin') {
      return res.status(403).json({ error: 'You can only delete your own templates.' });
    }

    const { error } = await supabaseAdmin.from('templates').delete().eq('id', existing.id);
    if (error) throw error;

    await deleteTemplateFile(existing.file_url);
    return res.json({ deleted: true, id: existing.id });
  } catch (err) {
    console.error('[deleteTemplate]', err.message);
    return res.status(500).json({ error: 'Failed to delete template.' });
  }
}

/**
 * GET /api/templates/:id/sample-pdf
 * Downloads a zero-AI sample PDF stamped with X8K9M2 and Aarav Sharma to verify alignment.
 */
export async function downloadSampleStampedPdf(req, res) {
  if (!requireSupabase(res)) return;

  try {
    const { data: template, error } = await supabaseAdmin
      .from('templates')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (error || !template) {
      return res.status(404).json({ error: 'Template not found.' });
    }
    if (template.created_by !== req.profile.id && req.profile.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const pdfBytes = await generateTemplateStampedPdf(
      {
        verification_code: 'X8K9M2',
        student_name: 'Aarav Sharma',
        status: 'ACTIVE',
      },
      template
    );

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Sample-${template.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf"`);
    res.setHeader('Content-Length', pdfBytes.length);
    return res.send(Buffer.from(pdfBytes));
  } catch (err) {
    console.error('[downloadSampleStampedPdf]', err.message);
    return res.status(500).json({ error: 'Failed to generate sample stamped PDF.' });
  }
}
