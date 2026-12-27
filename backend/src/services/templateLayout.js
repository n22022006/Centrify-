import { PDFDocument } from 'pdf-lib';
import {
  isGeminiConfigured,
  generateWithFallback,
  extractJson,
  getGeminiModelChain,
} from './ai.js';

function clamp(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function sanitizeHexColor(value, fallback = '#0F172A') {
  const raw = String(value || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const [, r, g, b] = raw;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

/**
 * Lightweight zero-dependency PNG/JPEG dimension reader.
 */
function readImageDimensions(buffer, mimeType) {
  try {
    if (mimeType === 'image/png' && buffer.length >= 24) {
      const width = buffer.readUInt32BE(16);
      const height = buffer.readUInt32BE(20);
      if (width > 0 && height > 0) return { width, height };
    }

    if (mimeType === 'image/jpeg' && buffer.length >= 4) {
      let offset = 2;
      while (offset < buffer.length) {
        if (buffer[offset] !== 0xff) {
          offset += 1;
          continue;
        }
        const marker = buffer[offset + 1];
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          const height = buffer.readUInt16BE(offset + 5);
          const width = buffer.readUInt16BE(offset + 7);
          if (width > 0 && height > 0) return { width, height };
          break;
        }
        const segmentLength = buffer.readUInt16BE(offset + 2);
        if (segmentLength < 2) break;
        offset += 2 + segmentLength;
      }
    }
  } catch {
    // Fallback below
  }
  return { width: 841.89, height: 595.28 };
}

/**
 * Returns real page/image dimensions and aspect ratio (width / height).
 */
export async function getTemplateDimensions(buffer, mimeType) {
  if (mimeType === 'application/pdf') {
    const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    const firstPage = pdfDoc.getPages()[0];
    if (!firstPage) throw new Error('Uploaded PDF contains no pages.');
    const { width, height } = firstPage.getSize();
    return {
      width: width || 841.89,
      height: height || 595.28,
      aspectRatio: (width || 841.89) / (height || 595.28),
    };
  }

  const { width, height } = readImageDimensions(buffer, mimeType);
  return {
    width,
    height,
    aspectRatio: width / height,
  };
}

/**
 * Builds clean default placement for QR (bottom-right), compact 6-char code
 * centered beneath QR, and a student_name replacement box across the middle.
 */
export function buildDefaultPlacement(aspectRatio = 1.414) {
  const safeRatio = aspectRatio > 0.2 && aspectRatio < 5 ? aspectRatio : 1.414;
  const qrWidthPct = 10.5;
  const qrHeightPct = round2(clamp(qrWidthPct * safeRatio, 8, 28));
  const x = round2(clamp(90 - qrWidthPct, 5, 92));
  const y = round2(clamp(82 - qrHeightPct, 5, 84));

  return {
    qr_box: {
      x,
      y,
      width: qrWidthPct,
      height: qrHeightPct,
    },
    code_box: {
      x: round2(clamp(x + qrWidthPct / 2 - 2.2, 2, 90)),
      y: round2(clamp(y + qrHeightPct + 1.0, 5, 95)),
      fontSize: 9,
    },
    text_boxes: {
      student_name: {
        enabled: true,
        x: 24,
        y: 42,
        width: 52,
        height: 9,
        fontSize: 28,
        align: 'center',
        color: '#0F172A',
        maskBg: '#FFFFFF',
        coverPlaceholder: true,
      },
      extracted_details: {
        course_or_event: '',
        achievement: '',
        citation: '',
        issue_date: new Date().toISOString().slice(0, 10),
        placeholder_student_name: '',
      },
    },
  };
}

/**
 * Sanitizes and clamps user-submitted or AI-suggested overlay coordinates (0-100%)
 * plus extracted certificate metadata stored in templates.text_boxes JSONB.
 */
export function sanitizePlacement(qrBox, codeBox, textBoxes = null, aspectRatio = null) {
  const fallback = buildDefaultPlacement(aspectRatio || 1.414);

  let width = clamp(qrBox?.width ?? fallback.qr_box.width, 4, 45);
  let height = clamp(qrBox?.height ?? fallback.qr_box.height, 4, 45);

  if (aspectRatio && aspectRatio > 0.2 && aspectRatio < 5) {
    height = round2(clamp(width * aspectRatio, 4, 45));
    if (height >= 45) {
      width = round2(clamp(height / aspectRatio, 4, 45));
    }
  }

  const qr_box = {
    x: round2(clamp(qrBox?.x ?? fallback.qr_box.x, 0, 100 - width)),
    y: round2(clamp(qrBox?.y ?? fallback.qr_box.y, 0, 100 - height)),
    width: round2(width),
    height: round2(height),
  };

  const code_box = {
    x: round2(clamp(codeBox?.x ?? fallback.code_box.x, 0, 96)),
    y: round2(clamp(codeBox?.y ?? fallback.code_box.y, 0, 97)),
    fontSize: round2(clamp(codeBox?.fontSize ?? 9, 6, 28)),
  };

  const sanitizedTextBoxes = {};

  if (textBoxes && typeof textBoxes === 'object' && !Array.isArray(textBoxes)) {
    const rawName = textBoxes.student_name;
    if (rawName && typeof rawName === 'object' && rawName.enabled !== false) {
      const boxW = clamp(rawName.width ?? 50, 10, 92);
      const boxH = clamp(rawName.height ?? 9, 3, 25);
      // Support legacy center-x format if width wasn't provided
      const rawX =
        rawName.width === undefined && rawName.align === 'center'
          ? clamp((rawName.x ?? 50) - boxW / 2, 0, 100 - boxW)
          : clamp(rawName.x ?? 24, 0, 100 - boxW);
      sanitizedTextBoxes.student_name = {
        enabled: true,
        x: round2(rawX),
        y: round2(clamp(rawName.y ?? 42, 0, 100 - boxH)),
        width: round2(boxW),
        height: round2(boxH),
        fontSize: round2(clamp(rawName.fontSize ?? 28, 10, 64)),
        align: ['left', 'center', 'right'].includes(rawName.align) ? rawName.align : 'center',
        color: sanitizeHexColor(rawName.color, '#0F172A'),
        maskBg: sanitizeHexColor(rawName.maskBg, '#FFFFFF'),
        coverPlaceholder: rawName.coverPlaceholder !== false,
      };
    }

    const rawDetails = textBoxes.extracted_details;
    if (rawDetails && typeof rawDetails === 'object') {
      const rawDate = String(rawDetails.issue_date || '').trim();
      sanitizedTextBoxes.extracted_details = {
        course_or_event: String(rawDetails.course_or_event || '').trim().slice(0, 160),
        achievement: String(rawDetails.achievement || '').trim().slice(0, 160),
        citation: String(rawDetails.citation || '').trim().slice(0, 400),
        issue_date: /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
          ? rawDate
          : new Date().toISOString().slice(0, 10),
        placeholder_student_name: String(rawDetails.placeholder_student_name || '').trim().slice(0, 120),
      };
    }
  }

  return { qr_box, code_box, text_boxes: sanitizedTextBoxes };
}

/**
 * Converts percentage overlay boxes (origin: top-left, 0-100) into pdf-lib
 * point coordinates (origin: bottom-left).
 */
export function percentageBoxesToPdfPoints(pageWidth, pageHeight, qrBox, codeBox) {
  const qrWidth = (qrBox.width / 100) * pageWidth;
  const qrHeight = (qrBox.height / 100) * pageHeight;
  const qrX = (qrBox.x / 100) * pageWidth;
  const qrY = pageHeight - ((qrBox.y + qrBox.height) / 100) * pageHeight;

  const fontSize = Number(codeBox.fontSize) || 9;
  const codeX = (codeBox.x / 100) * pageWidth;
  const codeY = pageHeight - (codeBox.y / 100) * pageHeight - fontSize;

  return {
    qr: { x: qrX, y: qrY, width: qrWidth, height: qrHeight },
    code: { x: codeX, y: codeY, fontSize },
  };
}

/**
 * One-shot Gemini Vision analyzer:
 * 1. Finds the safest empty region for the square QR code (`qr_box`) and the
 *    compact 6-char security code label (`code_box`) placed directly BELOW it.
 * 2. Detects the exact bounding box of the existing placeholder/sample student
 *    name (`student_name`) so it can be erased and replaced with each student's name.
 * 3. Extracts the printed certificate details (`course_or_event`, `achievement`,
 *    `issue_date`, `placeholder_student_name`) so Generals/Admins only need to enter student names!
 */
export async function detectSafePlacementWithAI({ buffer, mimeType, aspectRatio }) {
  const fallback = buildDefaultPlacement(aspectRatio);

  if (!isGeminiConfigured()) {
    return {
      ...fallback,
      ai_used: false,
      model: null,
      confidence: null,
      rationale:
        'GEMINI_API_KEY is not configured in backend/.env. Initialized with default boxes — drag/resize them and enter the template details below.',
    };
  }

  const systemInstruction = `You are a precision certificate layout & OCR analyzer.
Examine the provided certificate template (page 1 if PDF). Perform ALL THREE tasks in one JSON response:

TASK 1 — QR & Security Code Placement:
- Find the SAFEST empty, uncluttered area for a scannable SQUARE QR code (qr_box) and a short 6-char monospace security code ("X8K9M2") placed directly BELOW the QR code (code_box).
- NEVER place code_box ABOVE qr_box! code_box.y MUST be >= qr_box.y + qr_box.height + 0.8.
- AVOID borders, frames, logos, crests, signatures, signature lines, seals, and existing printed text.
- Keep qr_box visually square: aspect ratio width/height = ${aspectRatio.toFixed(3)}, so qr_box.height ≈ qr_box.width * ${aspectRatio.toFixed(3)}.

TASK 2 — Existing Student Name Placeholder Detection:
- Locate the exact bounding box (x = LEFT edge %, y = TOP edge %, width %, height %) tightly covering the existing sample/placeholder student name printed on the certificate (or the blank name line if empty).
- Include generous width so longer real student names fit cleanly.
- Provide maskBg as the exact 6-digit hex background color directly behind the name (e.g. "#FFFFFF" or "#F8F6F0").
- Provide color as the dark/matching 6-digit hex text color of the student name (e.g. "#0F172A" or "#103263").

TASK 3 — Extract Existing Printed Certificate Details:
- course_or_event: The printed event/course/workshop title or certificate heading (e.g., "Certificate of Participation" or "Annual Tech Symposium 2026").
- achievement: The printed recognition subtitle/headline summarized briefly (max 120 chars).
- citation: The full printed body/citation paragraph on the certificate (excluding the placeholder student name), max 320 chars.
- issue_date: Any printed date converted to YYYY-MM-DD (or "${new Date().toISOString().slice(0, 10)}" if none printed).
- placeholder_student_name: The exact sample name currently printed on the template (empty string if blank).

All x/y/width/height values are PERCENTAGES 0-100 with origin (0,0) at TOP-LEFT.

Return STRICTLY valid JSON:
{
  "qr_box": { "x": number, "y": number, "width": number, "height": number },
  "code_box": { "x": number, "y": number, "fontSize": number },
  "student_name_box": {
    "x": number,
    "y": number,
    "width": number,
    "height": number,
    "fontSize": number,
    "align": "center",
    "color": "#0F172A",
    "maskBg": "#FFFFFF"
  },
  "extracted_details": {
    "course_or_event": "",
    "achievement": "",
    "citation": "",
    "issue_date": "YYYY-MM-DD",
    "placeholder_student_name": ""
  },
  "rationale": "One short sentence explaining the detected QR region and student name area.",
  "confidence": 0.0
}`;

  try {
    const templateChain = process.env.GEMINI_TEMPLATE_MODEL
      ? [...new Set([process.env.GEMINI_TEMPLATE_MODEL.trim(), ...getGeminiModelChain()])]
      : getGeminiModelChain();

    const { response, model, fell_back } = await generateWithFallback({
      label: 'template_analyze',
      models: templateChain,
      timeoutMs: 25000,
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                data: buffer.toString('base64'),
                mimeType,
              },
            },
            {
              text: `Analyze this certificate template (aspect ratio ${aspectRatio.toFixed(3)}). Return strictly JSON with qr_box, code_box (strictly BELOW qr_box), student_name_box (covering the existing student name to replace), and extracted_details read from the printed template.`,
            },
          ],
        },
      ],
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        temperature: 0.1,
        thinkingConfig: { thinkingBudget: 0 },
      },
    });

    const parsed = extractJson(response.text);

    // Guarantee code_box sits BELOW qr_box even if a model drifted
    const safeQr = parsed.qr_box || fallback.qr_box;
    const qrBottom = Number(safeQr.y) + Number(safeQr.height || Number(safeQr.width) * aspectRatio);
    const fixedCodeBox = {
      ...(parsed.code_box || fallback.code_box),
      y:
        Number(parsed.code_box?.y) >= qrBottom + 0.4
          ? parsed.code_box.y
          : Math.min(96, qrBottom + 1.0),
    };

    const rawNameBox = parsed.student_name_box || fallback.text_boxes.student_name;
    const mergedTextBoxes = {
      student_name: {
        ...rawNameBox,
        enabled: true,
        coverPlaceholder: true,
      },
      extracted_details: {
        course_or_event: parsed.extracted_details?.course_or_event || '',
        achievement: parsed.extracted_details?.achievement || '',
        citation: parsed.extracted_details?.citation || '',
        issue_date: parsed.extracted_details?.issue_date || new Date().toISOString().slice(0, 10),
        placeholder_student_name: parsed.extracted_details?.placeholder_student_name || '',
      },
    };

    const sanitized = sanitizePlacement(safeQr, fixedCodeBox, mergedTextBoxes, aspectRatio);

    return {
      qr_box: sanitized.qr_box,
      code_box: sanitized.code_box,
      text_boxes: sanitized.text_boxes,
      ai_used: true,
      model,
      fell_back,
      confidence:
        typeof parsed.confidence === 'number'
          ? clamp(parsed.confidence, 0, 1)
          : null,
      rationale: String(
        parsed.rationale ||
          'Gemini detected the QR placement, student name replacement box, and printed template details.'
      ).trim(),
    };
  } catch (err) {
    console.error('[detectSafePlacementWithAI] All Gemini models failed:', err.message);
    return {
      ...fallback,
      ai_used: false,
      model: null,
      confidence: null,
      rationale: `AI layout detection fell back to default placement (${err.message}). Adjust the boxes and details manually before saving.`,
    };
  }
}
