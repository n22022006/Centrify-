import { GoogleGenAI } from '@google/genai';

/**
 * Default resilient Gemini model fallback chain (ordered primary -> fallback).
 * Override anytime via comma-separated GEMINI_MODELS in backend/.env.
 */
const DEFAULT_FALLBACK_CHAIN = [
  'gemini-2.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.5-flash',
  'gemini-flash-latest',
];

const PER_MODEL_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 15000;

// In-memory circuit breaker: modelName -> { until: epochMs, reason: string, status: number|null }
const modelCooldowns = new Map();

export function isGeminiConfigured() {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim() && !key.includes('your-gemini-api-key'));
}

export function getGeminiModelChain() {
  const fromList = String(process.env.GEMINI_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  if (fromList.length > 0) {
    return [...new Set(fromList)];
  }

  const singleOverride = String(process.env.GEMINI_MODEL || '').trim();
  if (singleOverride) {
    return [...new Set([singleOverride, ...DEFAULT_FALLBACK_CHAIN])];
  }

  return [...DEFAULT_FALLBACK_CHAIN];
}

export function getGeminiHealthSnapshot() {
  const chain = getGeminiModelChain();
  const now = Date.now();
  const activeCooldowns = {};

  for (const model of chain) {
    const entry = modelCooldowns.get(model);
    if (entry && entry.until > now) {
      activeCooldowns[model] = {
        retry_in_seconds: Math.ceil((entry.until - now) / 1000),
        status: entry.status,
        reason: entry.reason,
      };
    } else if (entry) {
      modelCooldowns.delete(model);
    }
  }

  return {
    configured: isGeminiConfigured(),
    model: chain[0],
    primary_model: chain[0],
    fallback_chain: chain,
    cooldowns: activeCooldowns,
  };
}

function getClient() {
  if (!isGeminiConfigured()) {
    const err = new Error(
      'Gemini API key is not configured. Set GEMINI_API_KEY in backend/.env to enable AI features.'
    );
    err.statusCode = 503;
    err.code = 'GEMINI_NOT_CONFIGURED';
    throw err;
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

function cooldownMsForError(err) {
  const status = Number(err?.status || err?.statusCode || 0);
  const msg = String(err?.message || '').toLowerCase();

  if (status === 404 || msg.includes('not found') || msg.includes('no longer available')) {
    return 10 * 60 * 1000; // 10 min for deprecated/missing model
  }
  if (status === 429 || msg.includes('quota') || msg.includes('rate limit') || msg.includes('resource_exhausted')) {
    return 60 * 1000; // 60s for rate limit / quota hit
  }
  if (status >= 500 || msg.includes('timeout') || msg.includes('overloaded') || msg.includes('unavailable')) {
    return 30 * 1000; // 30s for transient server outage or timeout
  }
  return 15 * 1000;
}

function withTimeout(promise, ms, model) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Model ${model} timed out after ${ms}ms`);
      err.code = 'GEMINI_TIMEOUT';
      err.status = 504;
      reject(err);
    }, ms);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

/**
 * Executes a Gemini generateContent call with automatic multi-model fallback,
 * per-attempt timeout, and an in-memory circuit-breaker cooldown map so
 * rate-limited or degraded models are skipped immediately on subsequent requests.
 *
 * Accepts an optional `customRunner` for unit testing without live API calls.
 */
export async function generateWithFallback({
  contents,
  config = {},
  label = 'ai_request',
  models = getGeminiModelChain(),
  timeoutMs = PER_MODEL_TIMEOUT_MS,
  customRunner = null,
}) {
  const ai = customRunner ? null : getClient();
  const now = Date.now();

  let candidates = models.filter((model) => {
    const entry = modelCooldowns.get(model);
    return !entry || entry.until <= now;
  });

  // If every model is currently cooling down, clear cooldowns and probe all again
  if (candidates.length === 0) {
    for (const model of models) modelCooldowns.delete(model);
    candidates = [...models];
  }

  const attempts = [];

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    const started = Date.now();

    try {
      const invokeModel = (cfg) =>
        customRunner
          ? customRunner({ model, contents, config: cfg })
          : ai.models.generateContent({ model, contents, config: cfg });

      let response;
      try {
        response = await withTimeout(invokeModel(config), timeoutMs, model);
      } catch (innerErr) {
        const innerStatus = Number(innerErr?.status || innerErr?.statusCode || 0);
        const innerMsg = String(innerErr?.message || '').toLowerCase();
        // Some Gemini Lite/alias models reject thinkingConfig with 400 INVALID_ARGUMENT:
        // retry immediately without thinkingConfig on the same model before cooling down.
        if (
          config?.thinkingConfig &&
          (innerStatus === 400 || innerMsg.includes('invalid argument'))
        ) {
          const { thinkingConfig: _drop, ...fallbackConfig } = config;
          response = await withTimeout(invokeModel(fallbackConfig), timeoutMs, model);
        } else {
          throw innerErr;
        }
      }

      if (!response || !response.text || !String(response.text).trim()) {
        throw new Error(`Model ${model} returned an empty response.`);
      }

      // Healthy response clears any prior cooldown
      modelCooldowns.delete(model);
      attempts.push({ model, ok: true, latency_ms: Date.now() - started });

      const fellBack = i > 0 || model !== models[0];
      if (fellBack) {
        console.warn(
          `[gemini:${label}] Served via fallback model "${model}" after ${attempts.length - 1} failed attempt(s).`
        );
      }

      return {
        response,
        model,
        fell_back: fellBack,
        attempts,
      };
    } catch (err) {
      const status = Number(err?.status || err?.statusCode || 0) || null;
      const msg = String(err?.message || 'Unknown error');
      const cooldown = cooldownMsForError(err);

      // Don't cool down auth/key-invalid errors across every model—abort early on 401/403 API key errors
      if (status === 401 || msg.toLowerCase().includes('api key not valid') || msg.toLowerCase().includes('api_key_invalid')) {
        const authErr = new Error('Invalid GEMINI_API_KEY configured in backend/.env.');
        authErr.statusCode = 502;
        authErr.code = 'GEMINI_INVALID_KEY';
        throw authErr;
      }

      modelCooldowns.set(model, {
        until: Date.now() + cooldown,
        status,
        reason: msg.slice(0, 140),
      });

      attempts.push({
        model,
        ok: false,
        status,
        error: msg.slice(0, 140),
        latency_ms: Date.now() - started,
      });

      console.warn(
        `[gemini:${label}] Model "${model}" failed (${status || err?.code || 'ERR'}): ${msg.slice(0, 140)} — trying next fallback...`
      );
    }
  }

  const summary = attempts.map((a) => `${a.model}: ${a.status || a.error}`).join(' | ');
  const finalErr = new Error(`All Gemini fallback models failed (${summary}).`);
  finalErr.statusCode = 503;
  finalErr.code = 'GEMINI_ALL_MODELS_FAILED';
  finalErr.attempts = attempts;
  throw finalErr;
}

export function extractJson(text) {
  if (!text) throw new Error('Empty response from Gemini API.');
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const cleaned = trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(cleaned);
  }
}

/**
 * Generates formal certificate title, achievement line, institutional citation,
 * and recommended styling preset from a brief natural-language prompt.
 */
export async function generateCertificateDraft({ prompt, department = '' }) {
  const systemInstruction = `You are an academic credential designer for Dayalbagh Educational Institute (DEI), a prestigious Indian Deemed University.
Given a brief event or course prompt, generate formal, dignified, error-free certificate copy and recommend a visual preset.

Return strictly valid JSON with exactly these fields:
{
  "course_or_event": "Formal full name of the course, workshop, symposium, or competition (max 90 chars)",
  "achievement": "Concise formal achievement headline (e.g., First Prize — Best Research Paper, Certificate of Excellence, Certificate of Completion) (max 80 chars)",
  "citation": "Elegant 2-sentence institutional citation suitable for printing beneath the student's name (max 280 chars). Do NOT include a specific student's name or roll number.",
  "template_preset": "One of: classic, modern, heritage, honors",
  "preset_rationale": "One short sentence explaining why this preset fits the event",
  "suggested_issue_date": "Today or sensible YYYY-MM-DD date",
  "tags": ["2 to 4 short descriptors"]
}

Preset guide:
- classic: formal academic degrees, convocations, institutional awards (Navy & Gold)
- modern: hackathons, AI/ML workshops, coding events, tech fests (Indigo & Slate)
- heritage: cultural, sustainability, NSS, community service, DEI founder's day (Emerald & Brass)
- honors: gold medals, top-rank distinctions, research excellence, chancellor awards (Crimson & Gold)`;

  const userMessage = `Department: ${department || 'General'}
Prompt: ${prompt}`;

  const { response, model, fell_back } = await generateWithFallback({
    label: 'generate_certificate',
    contents: userMessage,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      temperature: 0.4,
      thinkingConfig: { thinkingBudget: 0 },
    },
  });

  const parsed = extractJson(response.text);
  const validPresets = ['classic', 'modern', 'heritage', 'honors'];
  return {
    course_or_event: String(parsed.course_or_event || '').trim().slice(0, 140),
    achievement: String(parsed.achievement || '').trim().slice(0, 140),
    citation: String(parsed.citation || '').trim().slice(0, 360),
    template_preset: validPresets.includes(parsed.template_preset)
      ? parsed.template_preset
      : 'classic',
    preset_rationale: String(parsed.preset_rationale || '').trim(),
    suggested_issue_date:
      /^\d{4}-\d{2}-\d{2}$/.test(parsed.suggested_issue_date || '')
        ? parsed.suggested_issue_date
        : new Date().toISOString().slice(0, 10),
    tags: Array.isArray(parsed.tags) ? parsed.tags.slice(0, 4).map(String) : [],
    model,
    fell_back,
  };
}

/**
 * Uses Gemini (with automatic fallback chain) to parse messy/unstructured student lists
 * or irregular CSV text, normalize capitalization & dates to YYYY-MM-DD, map columns to
 * Centrify's schema fields, and highlight anomalies/duplicates before bulk issuing.
 */
export async function cleanupStudentListWithAI({
  rawInput,
  defaultCourse = '',
  defaultAchievement = '',
  defaultIssueDate = '',
}) {
  const systemInstruction = `You are a precision data-cleaning engine for Dayalbagh Educational Institute's Centrify certificate system.
Parse the provided messy CSV, TSV, bullet list, or freeform text containing student award/participation records.

Normalize every record to this exact schema:
- student_name: Proper Title Case, trimmed, extra spaces removed, fix obvious spacing typos (e.g., "rAhUl  sharma" -> "Rahul Sharma")
- roll_no: Uppercase/trimmed with no internal stray spaces (e.g., "220145" or "21CSE042")
- course_or_event: Clean title case; if missing in a row, use the provided defaultCourse
- achievement: Clean formal wording; if missing in a row, use the provided defaultAchievement
- issue_date: Strict ISO format YYYY-MM-DD (convert dates like "12/03/26", "March 5 2026", "5th Jan 2026" to YYYY-MM-DD). If missing, use provided defaultIssueDate or today's date (${new Date().toISOString().slice(0, 10)}).

Also detect:
- Duplicates within the input (same roll_no + course_or_event, or exact same student_name + roll_no). Keep the row in output with is_duplicate: true and a clear note.
- Missing required fields or ambiguous dates.

Return strictly valid JSON:
{
  "summary": "Brief 1-sentence summary of what was cleaned and fixed",
  "column_mapping": { "detected_source_label": "schema_field_name" },
  "cleaned_rows": [
    {
      "row_index": 1,
      "student_name": "",
      "roll_no": "",
      "course_or_event": "",
      "achievement": "",
      "issue_date": "YYYY-MM-DD",
      "is_duplicate": false,
      "issues": ["list of warnings or fixes applied, empty if clean"]
    }
  ],
  "notes": ["any global notes or skipped garbage lines"]
}`;

  const userMessage = `Defaults (use only when a row omits the field):
- defaultCourse: ${defaultCourse || '(none)'}
- defaultAchievement: ${defaultAchievement || '(none)'}
- defaultIssueDate: ${defaultIssueDate || new Date().toISOString().slice(0, 10)}

Raw Input:
${String(rawInput).slice(0, 60000)}`;

  const { response, model, fell_back } = await generateWithFallback({
    label: 'cleanup_csv',
    contents: userMessage,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      temperature: 0.1,
      thinkingConfig: { thinkingBudget: 0 },
    },
  });

  const parsed = extractJson(response.text);
  const rows = Array.isArray(parsed.cleaned_rows) ? parsed.cleaned_rows : [];

  // Deterministic duplicate check on top of Gemini's output
  const seenKeys = new Map();
  const normalizedRows = rows.map((row, idx) => {
    const cleanName = String(row.student_name || '').trim();
    const cleanRoll = String(row.roll_no || '').trim().toUpperCase();
    const cleanCourse = String(row.course_or_event || defaultCourse || '').trim();
    const cleanAchievement = String(row.achievement || defaultAchievement || '').trim();
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(row.issue_date || '').trim())
      ? String(row.issue_date).trim()
      : defaultIssueDate || new Date().toISOString().slice(0, 10);

    const issues = Array.isArray(row.issues) ? row.issues.map(String) : [];
    const dedupeKey = `${cleanRoll.toLowerCase()}::${cleanCourse.toLowerCase()}`;
    let isDuplicate = Boolean(row.is_duplicate);

    if (cleanRoll && cleanCourse) {
      if (seenKeys.has(dedupeKey)) {
        isDuplicate = true;
        if (!issues.some((i) => i.toLowerCase().includes('duplicate'))) {
          issues.push(`Duplicate of row #${seenKeys.get(dedupeKey)}`);
        }
      } else {
        seenKeys.set(dedupeKey, idx + 1);
      }
    }

    if (!cleanName) issues.push('Missing student name');
    if (!cleanRoll) issues.push('Missing roll number');
    if (!cleanCourse) issues.push('Missing course/event');
    if (!cleanAchievement) issues.push('Missing achievement');

    return {
      row_index: idx + 1,
      student_name: cleanName,
      roll_no: cleanRoll,
      course_or_event: cleanCourse,
      achievement: cleanAchievement,
      issue_date: cleanDate,
      is_duplicate: isDuplicate,
      issues,
    };
  });

  return {
    summary: String(parsed.summary || `Cleaned ${normalizedRows.length} student records.`),
    column_mapping: parsed.column_mapping && typeof parsed.column_mapping === 'object' ? parsed.column_mapping : {},
    cleaned_rows: normalizedRows,
    notes: Array.isArray(parsed.notes) ? parsed.notes.map(String) : [],
    duplicate_count: normalizedRows.filter((r) => r.is_duplicate).length,
    model,
    fell_back,
  };
}

/**
 * Helper for tests to reset in-memory cooldown state cleanly.
 */
export function _resetGeminiCooldowns() {
  modelCooldowns.clear();
}
