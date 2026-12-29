import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Ban,
  Users,
  Search,
  Download,
  QrCode,
  ExternalLink,
  Loader2,
  Building2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import StatusBadge from '../../components/StatusBadge';
import QRModal from '../../components/QRModal';
import { KpiGridSkeleton, TableSkeleton } from '../../components/Skeleton';
import { apiRequest, downloadPdfArtifact } from '../../lib/api';
import { formatDisplayDate } from '../../lib/validation';

export default function AdminDashboard() {
  const [stats, setStats] = useState({
    total_certificates: 0,
    active_certificates: 0,
    revoked_certificates: 0,
    total_generals: 0,
    active_generals: 0,
  });
  const [deptBreakdown, setDeptBreakdown] = useState([]);
  const [certs, setCerts] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [totalCerts, setTotalCerts] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [downloadingId, setDownloadingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [qrCert, setQrCert] = useState(null);

  const loadStats = async () => {
    try {
      const data = await apiRequest('/api/admin/stats');
      setStats(data.stats);
      setDeptBreakdown(data.departments || []);
    } catch {
      // handled in certs fetch
    }
  };

  const loadCertificates = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (departmentFilter) params.set('department', departmentFilter);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      params.set('limit', '100');

      const data = await apiRequest(`/api/admin/certificates?${params.toString()}`);
      setCerts(data.certificates || []);
      setDepartments(data.departments || []);
      setTotalCerts(data.total || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, departmentFilter, statusFilter]);

  useEffect(() => {
    loadStats();
  }, []);

  useEffect(() => {
    const timer = setTimeout(loadCertificates, 200);
    return () => clearTimeout(timer);
  }, [loadCertificates]);

  const handleDownloadPdf = async (cert) => {
    setDownloadingId(cert.id);
    try {
      await downloadPdfArtifact(cert.id, cert.verification_code);
    } catch (err) {
      alert(err.message);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDeleteCertificate = async (cert) => {
    const confirmed = window.confirm(
      `Permanently delete certificate ${cert.verification_code} for ${cert.student_name} (${cert.roll_no})?\n\nThis cannot be undone and the code will immediately return INVALID on public verification.`
    );
    if (!confirmed) return;

    setDeletingId(cert.id);
    try {
      await apiRequest(`/api/admin/certificates/${cert.id}`, {
        method: 'DELETE',
      });
      setCerts((prev) => prev.filter((c) => c.id !== cert.id));
      setTotalCerts((prev) => Math.max(0, prev - 1));
      loadStats();
    } catch (err) {
      alert(err.message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <DashboardLayout
      title="Administrator Console"
      subtitle="Institution-wide credential oversight across all Dayalbagh Educational Institute departments"
      actions={
        <Link to="/admin/generals" className="btn-primary py-2 text-xs sm:text-sm">
          <Users className="h-4 w-4" />
          Manage Generals
        </Link>
      }
    >
      {/* KPI Cards */}
      <div className="mb-6">
        {loading && stats.total_certificates === 0 && stats.total_generals === 0 ? (
          <KpiGridSkeleton count={4} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Total Certificates"
              value={stats.total_certificates}
              icon={Award}
              color="bg-blue-50 text-[#2563EB]"
            />
            <MetricCard
              label="Active & Valid"
              value={stats.active_certificates}
              icon={CheckCircle2}
              color="bg-emerald-50 text-[#10B981]"
            />
            <MetricCard
              label="Revoked"
              value={stats.revoked_certificates}
              icon={Ban}
              color="bg-amber-50 text-[#F59E0B]"
            />
            <MetricCard
              label="Active General Accounts"
              value={`${stats.active_generals} / ${stats.total_generals}`}
              icon={Users}
              color="bg-slate-100 text-[#0F172A]"
            />
          </div>
        )}
      </div>

      {/* Department Breakdown */}
      {deptBreakdown.length > 0 && (
        <div className="card mb-6 p-5">
          <div className="mb-4 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-sm font-bold text-[#0F172A]">Issuance by Department</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {deptBreakdown.map((dept) => {
              const pct =
                stats.total_certificates > 0
                  ? Math.round((dept.total / stats.total_certificates) * 100)
                  : 0;
              return (
                <button
                  key={dept.department}
                  type="button"
                  onClick={() =>
                    setDepartmentFilter(
                      departmentFilter === dept.department ? '' : dept.department
                    )
                  }
                  className={`rounded-xl border p-3.5 text-left transition ${
                    departmentFilter === dept.department
                      ? 'border-[#2563EB] bg-blue-50/70'
                      : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-[#0F172A]">
                      {dept.department}
                    </span>
                    <span className="text-xs font-bold text-[#2563EB]">{dept.total}</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-[#2563EB]"
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    {dept.active} active · {dept.revoked} revoked ({pct}%)
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Cross-Department Filters */}
      <div className="card mb-5 flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, roll no, verification code, or course..."
            className="input-field pl-9"
          />
        </div>
        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          className="input-field md:w-56"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field md:w-40"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="REVOKED">Revoked</option>
        </select>
        <button
          type="button"
          onClick={() => {
            loadStats();
            loadCertificates();
          }}
          className="btn-secondary shrink-0 py-2.5 text-xs"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* All Certificates Table */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-sm font-bold text-[#0F172A]">
            All Issued Certificates ({totalCerts})
          </h3>
          {departmentFilter && (
            <button
              type="button"
              onClick={() => setDepartmentFilter('')}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Clear department filter
            </button>
          )}
        </div>

        {loading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : certs.length === 0 ? (
          <div className="px-6 py-16 text-center text-sm text-slate-500">
            No certificates match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Code</th>
                  <th className="px-5 py-3.5 font-semibold">Student</th>
                  <th className="px-5 py-3.5 font-semibold">Course / Event</th>
                  <th className="px-5 py-3.5 font-semibold">Department / Issuer</th>
                  <th className="px-5 py-3.5 font-semibold">Issued</th>
                  <th className="px-5 py-3.5 font-semibold">Status</th>
                  <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {certs.map((cert) => (
                  <tr key={cert.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <span className="code-text text-xs font-bold text-[#0F172A]">
                        {cert.verification_code}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{cert.student_name}</p>
                      <p className="text-xs text-slate-500">Roll: {cert.roll_no}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-800">{cert.course_or_event}</p>
                      <p className="text-xs text-slate-500">{cert.achievement}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-xs font-semibold text-slate-800">{cert.department}</p>
                      <p className="text-[11px] text-slate-500">{cert.issued_by_name}</p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-600">
                      {formatDisplayDate(cert.issue_date)}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={cert.status} size="xs" />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <a
                          href={`/v/${cert.verification_code}`}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                          title="Verify Page"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setQrCert(cert)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                          title="Show QR"
                        >
                          <QrCode className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(cert)}
                          disabled={downloadingId === cert.id}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                          title="Download PDF"
                        >
                          {downloadingId === cert.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCertificate(cert)}
                          disabled={deletingId === cert.id}
                          className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 hover:text-red-700"
                          title="Permanently Delete Certificate (Admin Only)"
                        >
                          {deletingId === cert.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <QRModal certificate={qrCert} onClose={() => setQrCert(null)} />
    </DashboardLayout>
  );
}

function MetricCard({ label, value, icon: Icon, color }) {
  return (
    <div className="card flex items-center justify-between p-5">
      <div>
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A]">{value}</p>
      </div>
      <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}>
        <Icon className="h-5 w-5" />
      </div>
    </div>
  );
}
