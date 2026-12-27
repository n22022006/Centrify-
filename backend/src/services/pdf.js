import fs from 'fs';
import path from 'path';
import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import QRCode from 'qrcode';
import { buildVerifyUrl } from './codeGen.js';
import { percentageBoxesToPdfPoints } from './templateLayout.js';
import { readTemplateBytes, resolveLocalTemplatePath } from './templateStorage.js';

/**
 * Institutional styling presets matching the AI Certificate Studio.
 */
const PRESETS = {
  classic: {
    name: 'DEI Classic Navy & Gold',
    bg: rgb(0.992, 0.99, 0.98),
    primary: rgb(0.059, 0.09, 0.165), // #0F172A
    accent: rgb(0.71, 0.54, 0.18), // Gold
    secondary: rgb(0.145, 0.388, 0.922), // #2563EB
    muted: rgb(0.39, 0.45, 0.55),
    lightLine: rgb(0.85, 0.82, 0.72),
    badgeBg: rgb(0.059, 0.09, 0.165),
  },
  modern: {
    name: 'Modern Indigo',
    bg: rgb(0.985, 0.99, 1.0),
    primary: rgb(0.059, 0.09, 0.165),
    accent: rgb(0.145, 0.388, 0.922), // #2563EB
    secondary: rgb(0.31, 0.275, 0.898), // Indigo
    muted: rgb(0.39, 0.45, 0.55),
    lightLine: rgb(0.78, 0.84, 0.96),
    badgeBg: rgb(0.145, 0.388, 0.922),
  },
  heritage: {
    name: 'Heritage Emerald',
    bg: rgb(0.98, 0.995, 0.988),
    primary: rgb(0.024, 0.306, 0.231), // Deep Emerald
    accent: rgb(0.68, 0.52, 0.16), // Brass Gold
    secondary: rgb(0.063, 0.725, 0.506), // #10B981
    muted: rgb(0.34, 0.44, 0.41),
    lightLine: rgb(0.74, 0.86, 0.81),
    badgeBg: rgb(0.024, 0.306, 0.231),
  },
  honors: {
    name: 'Chancellor Honors',
    bg: rgb(0.996, 0.986, 0.986),
    primary: rgb(0.498, 0.114, 0.114), // Deep Crimson
    accent: rgb(0.72, 0.53, 0.17), // Gold
    secondary: rgb(0.059, 0.09, 0.165),
    muted: rgb(0.45, 0.38, 0.38),
    lightLine: rgb(0.89, 0.79, 0.76),
    badgeBg: rgb(0.498, 0.114, 0.114),
  },
};

/**
 * Standard PDF Type-1 fonts use WinAnsi encoding. Replace unsupported Unicode
 * punctuation cleanly so generation never crashes on pasted text.
 */
function safeText(input) {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function formatDateReadable(dateStr) {
  try {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return safeText(dateStr);
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return safeText(dateStr);
  }
}

function wrapText(text, font, fontSize, maxWidth) {
  const words = safeText(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  const splitLongWord = (word) => {
    const chunks = [];
    let chunk = '';
    for (const ch of word) {
      if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
        chunk += ch;
      } else {
        if (chunk) chunks.push(chunk);
        chunk = ch;
      }
    }
    if (chunk) chunks.push(chunk);
    return chunks;
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
        const parts = splitLongWord(word);
        lines.push(...parts.slice(0, -1));
        current = parts[parts.length - 1] || '';
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawCenteredText(page, text, y, font, size, color, pageWidth) {
  const cleaned = safeText(text);
  const textWidth = font.widthOfTextAtSize(cleaned, size);
  page.drawText(cleaned, {
    x: (pageWidth - textWidth) / 2,
    y,
    size,
    font,
    color,
  });
}

/**
 * Generates a high-resolution QR code PNG buffer encoding ${FRONTEND_URL}/v/${code}.
 * Uses a transparent background by default so the QR blends directly onto any template.
 */
export async function generateQRCodePngBuffer(
  verificationCode,
  width = 260,
  { transparent = true, dark = '#0F172A' } = {}
) {
  const url = buildVerifyUrl(verificationCode);
  return QRCode.toBuffer(url, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: transparent ? 0 : 1,
    width,
    color: {
      dark,
      light: transparent ? '#00000000' : '#FFFFFF',
    },
  });
}

/**
 * Generates a QR code Data URL for JSON API responses & browser preview.
 */
export async function generateQRCodeDataUrl(verificationCode, width = 240) {
  const url = buildVerifyUrl(verificationCode);
  return QRCode.toDataURL(url, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}

/**
 * Generates a printable landscape A4 PDF certificate embedding student details,
 * institutional branding, verification code, and scannable QR code.
 */
export async function generateCertificatePdf(cert) {
  const preset = PRESETS[cert.template_preset] || PRESETS.classic;
  const pdfDoc = await PDFDocument.create();

  pdfDoc.setTitle(`Centrify Certificate - ${safeText(cert.verification_code)}`);
  pdfDoc.setAuthor('Dayalbagh Educational Institute (DEI)');
  pdfDoc.setSubject(safeText(cert.course_or_event));
  pdfDoc.setCreator('Centrify Secure Credential Verification System');

  // Landscape A4: 841.89 x 595.28 pt
  const width = 841.89;
  const height = 595.28;
  const page = pdfDoc.addPage([width, height]);

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontSerifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const fontSerifItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);
  const fontMono = await pdfDoc.embedFont(StandardFonts.CourierBold);

  // Background
  page.drawRectangle({
    x: 0,
    y: 0,
    width,
    height,
    color: preset.bg,
  });

  // Outer institutional frame
  page.drawRectangle({
    x: 24,
    y: 24,
    width: width - 48,
    height: height - 48,
    borderColor: preset.primary,
    borderWidth: 3,
  });

  // Inner accent border
  page.drawRectangle({
    x: 34,
    y: 34,
    width: width - 68,
    height: height - 68,
    borderColor: preset.accent,
    borderWidth: 1.2,
  });

  // Corner ornaments
  const cornerLen = 18;
  const corners = [
    [24, 24],
    [width - 24 - cornerLen, 24],
    [24, height - 24 - cornerLen],
    [width - 24 - cornerLen, height - 24 - cornerLen],
  ];
  for (const [cx, cy] of corners) {
    page.drawRectangle({
      x: cx,
      y: cy,
      width: cornerLen,
      height: cornerLen,
      borderColor: preset.accent,
      borderWidth: 1.5,
      color: preset.primary,
    });
  }

  // Subtle top accent ribbon bar
  page.drawRectangle({
    x: 34,
    y: height - 46,
    width: width - 68,
    height: 12,
    color: preset.primary,
  });

  // Top Institutional Emblem Header
  drawCenteredText(
    page,
    'DAYALBAGH EDUCATIONAL INSTITUTE',
    height - 92,
    fontSerifBold,
    24,
    preset.primary,
    width
  );
  drawCenteredText(
    page,
    '(DEEMED TO BE UNIVERSITY)  |  DAYALBAGH, AGRA - 282005',
    height - 110,
    fontBold,
    8.5,
    preset.muted,
    width
  );

  // Decorative divider
  page.drawLine({
    start: { x: 240, y: height - 122 },
    end: { x: width - 240, y: height - 122 },
    thickness: 1.2,
    color: preset.accent,
  });

  // Certificate badge label
  const badgeText = 'VERIFIED DIGITAL CREDENTIAL';
  const badgeW = fontBold.widthOfTextAtSize(badgeText, 8.5) + 28;
  page.drawRectangle({
    x: (width - badgeW) / 2,
    y: height - 152,
    width: badgeW,
    height: 19,
    color: preset.badgeBg,
  });
  drawCenteredText(page, badgeText, height - 146, fontBold, 8.5, rgb(1, 1, 1), width);

  // Certificate Course/Event Heading
  const courseLines = wrapText(cert.course_or_event.toUpperCase(), fontBold, 17, 620);
  let y = height - 188;
  for (const line of courseLines.slice(0, 2)) {
    drawCenteredText(page, line, y, fontBold, 17, preset.primary, width);
    y -= 21;
  }

  // "This is to certify that"
  y -= 10;
  drawCenteredText(page, 'This is to proudly certify that', y, fontSerifItalic, 14, preset.muted, width);

  // Student Name (prominent serif)
  y -= 42;
  const studentName = safeText(cert.student_name);
  const nameSize = studentName.length > 28 ? 28 : 34;
  drawCenteredText(page, studentName, y, fontSerifBold, nameSize, preset.primary, width);

  // Underline beneath student name
  const nameLineW = Math.min(460, Math.max(240, fontSerifBold.widthOfTextAtSize(studentName, nameSize) + 48));
  page.drawLine({
    start: { x: (width - nameLineW) / 2, y: y - 8 },
    end: { x: (width + nameLineW) / 2, y: y - 8 },
    thickness: 0.9,
    color: preset.accent,
  });

  // Roll Number
  y -= 26;
  drawCenteredText(
    page,
    `Roll No.: ${safeText(cert.roll_no)}`,
    y,
    fontBold,
    11,
    preset.muted,
    width
  );

  // Achievement statement
  y -= 30;
  const achievementLines = wrapText(cert.achievement, fontBold, 14, 620);
  for (const line of achievementLines.slice(0, 2)) {
    drawCenteredText(page, line, y, fontBold, 14, preset.secondary, width);
    y -= 18;
  }

  // Citation paragraph (if provided from AI Studio or issuer)
  const citationText =
    cert.citation && cert.citation.trim()
      ? cert.citation.trim()
      : `In recognition of exemplary dedication and successful completion under the ${cert.department || 'Issuing Department'}, Dayalbagh Educational Institute.`;
  const citationLines = wrapText(citationText, fontRegular, 10.5, 580);
  y -= 8;
  for (const line of citationLines.slice(0, 3)) {
    drawCenteredText(page, line, y, fontRegular, 10.5, preset.muted, width);
    y -= 15;
  }

  // Footer section: Left (Date & Issuer), Center (Department & Trust), Right (QR Code)
  const footerBaseY = 66;

  // Left block: Issue Date & Authorized Signatory
  page.drawLine({
    start: { x: 64, y: footerBaseY + 48 },
    end: { x: 250, y: footerBaseY + 48 },
    thickness: 0.8,
    color: preset.primary,
  });
  page.drawText(safeText(cert.issued_by_name || 'Authorized Faculty'), {
    x: 64,
    y: footerBaseY + 34,
    size: 10.5,
    font: fontBold,
    color: preset.primary,
  });
  page.drawText(safeText(cert.department || 'Dayalbagh Educational Institute'), {
    x: 64,
    y: footerBaseY + 20,
    size: 8.8,
    font: fontRegular,
    color: preset.muted,
  });
  page.drawText(`Issued on: ${formatDateReadable(cert.issue_date)}`, {
    x: 64,
    y: footerBaseY + 5,
    size: 8.8,
    font: fontRegular,
    color: preset.muted,
  });

  // Center block: Verification Code (transparent background matching template)
  const codeBoxW = 228;
  const codeBoxX = (width - codeBoxW) / 2;
  page.drawRectangle({
    x: codeBoxX,
    y: footerBaseY + 8,
    width: codeBoxW,
    height: 46,
    borderColor: preset.lightLine,
    borderWidth: 1,
  });
  drawCenteredText(page, 'VERIFICATION CODE', footerBaseY + 39, fontBold, 7.2, preset.muted, width);
  drawCenteredText(page, cert.verification_code, footerBaseY + 22, fontMono, 13, preset.primary, width);
  drawCenteredText(page, 'Verify instantly via Centrify', footerBaseY + 12, fontRegular, 6.8, preset.muted, width);

  // Right block: Embedded QR Code (transparent background matching template)
  const qrBuffer = await generateQRCodePngBuffer(cert.verification_code, 280, { transparent: true });
  const qrImage = await pdfDoc.embedPng(qrBuffer);
  const qrSize = 84;
  const qrX = width - 64 - qrSize;
  const qrY = footerBaseY + 2;

  page.drawRectangle({
    x: qrX - 4,
    y: qrY - 4,
    width: qrSize + 8,
    height: qrSize + 8,
    borderColor: preset.lightLine,
    borderWidth: 0.9,
  });
  page.drawImage(qrImage, {
    x: qrX,
    y: qrY,
    width: qrSize,
    height: qrSize,
  });
  const scanLabel = 'Scan to verify';
  const scanLabelW = fontBold.widthOfTextAtSize(scanLabel, 7.2);
  page.drawText(scanLabel, {
    x: qrX + (qrSize - scanLabelW) / 2,
    y: qrY - 14,
    size: 7.2,
    font: fontBold,
    color: preset.muted,
  });

  // Subtle bottom trust strip
  drawCenteredText(
    page,
    `Secured by Centrify  |  ${buildVerifyUrl(cert.verification_code)}`,
    41,
    fontRegular,
    7.2,
    preset.muted,
    width
  );

  // Diagonal watermark if certificate has been revoked
  if (cert.status === 'REVOKED') {
    const watermark = 'REVOKED';
    page.drawText(watermark, {
      x: width / 2 - 190,
      y: height / 2 - 70,
      size: 92,
      font: fontBold,
      color: rgb(0.937, 0.267, 0.267),
      opacity: 0.16,
      rotate: degrees(28),
    });
  }

  return pdfDoc.save();
}

/**
 * Resolves a stored local template file_url (/uploads/templates/<file>) safely
 * preventing path traversal outside backend/uploads/templates.
 */
export function resolveTemplateFilePath(fileUrl) {
  return resolveLocalTemplatePath(fileUrl);
}

function hexToRgb(hex, fallback = rgb(0.059, 0.09, 0.165)) {
  const cleaned = String(hex || '').trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return fallback;
  const r = parseInt(cleaned.slice(0, 2), 16) / 255;
  const g = parseInt(cleaned.slice(2, 4), 16) / 255;
  const b = parseInt(cleaned.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

/**
 * Zero-AI high-speed PDF stamping: loads a saved PNG, JPG, or PDF template
 * (from Supabase Storage or local disk), masks & rewrites the Student Name
 * inside its saved bounding box, and stamps the transparent QR code (/v/:code)
 * and compact security code.
 */
export async function generateTemplateStampedPdf(cert, template, templateBytesOverride = null) {
  const templateBytes = templateBytesOverride || (await readTemplateBytes(template.file_url));

  let pdfDoc;
  let page;

  if (template.file_type === 'application/pdf') {
    pdfDoc = await PDFDocument.load(templateBytes, { ignoreEncryption: true });
    const pages = pdfDoc.getPages();
    if (!pages.length) {
      throw new Error('Template PDF has no pages.');
    }
    page = pages[0];
  } else {
    pdfDoc = await PDFDocument.create();
    const embeddedImage =
      template.file_type === 'image/png'
        ? await pdfDoc.embedPng(templateBytes)
        : await pdfDoc.embedJpg(templateBytes);

    const imgW = embeddedImage.width;
    const imgH = embeddedImage.height;
    const isLandscape = imgW >= imgH;
    // Scale cleanly to A4-equivalent print width while preserving exact aspect ratio
    const targetW = isLandscape ? 841.89 : 595.28;
    const targetH = targetW * (imgH / imgW);

    page = pdfDoc.addPage([targetW, targetH]);
    page.drawImage(embeddedImage, {
      x: 0,
      y: 0,
      width: targetW,
      height: targetH,
    });
  }

  pdfDoc.setTitle(`Centrify Certificate - ${safeText(cert.verification_code)}`);
  pdfDoc.setAuthor('Dayalbagh Educational Institute (DEI)');
  pdfDoc.setCreator('Centrify Secure Credential Verification System');

  const { width: pageW, height: pageH } = page.getSize();
  const fontMono = await pdfDoc.embedFont(StandardFonts.CourierBold);
  const fontSerifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const coords = percentageBoxesToPdfPoints(
    pageW,
    pageH,
    template.qr_box || { x: 80, y: 68, width: 12, height: 17 },
    template.code_box || { x: 79, y: 86, fontSize: 9 }
  );

  // Rewrite Student Name inside saved bounding box (optionally masking old placeholder text)
  const studentNameBox = template.text_boxes?.student_name;
  if (studentNameBox?.enabled && cert.student_name) {
    const label = safeText(cert.student_name);
    const hasBoxDims = Number(studentNameBox.width) > 0 && Number(studentNameBox.height) > 0;
    const boxW = hasBoxDims ? (studentNameBox.width / 100) * pageW : pageW * 0.5;
    const boxH = hasBoxDims ? (studentNameBox.height / 100) * pageH : 44;
    const boxX = hasBoxDims
      ? (studentNameBox.x / 100) * pageW
      : (studentNameBox.x / 100) * pageW - boxW / 2;
    const boxTopY = pageH - (studentNameBox.y / 100) * pageH;
    const boxBottomY = boxTopY - boxH;

    // Mask out the original placeholder name on the uploaded template
    if (studentNameBox.coverPlaceholder !== false) {
      page.drawRectangle({
        x: Math.max(0, boxX),
        y: Math.max(0, boxBottomY),
        width: Math.min(pageW - Math.max(0, boxX), boxW),
        height: Math.min(pageH - Math.max(0, boxBottomY), boxH),
        color: hexToRgb(studentNameBox.maskBg || '#FFFFFF', rgb(1, 1, 1)),
      });
    }

    // Auto-scale font down slightly if a student's name is wider than the box
    let size = Number(studentNameBox.fontSize) || 28;
    const maxAllowedW = Math.max(40, boxW - 6);
    while (size > 10 && fontSerifBold.widthOfTextAtSize(label, size) > maxAllowedW) {
      size -= 1;
    }

    const textW = fontSerifBold.widthOfTextAtSize(label, size);
    let drawX = boxX + (boxW - textW) / 2;
    if (studentNameBox.align === 'left') drawX = boxX + 4;
    else if (studentNameBox.align === 'right') drawX = boxX + boxW - textW - 4;

    // Vertically center baseline inside the box
    const drawY = boxBottomY + (boxH - size * 0.72) / 2;

    page.drawText(label, {
      x: Math.max(4, drawX),
      y: Math.max(4, drawY),
      size,
      font: fontSerifBold,
      color: hexToRgb(studentNameBox.color || '#0F172A'),
    });
  }

  // Stamp transparent QR code directly onto the template background
  const qrBuffer = await generateQRCodePngBuffer(cert.verification_code, 300, { transparent: true });
  const qrImage = await pdfDoc.embedPng(qrBuffer);

  page.drawImage(qrImage, {
    x: coords.qr.x,
    y: coords.qr.y,
    width: coords.qr.width,
    height: coords.qr.height,
  });

  // Stamp verification/security code directly onto the template (no background fill)
  const codeText = safeText(cert.verification_code);
  const codeFontSize = coords.code.fontSize;

  page.drawText(codeText, {
    x: coords.code.x,
    y: coords.code.y,
    size: codeFontSize,
    font: fontMono,
    color: rgb(0.059, 0.09, 0.165),
  });

  // Diagonal watermark if certificate has been revoked
  if (cert.status === 'REVOKED') {
    page.drawText('REVOKED', {
      x: pageW / 2 - pageW * 0.23,
      y: pageH / 2 - pageH * 0.1,
      size: Math.min(96, pageW * 0.11),
      font: fontBold,
      color: rgb(0.937, 0.267, 0.267),
      opacity: 0.18,
      rotate: degrees(28),
    });
  }

  return pdfDoc.save();
}
