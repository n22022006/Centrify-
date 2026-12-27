import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  Download,
  QrCode,
  Ban,
  Loader2,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import StatusBadge from '../../components/StatusBadge';
import QRModal from '../../components/QRModal';
import RevokeModal from '../../components/RevokeModal';
import { apiRequest, downloadPdfArtifact } from '../../lib/api';
import { formatDisplayDate } from '../../lib/validation';

export default function MyCertificatesPage() {
  const [certs, setCerts] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [downloadingId, setDownloadingId] = useState(null);
  const [qrCert, setQrCert] = useState(null);
  const [revokeTarget, setRevokeTarget] = useState(null);

  const loadCertificates = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      params.set('limit', '100');

      const data = await apiRequest(`/api/general/certificates?${params.toString()}`);
      setCerts(data.certificates || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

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

  const handleRevoked = (updatedCert) => {
    setCerts((prev) =>
      prev.map((c) => (c.id === updatedCert.id ? { ...c, ...updatedCert } : c))
    );
  };

  return (
    <DashboardLayout
      title="My Issued Certificates"
      subtitle={`Manage credentials issued by your account (${total} total)`}
      actions={
        <button type="button" onClick={loadCertificates} className="btn-secondary py-2 text-xs">
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      }
    >
      {/* Filters */}
      <div className="card mb-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, roll no, code, or course..."
            className="input-field pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field sm:w-44"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active Only</option>
          <option value="REVOKED">Revoked Only</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
            <span className="ml-2 text-sm">Loading certificates...</span>
          </div>
        ) : certs.length === 0 ? (
          <div className="px-6 py-16 text-center text-sm text-slate-500">
            No matching certificates found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Verification Code</th>
                  <th className="px-5 py-3.5 font-semibold">Student</th>
                  <th className="px-5 py-3.5 font-semibold">Course / Event</th>
                  <th className="px-5 py-3.5 font-semibold">Issue Date</th>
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
                      {cert.status === 'REVOKED' && cert.revoke_reason && (
                        <p className="mt-1 text-[11px] font-medium text-amber-700">
                          Reason: {cert.revoke_reason}
                        </p>
                      )}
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
                          title="Open Public Verification"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setQrCert(cert)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                          title="Show QR Code"
                        >
                          <QrCode className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(cert)}
                          disabled={downloadingId === cert.id}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                          title="Download Printable PDF"
                        >
                          {downloadingId === cert.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                        </button>
                        {cert.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => setRevokeTarget(cert)}
                            className="rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100"
                            title="Revoke Certificate"
                          >
                            <Ban className="h-4 w-4" />
                          </button>
                        )}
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
      <RevokeModal
        certificate={revokeTarget}
        onClose={() => setRevokeTarget(null)}
        onRevoked={handleRevoked}
      />
    </DashboardLayout>
  );
}
