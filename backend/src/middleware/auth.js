import { supabaseAdmin, requireSupabase } from '../config/supabase.js';

/**
 * Verifies the Bearer JWT against Supabase Auth and fetches the live profile row
 * on every request so disabling a General account takes effect immediately.
 */
export async function authenticate(req, res, next) {
  if (!requireSupabase(res)) return;

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Missing access token.' });
  }

  try {
    const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token);
    if (userError || !userData?.user) {
      return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, login_id, full_name, department, role, is_active, created_at')
      .eq('id', userData.user.id)
      .single();

    if (profileError || !profile) {
      return res.status(403).json({
        error: 'Account profile not provisioned. Contact the DEI Administrator.',
      });
    }

    if (!profile.is_active) {
      return res.status(403).json({
        error: 'Your account has been disabled by the Administrator.',
        code: 'ACCOUNT_DISABLED',
      });
    }

    req.user = userData.user;
    req.profile = profile;
    next();
  } catch (err) {
    console.error('[auth] Verification error:', err.message);
    return res.status(500).json({ error: 'Authentication check failed.' });
  }
}

/**
 * Restricts route access to specified role(s).
 * Usage: requireRole('admin') or requireRole('admin', 'general')
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.profile) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.profile.role)) {
      return res.status(403).json({
        error: 'You do not have permission to perform this action.',
      });
    }
    next();
  };
}
