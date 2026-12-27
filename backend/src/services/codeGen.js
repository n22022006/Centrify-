import crypto from 'crypto';

/**
 * 31-character clean alphabet excluding ambiguous look-alike characters:
 * Excluded: 0, O, 1, I, L
 * Included: 2-9 (8 chars) + A-Z minus I, L, O (23 chars) = 31 characters
 */
export const CLEAN_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

if (CLEAN_ALPHABET.length !== 31) {
  throw new Error(`CLEAN_ALPHABET must have length 31, got ${CLEAN_ALPHABET.length}`);
}

const CODE_LENGTH = 6;
const SHORT_CODE_REGEX = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/;
const LEGACY_CODE_REGEX = /^CENT-\d{4}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/;

/**
 * Generates a compact 6-character security code (e.g. X8K9M2)
 * using cryptographically secure uniform sampling (crypto.randomInt).
 * 31^6 = 887,503,681 unique combinations.
 */
export function generateVerificationCode(_year = new Date().getFullYear()) {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CLEAN_ALPHABET[crypto.randomInt(0, CLEAN_ALPHABET.length)];
  }
  return code;
}

/**
 * Normalizes user-entered or scanned verification codes.
 */
export function normalizeCode(rawCode = '') {
  return String(rawCode).trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Validates that a normalized code matches either the compact 6-character
 * format (XXXXXX) or the legacy CENT-YYYY-XXXXXX format using the 31-char alphabet.
 */
export function isValidCodeFormat(code) {
  const normalized = normalizeCode(code);
  return SHORT_CODE_REGEX.test(normalized) || LEGACY_CODE_REGEX.test(normalized);
}

/**
 * Builds the compact public QR verification URL.
 */
export function buildVerifyUrl(verificationCode) {
  const baseUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
  return `${baseUrl}/v/${encodeURIComponent(verificationCode)}`;
}

/**
 * Generates a batch of unique verification codes, avoiding collisions
 * against an optional Set of already-used codes.
 */
export function generateUniqueCodes(count, existingCodes = new Set(), year = new Date().getFullYear()) {
  const generated = [];
  const used = new Set(existingCodes);
  let attempts = 0;
  const maxAttempts = count * 10 + 100;

  while (generated.length < count) {
    if (++attempts > maxAttempts) {
      throw new Error('Failed to generate unique verification codes without collision.');
    }
    const code = generateVerificationCode(year);
    if (!used.has(code)) {
      used.add(code);
      generated.push(code);
    }
  }
  return generated;
}
