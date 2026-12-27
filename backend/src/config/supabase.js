import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export function isSupabaseConfigured() {
  return Boolean(
    supabaseUrl &&
    supabaseServiceRoleKey &&
    !supabaseUrl.includes('your-project-id') &&
    !supabaseServiceRoleKey.includes('your-supabase-service-role-key')
  );
}

// Service-role client for trusted server-side operations (closed auth provisioning,
// immediate is_active checks, audit logging, and indexed certificate lookups).
export const supabaseAdmin = isSupabaseConfigured()
  ? createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  : null;

// Optional anon client for credential sign-in verification if needed
export const supabaseAnon =
  supabaseUrl && supabaseAnonKey && !supabaseUrl.includes('your-project-id')
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      })
    : null;

export function requireSupabase(res) {
  if (!supabaseAdmin) {
    res.status(503).json({
      error: 'Database is not configured. Set SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in backend/.env.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return false;
  }
  return true;
}

/**
 * Normalizes a staff login_id so both full emails (admin@dei.ac.in) and
 * simple IDs (admin, cs_faculty) work seamlessly with Supabase Auth.
 */
export function normalizeLoginId(rawId = '') {
  return String(rawId).trim().toLowerCase();
}

export function toAuthEmail(rawId = '') {
  const clean = normalizeLoginId(rawId);
  if (!clean) return '';
  return clean.includes('@') ? clean : `${clean}@centrify.dei.local`;
}
