import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  Loader2,
  ClipboardList,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { apiRequest } from '../../lib/api';
import { formatDisplayDateTime } from '../../lib/validation';

const ACTION_STYLES = {
  CREATE_GENERAL: 'bg-blue-50 text-blue-700 border-blue-200',
  ISSUE_CERT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  BULK_UPLOAD: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  REVOKE_CERT: 'bg-amber-50 text-amber-800 border-amber-200',
  DISABLE_GENERAL: 'bg-red-50 text-red-700 border-red-200',
};

export default function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (actionFilter !== 'ALL') params.set('action', actionFilter);
      if (search.trim()) params.set('search', search.trim());
      params.set('limit', '100');

      const data = await apiRequest(`/api/admin/audit-logs?${params.toString()}`);
      setLogs(data.logs || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [actionFilter, search]);

  useEffect(() => {
    const timer = setTimeout(loadLogs, 200);
    return () => clearTimeout(timer);
  }, [loadLogs]);

  return (
    <DashboardLayout
      title="Institutional Audit Logs"
      subtitle={`Immutable activity trail tracking every General & Admin operation (${total} events)`}
      actions={
        <button type="button" onClick={loadLogs} className="btn-secondary py-2 text-xs">
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      }
    >
      {/* Filters */}
      <div className="card mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by target reference (verification code, login ID...)"
            className="input-field pl-9"
          />
        </div>
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="input-field sm:w-52"
        >
          <option value="ALL">All Actions</option>
          <option value="CREATE_GENERAL">CREATE_GENERAL</option>
          <option value="ISSUE_CERT">ISSUE_CERT</option>
          <option value="BULK_UPLOAD">BULK_UPLOAD</option>
          <option value="REVOKE_CERT">REVOKE_CERT</option>
          <option value="DISABLE_GENERAL">DISABLE_GENERAL</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
            <span className="ml-2 text-sm">Loading audit logs...</span>
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center text-slate-500">
            <ClipboardList className="h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm">No audit events match your filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Timestamp</th>
                  <th className="px-5 py-3.5 font-semibold">Actor</th>
                  <th className="px-5 py-3.5 font-semibold">Action</th>
                  <th className="px-5 py-3.5 font-semibold">Target Reference</th>
                  <th className="px-5 py-3.5 text-right font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => {
                  const isOpen = expandedId === log.id;
                  const badgeClass =
                    ACTION_STYLES[log.action] || 'bg-slate-100 text-slate-700 border-slate-200';

                  return (
                    <React.Fragment key={log.id}>
                      <tr className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-600">
                          {formatDisplayDateTime(log.created_at)}
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="text-xs font-semibold text-slate-900">
                            {log.actor?.full_name || 'System'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {log.actor?.department || log.actor?.login_id || '—'}
                          </p>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`code-text inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td className="code-text px-5 py-3.5 text-xs font-semibold text-[#0F172A]">
                          {log.target_ref}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : log.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                          >
                            {isOpen ? (
                              <>
                                Hide <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                Inspect <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-slate-50">
                          <td colSpan={5} className="px-5 py-3">
                            <pre className="code-text overflow-x-auto rounded-lg border border-slate-200 bg-white p-3 text-[11px] text-slate-700">
                              {JSON.stringify(log.details || {}, null, 2)}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
