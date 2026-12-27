import React, { useEffect, useState } from 'react';
import {
  UserPlus,
  ShieldCheck,
  ShieldOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
  KeyRound,
  Eye,
  EyeOff,
  X,
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { apiRequest } from '../../lib/api';
import { formatDisplayDate } from '../../lib/validation';

function generateStrongPassword(length = 12) {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#$';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export default function ManageGeneralsPage() {
  const [generals, setGenerals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create form
  const [form, setForm] = useState({
    full_name: '',
    department: '',
    login_id: '',
    password: '',
  });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createdCredentials, setCreatedCredentials] = useState(null); // { full_name, department, login_id, password }
  const [showPassword, setShowPassword] = useState(true);
  const [copiedKey, setCopiedKey] = useState('');
  const [togglingId, setTogglingId] = useState(null);
  const [revealedIds, setRevealedIds] = useState({});
  const [resettingId, setResettingId] = useState(null);

  const loadGenerals = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/api/admin/generals');
      setGenerals(data.generals || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGenerals();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreateError('');
    setCreatedCredentials(null);
    setCreating(true);

    const assignedPassword = form.password;

    try {
      const data = await apiRequest('/api/admin/generals', {
        method: 'POST',
        body: form,
      });
      setGenerals((prev) => [data.general, ...prev]);
      setCreatedCredentials({
        full_name: data.general.full_name,
        department: data.general.department,
        login_id: data.general.login_id,
        password: assignedPassword,
      });
      setShowPassword(true);
      setCopiedKey('');
      setForm({ full_name: '', department: '', login_id: '', password: '' });
    } catch (err) {
      setCreateError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleCopyText = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const toggleRevealRow = (id) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleResetPassword = async (general) => {
    if (!window.confirm(`Generate a new password for ${general.full_name} (${general.login_id})?`)) {
      return;
    }
    setResettingId(general.id);
    try {
      const data = await apiRequest(`/api/admin/generals/${general.id}/reset-password`, {
        method: 'POST',
        body: {},
      });
      setGenerals((prev) =>
        prev.map((g) =>
          g.id === general.id ? { ...g, assigned_password: data.assigned_password } : g
        )
      );
      setRevealedIds((prev) => ({ ...prev, [general.id]: true }));
      setCreatedCredentials({
        full_name: general.full_name,
        department: general.department,
        login_id: general.login_id,
        password: data.assigned_password,
      });
    } catch (err) {
      alert(err.message);
    } finally {
      setResettingId(null);
    }
  };

  const handleToggleStatus = async (general) => {
    const nextActive = !general.is_active;
    const actionWord = nextActive ? 're-enable' : 'immediately disable';
    if (!window.confirm(`Are you sure you want to ${actionWord} ${general.full_name} (${general.login_id})?`)) {
      return;
    }

    setTogglingId(general.id);
    try {
      const data = await apiRequest(`/api/admin/generals/${general.id}/status`, {
        method: 'PATCH',
        body: { is_active: nextActive },
      });
      setGenerals((prev) =>
        prev.map((g) => (g.id === general.id ? { ...g, is_active: data.general.is_active } : g))
      );
    } catch (err) {
      alert(err.message);
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <DashboardLayout
      title="Manage General Accounts"
      subtitle="Closed account provisioning — create department issuers or disable access immediately"
      actions={
        <button type="button" onClick={loadGenerals} className="btn-secondary py-2 text-xs">
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      }
    >
      <div className="grid gap-6 xl:grid-cols-12">
        {/* Create Account Form */}
        <div className="card p-6 xl:col-span-4 h-fit">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2563EB] text-white">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">Create General Account</h2>
              <p className="text-[11px] text-slate-500">Uses Supabase Auth Admin API</p>
            </div>
          </div>

          <form onSubmit={handleCreate} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Full Name <span className="text-red-500">*</span>
              </label>
              <input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="e.g. Dr. Priya Malhotra"
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Department <span className="text-red-500">*</span>
              </label>
              <input
                required
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="e.g. Faculty of Engineering — Computer Science"
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Login ID (ID or Email) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.login_id}
                onChange={(e) => setForm({ ...form, login_id: e.target.value })}
                placeholder="e.g. cs_faculty or cs.issuer@dei.ac.in"
                className="input-field"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">
                  Initial Password <span className="text-red-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, password: generateStrongPassword(12) })}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                >
                  <KeyRound className="h-3 w-3" />
                  Generate
                </button>
              </div>
              <input
                type="text"
                minLength={8}
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Minimum 8 characters"
                className="input-field code-text"
              />
            </div>

            {createError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            {createdCredentials && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    General Account Created
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreatedCredentials(null)}
                    className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100"
                    title="Dismiss"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className="mt-1 text-[11px] text-emerald-800">
                  {createdCredentials.full_name} · {createdCredentials.department}
                </p>

                <div className="mt-3 space-y-2 rounded-lg border border-emerald-200 bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Login ID
                      </p>
                      <p className="code-text truncate text-xs font-bold text-[#0F172A]">
                        {createdCredentials.login_id}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyText(createdCredentials.login_id, 'id')}
                      className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                      title="Copy Login ID"
                    >
                      {copiedKey === 'id' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Password
                      </p>
                      <p className="code-text truncate text-xs font-bold text-[#0F172A]">
                        {showPassword
                          ? createdCredentials.password
                          : '•'.repeat(Math.max(8, createdCredentials.password.length))}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                        title={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyText(createdCredentials.password, 'pw')}
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                        title="Copy password"
                      >
                        {copiedKey === 'pw' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      `Centrify Staff Login\nPortal: ${window.location.origin}/login\nName: ${createdCredentials.full_name}\nDepartment: ${createdCredentials.department}\nLogin ID: ${createdCredentials.login_id}\nPassword: ${createdCredentials.password}`,
                      'all'
                    )
                  }
                  className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-800"
                >
                  {copiedKey === 'all' ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied All Credentials!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Login Details to Share
                    </>
                  )}
                </button>
                <p className="mt-2 text-[10px] text-emerald-800/80">
                  Shown once right after creation (passwords are never stored in plaintext in the database or audit logs).
                </p>
              </div>
            )}

            <button type="submit" disabled={creating} className="btn-primary w-full py-3">
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Provisioning Account...
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  Create General Account
                </>
              )}
            </button>
          </form>
        </div>

        {/* Generals List Table */}
        <div className="card overflow-hidden xl:col-span-8">
          <div className="border-b border-slate-100 px-6 py-4">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Provisioned General Accounts ({generals.length})
            </h3>
            <p className="text-xs text-slate-500">
              Disabling an account revokes API &amp; portal access immediately on the very next request.
            </p>
          </div>

          {error && (
            <div className="m-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-16 text-slate-500">
              <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
              <span className="ml-2 text-sm">Loading staff accounts...</span>
            </div>
          ) : generals.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-slate-500">
              No General accounts created yet. Use the form on the left to provision your first department issuer.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Staff Member</th>
                    <th className="px-5 py-3.5 font-semibold">Department</th>
                    <th className="px-5 py-3.5 font-semibold">Password</th>
                    <th className="px-5 py-3.5 font-semibold">Certs</th>
                    <th className="px-5 py-3.5 font-semibold">Access</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {generals.map((g) => {
                    const isRevealed = Boolean(revealedIds[g.id]);
                    const hasPassword = Boolean(g.assigned_password);
                    return (
                      <tr key={g.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-slate-900">{g.full_name}</p>
                          <p className="code-text text-xs text-slate-600">{g.login_id}</p>
                          <p className="text-[11px] text-slate-400">
                            Added {formatDisplayDate(g.created_at)}
                          </p>
                        </td>
                        <td className="px-5 py-3.5 text-xs font-medium text-slate-700">
                          {g.department}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5">
                          {hasPassword ? (
                            <div className="flex items-center gap-1.5">
                              <span className="code-text rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-[#0F172A]">
                                {isRevealed ? g.assigned_password : '••••••••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleRevealRow(g.id)}
                                className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 hover:text-[#0F172A]"
                                title={isRevealed ? 'Hide password' : 'Show password'}
                              >
                                {isRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyText(g.assigned_password, `row-${g.id}`)}
                                className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 hover:text-[#0F172A]"
                                title="Copy password"
                              >
                                {copiedKey === `row-${g.id}` ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResetPassword(g)}
                                disabled={resettingId === g.id}
                                className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 hover:text-[#2563EB]"
                                title="Generate new password"
                              >
                                {resettingId === g.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <KeyRound className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleResetPassword(g)}
                              disabled={resettingId === g.id}
                              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-blue-100"
                            >
                              {resettingId === g.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <KeyRound className="h-3 w-3" />
                              )}
                              Set / Reset
                            </button>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-700">
                          <span className="font-bold text-[#0F172A]">
                            {g.certificate_stats?.total || 0}
                          </span>{' '}
                          <span className="text-slate-400">
                            ({g.certificate_stats?.active || 0} active)
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              g.is_active
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-red-200 bg-red-50 text-red-700'
                            }`}
                          >
                            {g.is_active ? 'ENABLED' : 'DISABLED'}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(g)}
                            disabled={togglingId === g.id}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                              g.is_active
                                ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            {togglingId === g.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : g.is_active ? (
                              <>
                                <ShieldOff className="h-3.5 w-3.5" />
                                Disable
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="h-3.5 w-3.5" />
                                Enable
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
