import {
  supabaseAdmin,
  supabaseAnon,
  requireSupabase,
  normalizeLoginId,
  toAuthEmail,
} from '../config/supabase.js';

/**
 * POST /api/auth/login
 * Backend login endpoint that signs in via Supabase Auth (supporting both emails
 * and simple login IDs), verifies profile & is_active status, and returns tokens + profile.
 */
export async function login(req, res) {
  if (!requireSupabase(res)) return;

  const loginId = normalizeLoginId(req.body.login_id || req.body.email || '');
  const authEmail = toAuthEmail(loginId);
  const password = String(req.body.password || '');

  if (!loginId || !password) {
    return res.status(400).json({ error: 'Login ID (or email) and password are required.' });
  }

  const client = supabaseAnon || supabaseAdmin;
  try {
    const { data, error } = await client.auth.signInWithPassword({
      email: authEmail,
      password,
    });

    if (error || !data?.session || !data?.user) {
      return res.status(401).json({ error: 'Invalid login credentials.' });
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, login_id, full_name, department, role, is_active, created_at')
      .eq('id', data.user.id)
      .single();

    if (profileError || !profile) {
      return res.status(403).json({
        error: 'Account profile is not configured. Please contact the Administrator.',
      });
    }

    if (!profile.is_active) {
      return res.status(403).json({
        error: 'This account has been disabled by the Administrator.',
        code: 'ACCOUNT_DISABLED',
      });
    }

    return res.json({
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at: data.session.expires_at,
      },
      profile,
    });
  } catch (err) {
    console.error('[authController.login]', err.message);
    return res.status(500).json({ error: 'Sign-in failed. Please try again.' });
  }
}

/**
 * GET /api/auth/me
 * Returns the authenticated user's fresh profile (used to hydrate role & active state).
 */
export async function getMe(req, res) {
  return res.json({ profile: req.profile });
}
