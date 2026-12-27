import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLEAN_ALPHABET,
  generateVerificationCode,
  generateUniqueCodes,
  normalizeCode,
  isValidCodeFormat,
  buildVerifyUrl,
} from '../src/services/codeGen.js';
import {
  generateCertificatePdf,
  generateTemplateStampedPdf,
  generateQRCodePngBuffer,
  generateQRCodeDataUrl,
} from '../src/services/pdf.js';
import {
  buildDefaultPlacement,
  sanitizePlacement,
  percentageBoxesToPdfPoints,
  getTemplateDimensions,
} from '../src/services/templateLayout.js';
import { normalizeLoginId, toAuthEmail } from '../src/config/supabase.js';
import {
  generateWithFallback,
  _resetGeminiCooldowns,
  getGeminiHealthSnapshot,
} from '../src/services/ai.js';
import {
  encryptPassword,
  decryptPassword,
  generateStaffPassword,
} from '../src/services/credentialVault.js';

test('CLEAN_ALPHABET has 31 chars and excludes 0, O, 1, I, L', () => {
  assert.equal(CLEAN_ALPHABET.length, 31);
  assert.equal(new Set(CLEAN_ALPHABET).size, 31);
  for (const forbidden of ['0', 'O', '1', 'I', 'L']) {
    assert.equal(CLEAN_ALPHABET.includes(forbidden), false, `Must exclude ${forbidden}`);
  }
});

test('generateVerificationCode matches compact 6-char format and keeps legacy support', () => {
  const code = generateVerificationCode(2026);
  assert.match(code, /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/);
  assert.equal(code.length, 6);
  assert.equal(isValidCodeFormat(code), true);
  assert.equal(normalizeCode(`  ${code.toLowerCase()}  `), code);
  // Legacy CENT-YYYY-XXXXXX codes remain valid
  assert.equal(isValidCodeFormat('CENT-2026-X8K9M2'), true);
});

test('isValidCodeFormat rejects ambiguous characters and malformed codes', () => {
  assert.equal(isValidCodeFormat('000000'), false);
  assert.equal(isValidCodeFormat('OOOIII'), false);
  assert.equal(isValidCodeFormat('LLLL11'), false);
  assert.equal(isValidCodeFormat('CENT-2026-000000'), false);
  assert.equal(isValidCodeFormat('CENT-26-X8K9M2'), false);
  assert.equal(isValidCodeFormat('FAKE-2026-X8K9M2'), false);
  assert.equal(isValidCodeFormat('AB23'), false);
});

test('generateUniqueCodes generates collision-free batches', () => {
  const existing = new Set(['CENT-2026-X8K9M2']);
  const codes = generateUniqueCodes(500, existing, 2026);
  assert.equal(codes.length, 500);
  assert.equal(new Set(codes).size, 500);
  assert.equal(codes.includes('CENT-2026-X8K9M2'), false);
  assert.equal(codes.every(isValidCodeFormat), true);
});

test('buildVerifyUrl produces compact /v/:code URL', () => {
  const prev = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = 'https://centrify.dei.ac.in/';
  try {
    assert.equal(
      buildVerifyUrl('CENT-2026-X8K9M2'),
      'https://centrify.dei.ac.in/v/CENT-2026-X8K9M2'
    );
  } finally {
    process.env.FRONTEND_URL = prev;
  }
});

test('QR helpers generate valid transparent PNG buffer and Data URL', async () => {
  const png = await generateQRCodePngBuffer('CENT-2026-X8K9M2');
  assert.equal(Buffer.isBuffer(png), true);
  // PNG magic header: 0x89 0x50 0x4E 0x47
  assert.deepEqual([...png.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  // PNG IHDR byte 25 = color type (6 = RGBA with alpha transparency)
  assert.equal(png[25], 6, 'Expected RGBA PNG with transparent background');

  const dataUrl = await generateQRCodeDataUrl('CENT-2026-X8K9M2');
  assert.match(dataUrl, /^data:image\/png;base64,/);
});

test('generateCertificatePdf renders all 4 presets, revoked watermark, and sanitizes Unicode', async () => {
  for (const preset of ['classic', 'modern', 'heritage', 'honors']) {
    const bytes = await generateCertificatePdf({
      verification_code: 'CENT-2026-X8K9M2',
      student_name: 'Ananya “Smart” Verma',
      roll_no: '220182',
      course_or_event: 'DEI Symposium — Supercalifragilisticlongunbrokenwordtesting1234567890',
      achievement: 'First Prize — Best Paper…',
      citation: 'Awarded for excellence in AI & sustainable computing at DEI.',
      issue_date: '2026-03-15',
      department: 'Faculty of Engineering',
      issued_by_name: 'Dr. Priya Malhotra',
      template_preset: preset,
      status: preset === 'honors' ? 'REVOKED' : 'ACTIVE',
    });

    const pdfHeader = String.fromCharCode(...bytes.slice(0, 5));
    assert.equal(pdfHeader, '%PDF-');
    assert.ok(bytes.length > 3000, `Expected non-trivial PDF size for preset ${preset}`);
  }
});

test('toAuthEmail maps simple login IDs and preserves full email addresses', () => {
  assert.equal(normalizeLoginId('  Admin  '), 'admin');
  assert.equal(toAuthEmail('admin'), 'admin@centrify.dei.local');
  assert.equal(toAuthEmail('CS_Faculty'), 'cs_faculty@centrify.dei.local');
  assert.equal(toAuthEmail('admin@dei.ac.in'), 'admin@dei.ac.in');
  assert.equal(toAuthEmail('  '), '');
});

test('percentageBoxesToPdfPoints converts top-left % boxes to bottom-left PDF points', () => {
  const pts = percentageBoxesToPdfPoints(
    800,
    600,
    { x: 50, y: 25, width: 10, height: 20 },
    { x: 50, y: 50, fontSize: 10 }
  );
  assert.equal(pts.qr.x, 400);
  assert.equal(pts.qr.width, 80);
  assert.equal(pts.qr.height, 120);
  // top y=25%, height=20% => bottom edge at y=45% => 600 - 270 = 330
  assert.equal(pts.qr.y, 330);
  // code top y=50% => 300 - 10 = 290
  assert.equal(pts.code.x, 400);
  assert.equal(pts.code.y, 290);
});

test('sanitizePlacement clamps out-of-bounds values and enforces square QR ratio', () => {
  const defaults = buildDefaultPlacement(1.414);
  assert.ok(defaults.qr_box.x >= 0 && defaults.qr_box.y >= 0);

  const sanitized = sanitizePlacement(
    { x: 95, y: 98, width: 15, height: 15 },
    { x: 105, y: -5, fontSize: 99 },
    { student_name: { enabled: true, x: 50, y: 45, fontSize: 24, align: 'center' } },
    1.5
  );
  assert.equal(sanitized.qr_box.x, 85);
  assert.ok(sanitized.qr_box.y + sanitized.qr_box.height <= 100.01);
  assert.equal(sanitized.code_box.x, 96);
  assert.equal(sanitized.code_box.y, 0);
  assert.equal(sanitized.code_box.fontSize, 28);
  assert.equal(sanitized.text_boxes.student_name.enabled, true);
});

test('generateTemplateStampedPdf stamps QR & code onto PNG and PDF templates (zero AI)', async () => {
  // Use a real PNG buffer (QR PNG acts as a clean valid PNG fixture)
  const pngBuffer = await generateQRCodePngBuffer('FIXTURE', 400);
  const pngDims = await getTemplateDimensions(pngBuffer, 'image/png');
  assert.equal(pngDims.width, 400);
  assert.equal(pngDims.height, 400);

  const stampedFromPng = await generateTemplateStampedPdf(
    { verification_code: 'CENT-2026-X8K9M2', student_name: 'Aarav Sharma', status: 'ACTIVE' },
    {
      name: 'PNG Template',
      file_type: 'image/png',
      qr_box: { x: 75, y: 70, width: 18, height: 18 },
      code_box: { x: 70, y: 90, fontSize: 10 },
      text_boxes: { student_name: { enabled: true, x: 50, y: 45, fontSize: 22, align: 'center' } },
    },
    pngBuffer
  );
  assert.equal(String.fromCharCode(...stampedFromPng.slice(0, 5)), '%PDF-');

  // Also test stamping directly onto an existing PDF template
  const basePdfBytes = await generateCertificatePdf({
    verification_code: 'CENT-2026-BASE22',
    student_name: 'Base Template',
    roll_no: '000000',
    course_or_event: 'Blank Template Fixture',
    achievement: 'Test',
    issue_date: '2026-03-15',
    status: 'ACTIVE',
  });
  const pdfDims = await getTemplateDimensions(basePdfBytes, 'application/pdf');
  assert.ok(pdfDims.width > 800 && pdfDims.height > 500);

  const stampedFromPdf = await generateTemplateStampedPdf(
    { verification_code: 'CENT-2026-X8K9M2', student_name: 'Aarav Sharma', status: 'REVOKED' },
    {
      name: 'PDF Template',
      file_type: 'application/pdf',
      qr_box: { x: 80, y: 68, width: 12, height: 17 },
      code_box: { x: 78, y: 87, fontSize: 9 },
      text_boxes: {},
    },
    basePdfBytes
  );
  assert.equal(String.fromCharCode(...stampedFromPdf.slice(0, 5)), '%PDF-');
  assert.ok(stampedFromPdf.length > basePdfBytes.length);
});

test('generateWithFallback fails over on 429/500 and cools down failing models', async () => {
  _resetGeminiCooldowns();
  const called = [];

  const result = await generateWithFallback({
    label: 'test_fallback',
    models: ['model-a', 'model-b', 'model-c'],
    contents: 'hello',
    customRunner: async ({ model }) => {
      called.push(model);
      if (model === 'model-a') {
        const err = new Error('quota exceeded');
        err.status = 429;
        throw err;
      }
      if (model === 'model-b') {
        const err = new Error('internal server error');
        err.status = 500;
        throw err;
      }
      return { text: '{"ok":true}' };
    },
  });

  assert.equal(result.model, 'model-c');
  assert.equal(result.fell_back, true);
  assert.deepEqual(called, ['model-a', 'model-b', 'model-c']);

  // Second call must skip cooled-down model-a and model-b immediately!
  called.length = 0;
  const second = await generateWithFallback({
    label: 'test_cooldown_skip',
    models: ['model-a', 'model-b', 'model-c'],
    contents: 'hello again',
    customRunner: async ({ model }) => {
      called.push(model);
      return { text: '{"ok":true}' };
    },
  });
  assert.equal(second.model, 'model-c');
  assert.deepEqual(called, ['model-c']);

  const snap = getGeminiHealthSnapshot();
  assert.ok(Array.isArray(snap.fallback_chain) && snap.fallback_chain.length >= 2);
  _resetGeminiCooldowns();
});

test('generateWithFallback fails over on timeout and aborts early on invalid API key', async () => {
  _resetGeminiCooldowns();

  const result = await generateWithFallback({
    label: 'test_timeout',
    models: ['slow-model', 'fast-model'],
    timeoutMs: 60,
    contents: 'hi',
    customRunner: async ({ model }) => {
      if (model === 'slow-model') {
        await new Promise((r) => setTimeout(r, 250));
        return { text: 'late' };
      }
      return { text: '{"fast":true}' };
    },
  });
  assert.equal(result.model, 'fast-model');
  assert.equal(result.fell_back, true);

  await assert.rejects(
    () =>
      generateWithFallback({
        label: 'test_bad_key',
        models: ['m1', 'm2'],
        contents: 'hi',
        customRunner: async () => {
          const err = new Error('API key not valid');
          err.status = 401;
          throw err;
        },
      }),
    (err) => err.code === 'GEMINI_INVALID_KEY'
  );

  _resetGeminiCooldowns();
});

test('credentialVault encrypts/decrypts passwords with AES-256-GCM and hides plaintext', () => {
  const pw = generateStaffPassword(12);
  assert.equal(pw.length, 12);

  const enc = encryptPassword(pw);
  assert.match(enc, /^v1:/);
  assert.equal(enc.includes(pw), false);
  assert.equal(decryptPassword(enc), pw);
  assert.equal(decryptPassword('corrupted-value'), null);
  assert.equal(decryptPassword(null), null);
});
