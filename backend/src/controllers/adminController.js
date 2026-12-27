import {
  supabaseAdmin,
  requireSupabase,
  normalizeLoginId,
  toAuthEmail,
} from '../config/supabase.js';
import { logAudit } from '../services/audit.js';
import {
  encryptPassword,
  decryptPassword,
  generateStaffPassword,
} from '../services/credentialVault.js';

function isMissingColumnError(error) {
  if (!error) return false;
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    String(error.message || '').toLowerCase().includes('initial_password_enc')
  );
}

/**
 * GET /api/admin/stats
 * Institution-wide metrics across every department.
 */
export async function getAdminStats(req, res) {
  if (!requireSupabase(res)) return;

  try {
    const [
      totalCerts,
      activeCerts,
      revokedCerts,
      totalGenerals,
      activeGenerals,
      recentLogs,
      deptCerts,
    ] = await Promise.all([
      supabaseAdmin.from('certificates').select('id', { count: 'exact', head: true }),
      supabaseAdmin.from('certificates').select('id', { count: 'exact', head: true }).eq('status', 'ACTIVE'),
      supabaseAdmin.from('certificates').select('id', { count: 'exact', head: true }).eq('status', 'REVOKED'),
      supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'general'),
      supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'general').eq('is_active', true),
      supabaseAdmin
        .from('audit_logs')
        .select('id, action, target_ref, details, created_at, actor:profiles!actor_id(full_name, department, login_id)')
        .order('created_at', { ascending: false })
        .limit(8),
      supabaseAdmin
        .from('certificates')
        .select('status, issuer:profiles!issued_by(department)'),
    ]);

    const departmentMap = {};
    for (const row of deptCerts.data || []) {
      const dept = row.issuer?.department || 'Unassigned';
      if (!departmentMap[dept]) {
        departmentMap[dept] = { department: dept, total: 0, active: 0, revoked: 0 };
      }
      departmentMap[dept].total += 1;
      if (row.status === 'ACTIVE') departmentMap[dept].active += 1;
      if (row.status === 'REVOKED') departmentMap[dept].revoked += 1;
    }

    const departments = Object.values(departmentMap).sort((a, b) => b.total - a.total);

    return res.json({
      stats: {
        total_certificates: totalCerts.count || 0,
        active_certificates: activeCerts.count || 0,
        revoked_certificates: revokedCerts.count || 0,
        total_generals: totalGenerals.count || 0,
        active_generals: activeGenerals.count || 0,
      },
      departments,
      recent_audit_logs: recentLogs.data || [],
    });
  } catch (err) {
    console.error('[getAdminStats]', err.message);
    return res.status(500).json({ error: 'Failed to load admin overview.' });
  }
}

/**
 * GET /api/admin/generals
 * Lists all General staff accounts along with certificate counts issued.
 */
export async function listGenerals(req, res) {
  if (!requireSupabase(res)) return;

  try {
    let generalsRes = await supabaseAdmin
      .from('profiles')
      .select('id, login_id, full_name, department, role, is_active, created_by, created_at, initial_password_enc')
      .eq('role', 'general')
      .order('created_at', { ascending: false });

    // Graceful fallback if optional initial_password_enc column hasn't been added yet
    if (isMissingColumnError(generalsRes.error)) {
      generalsRes = await supabaseAdmin
        .from('profiles')
        .select('id, login_id, full_name, department, role, is_active, created_by, created_at')
        .eq('role', 'general')
        .order('created_at', { ascending: false });
    }

    const [{ data: generals, error }, { data: certCounts }] = await Promise.all([
      Promise.resolve(generalsRes),
      supabaseAdmin.from('certificates').select('issued_by, status'),
    ]);

    if (error) throw error;

    const countMap = {};
    for (const c of certCounts || []) {
      if (!countMap[c.issued_by]) {
        countMap[c.issued_by] = { total: 0, active: 0, revoked: 0 };
      }
      countMap[c.issued_by].total += 1;
      if (c.status === 'ACTIVE') countMap[c.issued_by].active += 1;
      if (c.status === 'REVOKED') countMap[c.issued_by].revoked += 1;
    }

    return res.json({
      generals: (generals || []).map(({ initial_password_enc, ...g }) => ({
        ...g,
        assigned_password: decryptPassword(initial_password_enc),
        certificate_stats: countMap[g.id] || { total: 0, active: 0, revoked: 0 },
      })),
    });
  } catch (err) {
    console.error('[listGenerals]', err.message);
    return res.status(500).json({ error: 'Failed to load General accounts.' });
  }
}

/**
 * POST /api/admin/generals
 * Provisions a closed General staff account via supabase.auth.admin.createUser(...)
 */
export async function createGeneral(req, res) {
  if (!requireSupabase(res)) return;

  const full_name = String(req.body.full_name || '').trim();
  const department = String(req.body.department || '').trim();
  const login_id = normalizeLoginId(req.body.login_id || '');
  const authEmail = toAuthEmail(login_id);
  const password = String(req.body.password || '');

  if (!full_name || !department || !login_id || !password) {
    return res.status(400).json({
      error: 'Full name, department, login ID (or email), and password are required.',
    });
  }

  if (login_id.includes('@')) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login_id)) {
      return res.status(400).json({
        error: 'If using an email address, enter a valid email (e.g., faculty.cs@dei.ac.in).',
      });
    }
  } else if (!/^[a-z0-9._-]{3,40}$/.test(login_id)) {
    return res.status(400).json({
      error: 'Simple Login ID must be 3-40 characters using letters, numbers, dots, underscores, or hyphens.',
    });
  }

  if (password.length < 8) {
    return res.status(400).json({
      error: 'Password must be at least 8 characters long.',
    });
  }

  let createdAuthUserId = null;

  try {
    // Provision closed account via Supabase Service Role Admin API
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: authEmail,
      password,
      email_confirm: true,
      user_metadata: {
        full_name,
        department,
        role: 'general',
        login_id,
      },
    });

    if (authError) {
      const msg = authError.message || 'Could not create auth user.';
      const status = msg.toLowerCase().includes('already') ? 409 : 400;
      return res.status(status).json({ error: msg });
    }

    createdAuthUserId = authData.user.id;

    const encryptedPw = encryptPassword(password);
    let profileRes = await supabaseAdmin
      .from('profiles')
      .insert({
        id: createdAuthUserId,
        login_id,
        full_name,
        department,
        role: 'general',
        is_active: true,
        created_by: req.profile.id,
        initial_password_enc: encryptedPw,
      })
      .select('id, login_id, full_name, department, role, is_active, created_by, created_at')
      .single();

    // Backward-compatible retry if optional initial_password_enc column isn't added yet
    if (isMissingColumnError(profileRes.error)) {
      profileRes = await supabaseAdmin
        .from('profiles')
        .insert({
          id: createdAuthUserId,
          login_id,
          full_name,
          department,
          role: 'general',
          is_active: true,
          created_by: req.profile.id,
        })
        .select('id, login_id, full_name, department, role, is_active, created_by, created_at')
        .single();
    }

    const { data: profile, error: profileError } = profileRes;

    if (profileError) {
      // Roll back auth user to avoid orphaned accounts
      await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId);
      throw profileError;
    }

    await logAudit({
      actorId: req.profile.id,
      action: 'CREATE_GENERAL',
      targetRef: login_id,
      details: {
        general_id: profile.id,
        full_name,
        department,
      },
    });

    return res.status(201).json({
      general: {
        ...profile,
        assigned_password: password,
        certificate_stats: { total: 0, active: 0, revoked: 0 },
      },
    });
  } catch (err) {
    console.error('[createGeneral]', err.message);
    return res.status(500).json({ error: 'Failed to create General account.' });
  }
}

/**
 * PATCH /api/admin/generals/:id/status
 * Immediately enables or disables a General account.
 */
export async function toggleGeneralStatus(req, res) {
  if (!requireSupabase(res)) return;

  const targetId = req.params.id;
  if (typeof req.body.is_active !== 'boolean') {
    return res.status(400).json({ error: 'is_active boolean field is required.' });
  }

  try {
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('profiles')
      .select('id, login_id, full_name, department, role, is_active')
      .eq('id', targetId)
      .single();

    if (fetchError || !existing) {
      return res.status(404).json({ error: 'General account not found.' });
    }

    if (existing.role !== 'general') {
      return res.status(400).json({ error: 'Cannot toggle status of an Administrator account.' });
    }

    const { data: updated, error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({ is_active: req.body.is_active })
      .eq('id', targetId)
      .select('id, login_id, full_name, department, role, is_active, created_at')
      .single();

    if (updateError) throw updateError;

    await logAudit({
      actorId: req.profile.id,
      action: 'DISABLE_GENERAL',
      targetRef: existing.login_id,
      details: {
        general_id: existing.id,
        full_name: existing.full_name,
        department: existing.department,
        previous_active: existing.is_active,
        new_active: req.body.is_active,
        event: req.body.is_active ? 'RE_ENABLED' : 'DISABLED',
      },
    });

    return res.json({ general: updated });
  } catch (err) {
    console.error('[toggleGeneralStatus]', err.message);
    return res.status(500).json({ error: 'Failed to update account status.' });
  }
}

/**
 * POST /api/admin/generals/:id/reset-password
 * Resets a General account's password in Supabase Auth and stores the encrypted
 * copy so the Administrator can view/copy it in the Manage Generals table.
 */
export async function resetGeneralPassword(req, res) {
  if (!requireSupabase(res)) return;

  const targetId = req.params.id;
  const newPassword = String(req.body?.password || '').trim() || generateStaffPassword(12);

  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
  }

  try {
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('profiles')
      .select('id, login_id, full_name, department, role')
      .eq('id', targetId)
      .single();

    if (fetchError || !existing) {
      return res.status(404).json({ error: 'General account not found.' });
    }
    if (existing.role !== 'general') {
      return res.status(400).json({ error: 'Cannot reset an Administrator password here.' });
    }

    const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(targetId, {
      password: newPassword,
    });
    if (authError) throw authError;

    // Store encrypted copy on profiles if column exists
    const encryptedPw = encryptPassword(newPassword);
    const { error: saveErr } = await supabaseAdmin
      .from('profiles')
      .update({ initial_password_enc: encryptedPw })
      .eq('id', targetId);

    if (saveErr && !isMissingColumnError(saveErr)) {
      console.warn('[resetGeneralPassword] Could not store encrypted password copy:', saveErr.message);
    }

    await logAudit({
      actorId: req.profile.id,
      action: 'CREATE_GENERAL',
      targetRef: existing.login_id,
      details: {
        event: 'PASSWORD_RESET',
        general_id: existing.id,
        full_name: existing.full_name,
        department: existing.department,
      },
    });

    return res.json({
      id: existing.id,
      login_id: existing.login_id,
      assigned_password: newPassword,
      persisted: !saveErr,
    });
  } catch (err) {
    console.error('[resetGeneralPassword]', err.message);
    return res.status(500).json({ error: 'Failed to reset password.' });
  }
}

/**
 * GET /api/admin/certificates
 * View and filter ALL certificates across every department.
 */
export async function listAllCertificates(req, res) {
  if (!requireSupabase(res)) return;

  const search = String(req.query.search || '').trim();
  const status = String(req.query.status || '').trim().toUpperCase();
  const department = String(req.query.department || '').trim();
  const issuedBy = String(req.query.issued_by || '').trim();
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const offset = Math.max(0, Number(req.query.offset) || 0);

  try {
    // Resolve department filter to matching profile IDs if specified
    let allowedIssuerIds = null;
    if (department) {
      const { data: deptProfiles } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .eq('department', department);
      allowedIssuerIds = (deptProfiles || []).map((p) => p.id);
      if (allowedIssuerIds.length === 0) {
        return res.json({ certificates: [], total: 0, departments: [], limit, offset });
      }
    }

    let query = supabaseAdmin
      .from('certificates')
      .select(`
        *,
        issuer:profiles!issued_by (
          full_name,
          department,
          login_id
        )
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (status === 'ACTIVE' || status === 'REVOKED') {
      query = query.eq('status', status);
    }

    if (issuedBy) {
      query = query.eq('issued_by', issuedBy);
    }

    if (allowedIssuerIds) {
      query = query.in('issued_by', allowedIssuerIds);
    }

    if (search) {
      const safeSearch = search.replace(/[%_,()]/g, '');
      query = query.or(
        `student_name.ilike.%${safeSearch}%,roll_no.ilike.%${safeSearch}%,verification_code.ilike.%${safeSearch}%,course_or_event.ilike.%${safeSearch}%`
      );
    }

    const [{ data, error, count }, { data: allDepts }] = await Promise.all([
      query,
      supabaseAdmin.from('profiles').select('department').order('department'),
    ]);

    if (error) throw error;

    const departments = [...new Set((allDepts || []).map((d) => d.department).filter(Boolean))];

    return res.json({
      certificates: (data || []).map((c) => ({
        ...c,
        department: c.issuer?.department || 'Unknown',
        issued_by_name: c.issuer?.full_name || 'Unknown',
        issued_by_login: c.issuer?.login_id || '',
      })),
      total: count || 0,
      departments,
      limit,
      offset,
    });
  } catch (err) {
    console.error('[listAllCertificates]', err.message);
    return res.status(500).json({ error: 'Failed to load certificates.' });
  }
}

/**
 * GET /api/admin/audit-logs
 * Monitor audit_logs showing every action performed by Admins and Generals.
 */
export async function listAuditLogs(req, res) {
  if (!requireSupabase(res)) return;

  const action = String(req.query.action || '').trim().toUpperCase();
  const search = String(req.query.search || '').trim();
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 75));
  const offset = Math.max(0, Number(req.query.offset) || 0);

  const validActions = new Set([
    'CREATE_GENERAL',
    'ISSUE_CERT',
    'BULK_UPLOAD',
    'REVOKE_CERT',
    'DISABLE_GENERAL',
  ]);

  try {
    let query = supabaseAdmin
      .from('audit_logs')
      .select(`
        id,
        actor_id,
        action,
        target_ref,
        details,
        created_at,
        actor:profiles!actor_id (
          full_name,
          login_id,
          department,
          role
        )
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (validActions.has(action)) {
      query = query.eq('action', action);
    }

    if (search) {
      const safeSearch = search.replace(/[%_,()]/g, '');
      query = query.ilike('target_ref', `%${safeSearch}%`);
    }

    const { data, error, count } = await query;
    if (error) throw error;

    return res.json({
      logs: data || [],
      total: count || 0,
      limit,
      offset,
    });
  } catch (err) {
    console.error('[listAuditLogs]', err.message);
    return res.status(500).json({ error: 'Failed to load audit logs.' });
  }
}

/**
 * DELETE /api/admin/certificates/:id
 * Permanently deletes any certificate across every department.
 * Strictly restricted to Administrator role only (enforced by requireRole('admin')).
 */
export async function deleteCertificate(req, res) {
  if (!requireSupabase(res)) return;

  const certId = req.params.id;

  try {
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('certificates')
      .select('id, verification_code, student_name, roll_no, course_or_event, status, issued_by')
      .eq('id', certId)
      .single();

    if (fetchError || !existing) {
      return res.status(404).json({ error: 'Certificate not found.' });
    }

    const { error: deleteError } = await supabaseAdmin
      .from('certificates')
      .delete()
      .eq('id', certId);

    if (deleteError) throw deleteError;

    // Record permanent deletion in audit_logs (uses allowed CHECK action with explicit ADMIN_DELETED event)
    await logAudit({
      actorId: req.profile.id,
      action: 'REVOKE_CERT',
      targetRef: existing.verification_code,
      details: {
        event: 'ADMIN_DELETED',
        permanent: true,
        student_name: existing.student_name,
        roll_no: existing.roll_no,
        course_or_event: existing.course_or_event,
        previous_status: existing.status,
        issued_by: existing.issued_by,
      },
    });

    return res.json({
      deleted: true,
      id: existing.id,
      verification_code: existing.verification_code,
    });
  } catch (err) {
    console.error('[deleteCertificate]', err.message);
    return res.status(500).json({ error: 'Failed to delete certificate.' });
  }
}
