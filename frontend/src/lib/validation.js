export const CLEAN_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_REGEX = /^(?:[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}|CENT-\d{4}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6})$/;

export function normalizeCodeInput(value = '') {
  return String(value).trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Extracts a Centrify verification code from either a raw code string
 * (e.g. "X8K9M2" or legacy "CENT-2026-X8K9M2") or a scanned QR URL.
 */
export function extractCodeFromScanOrInput(raw = '') {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';

  // Match /v/<code> inside a URL
  const urlMatch = trimmed.match(/\/v\/([A-Za-z0-9-]+)/i);
  if (urlMatch) {
    return normalizeCodeInput(decodeURIComponent(urlMatch[1]));
  }

  // Match legacy code pattern inside arbitrary text
  const legacyMatch = trimmed.match(/CENT-\d{4}-[A-Za-z0-9]{6}/i);
  if (legacyMatch) {
    return normalizeCodeInput(legacyMatch[0]);
  }

  // Match compact 6-char code inside arbitrary text
  const shortMatch = trimmed.match(/\b[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}\b/i);
  if (shortMatch) {
    return normalizeCodeInput(shortMatch[0]);
  }

  return normalizeCodeInput(trimmed);
}

export function formatDisplayDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDisplayDateTime(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const TEMPLATE_PRESETS = [
  {
    id: 'classic',
    label: 'DEI Classic',
    subtitle: 'Navy & Gold',
    border: 'border-[#0F172A]',
    accent: 'border-[#B58A2E]',
    headerBg: 'bg-[#0F172A]',
    textPrimary: 'text-[#0F172A]',
    textAccent: 'text-[#B58A2E]',
    badge: 'bg-[#0F172A] text-white',
    swatch: 'from-[#0F172A] to-[#B58A2E]',
  },
  {
    id: 'modern',
    label: 'Modern Indigo',
    subtitle: 'Indigo & Slate',
    border: 'border-[#1E3A8A]',
    accent: 'border-[#2563EB]',
    headerBg: 'bg-[#2563EB]',
    textPrimary: 'text-[#0F172A]',
    textAccent: 'text-[#2563EB]',
    badge: 'bg-[#2563EB] text-white',
    swatch: 'from-[#2563EB] to-[#4F46E5]',
  },
  {
    id: 'heritage',
    label: 'Heritage Emerald',
    subtitle: 'Emerald & Brass',
    border: 'border-[#064E3B]',
    accent: 'border-[#AD8429]',
    headerBg: 'bg-[#064E3B]',
    textPrimary: 'text-[#064E3B]',
    textAccent: 'text-[#10B981]',
    badge: 'bg-[#064E3B] text-white',
    swatch: 'from-[#064E3B] to-[#10B981]',
  },
  {
    id: 'honors',
    label: 'Chancellor Honors',
    subtitle: 'Crimson & Gold',
    border: 'border-[#7F1D1D]',
    accent: 'border-[#B8872B]',
    headerBg: 'bg-[#7F1D1D]',
    textPrimary: 'text-[#7F1D1D]',
    textAccent: 'text-[#B8872B]',
    badge: 'bg-[#7F1D1D] text-white',
    swatch: 'from-[#7F1D1D] to-[#B8872B]',
  },
];
