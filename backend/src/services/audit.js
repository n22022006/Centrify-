import { supabaseAdmin } from '../config/supabase.js';

/**
 * Records an immutable action entry into audit_logs.
 * Fails loudly in server logs without crashing the primary completed action
 * if audit insertion encounters a transient error.
 */
export async function logAudit({ actorId, action, targetRef, details = {} }) {
  if (!supabaseAdmin) return null;
  try {
    const { data, error } = await supabaseAdmin
      .from('audit_logs')
      .insert({
        actor_id: actorId,
        action,
        target_ref: String(targetRef || 'system'),
        details,
      })
      .select('id, created_at')
      .single();

    if (error) {
      console.error('[audit] Failed to insert audit log:', error.message, { action, targetRef });
      return null;
    }
    return data;
  } catch (err) {
    console.error('[audit] Unexpected error writing audit log:', err.message);
    return null;
  }
}
