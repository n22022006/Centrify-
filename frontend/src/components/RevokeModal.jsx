import React, { useState } from 'react';
import { X, AlertTriangle, Loader2 } from 'lucide-react';
import { apiRequest } from '../lib/api';

export default function RevokeModal({ certificate, onClose, onRevoked }) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!certificate) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError('Please provide a clear revocation reason (at least 5 characters).');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const data = await apiRequest(`/api/general/certificates/${certificate.id}/revoke`, {
        method: 'POST',
        body: { reason: trimmed },
      });
      onRevoked(data.certificate);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="card relative w-full max-w-md p-6">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-[#0F172A]">Revoke Certificate</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              This action is recorded in the institutional audit log and immediately flags the credential as <strong>REVOKED</strong> on public verification.
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
          <p className="code-text font-bold text-[#0F172A]">{certificate.verification_code}</p>
          <p className="mt-1 font-medium text-slate-700">{certificate.student_name} ({certificate.roll_no})</p>
          <p className="text-slate-500">{certificate.course_or_event}</p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Mandatory Revocation Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Issued with incorrect roll number; re-issued under a new verification code."
              className="input-field resize-none"
              required
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || reason.trim().length < 5}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Confirm Revocation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
