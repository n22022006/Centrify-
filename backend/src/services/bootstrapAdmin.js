import { supabaseAdmin, isSupabaseConfigured, normalizeLoginId, toAuthEmail } from '../config/supabase.js';

async function findAuthUserByEmail(email) {
  let page = 1;
  const perPage = 200;

  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const users = data?.users || [];
    const match = users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (match) return match;
    if (users.length < perPage) return null;
    page += 1;
  }
}

/**
 * Idempotently creates or syncs an Administrator account in Supabase Auth + public.profiles.
 * Avoids manually creating Auth users and copy-pasting UUIDs into SQL Editor.
 */
export async function ensureAdminAccount({
  loginId,
  password,
  fullName = 'DEI Central Administrator',
  department = 'Examination & Central Records',
}) {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured in backend/.env.');
  }

  const normalizedLoginId = normalizeLoginId(loginId);
  const authEmail = toAuthEmail(normalizedLoginId);

  if (!normalizedLoginId || !password) {
    throw new Error('Both ADMIN_EMAIL (or login ID) and ADMIN_PASSWORD are required.');
  }

  if (password.length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters long.');
  }

  let authUser = null;
  let created = false;

  const { data: createdData, error: createError } = await supabaseAdmin.auth.admin.createUser({
    email: authEmail,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      department,
      role: 'admin',
    },
  });

  if (!createError && createdData?.user) {
    authUser = createdData.user;
    created = true;
  } else if (createError?.message?.toLowerCase().includes('already')) {
    authUser = await findAuthUserByEmail(authEmail);
    if (!authUser) {
      throw new Error(`Auth user "${authEmail}" exists but could not be retrieved.`);
    }
  } else {
    throw createError || new Error('Failed to create admin auth user.');
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .upsert(
      {
        id: authUser.id,
        login_id: normalizedLoginId,
        full_name: fullName,
        department,
        role: 'admin',
        is_active: true,
      },
      { onConflict: 'id' }
    )
    .select('id, login_id, full_name, department, role, is_active')
    .single();

  if (profileError) {
    throw profileError;
  }

  return { profile, created, authEmail };
}

/**
 * Automatically bootstraps the admin account on server startup if
 * ADMIN_EMAIL and ADMIN_PASSWORD are set in backend/.env.
 */
export async function bootstrapAdminFromEnv() {
  const loginId = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!isSupabaseConfigured() || !loginId || !password) {
    return null;
  }

  if (password.includes('change-this')) {
    return null;
  }

  try {
    const result = await ensureAdminAccount({
      loginId,
      password,
      fullName: process.env.ADMIN_FULL_NAME || 'DEI Central Administrator',
      department: process.env.ADMIN_DEPARTMENT || 'Examination & Central Records',
    });
    console.log(
      `  Admin bootstrap: ${result.created ? 'CREATED' : 'READY'} (${result.profile.login_id})`
    );
    return result;
  } catch (err) {
    console.error('  Admin bootstrap failed:', err.message);
    return null;
  }
}
