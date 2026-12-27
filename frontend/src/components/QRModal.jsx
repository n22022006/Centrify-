import React, { useEffect, useState } from 'react';
import { X, Copy, Check, ExternalLink, Download, Loader2 } from 'lucide-react';
import { apiRequest, downloadPdfArtifact } from '../lib/api';

export default function QRModal({ certificate, onClose }) {
  const [qrData, setQrData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!certificate?.id) return;
    let mounted = true;
    setLoading(true);
    setError('');

    apiRequest(`/api/certificates/${certificate.id}/qr`)
      .then((res) => {
        if (mounted) setQrData(res);
      })
      .catch((err) => {
        if (mounted) setError(err.message);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [certificate]);

  if (!certificate) return null;

  const verifyPath = `/v/${certificate.verification_code}`;
  const displayUrl = qrData?.verify_url || `${window.location.origin}${verifyPath}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadPdfArtifact(certificate.id, certificate.verification_code);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloading(false);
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

        <h3 className="text-lg font-bold text-[#0F172A]">Credential QR Code</h3>
        <p className="mt-1 text-xs text-slate-500">
          {certificate.student_name} · Roll No. {certificate.roll_no}
        </p>

        <div className="mt-5 flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-6">
          {loading ? (
            <div className="flex h-48 w-48 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#2563EB]" />
            </div>
          ) : qrData?.qr_data_url ? (
            <img
              src={qrData.qr_data_url}
              alt={`QR code for ${certificate.verification_code}`}
              className="h-48 w-48 rounded-lg border border-slate-200 bg-white p-2 shadow-sm"
            />
          ) : (
            <div className="flex h-48 w-48 items-center justify-center text-center text-xs text-red-600">
              {error || 'QR unavailable'}
            </div>
          )}

          <div className="mt-4 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              Verification Code
            </p>
            <p className="code-text mt-0.5 text-lg font-bold text-[#0F172A]">
              {certificate.verification_code}
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <input
            type="text"
            readOnly
            value={displayUrl}
            className="w-full bg-transparent text-xs text-slate-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-[#2563EB] hover:bg-blue-50"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        {error && (
          <p className="mt-3 text-xs text-red-600">{error}</p>
        )}

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading}
            className="btn-primary flex-1 text-xs"
          >
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Download PDF
          </button>
          <a
            href={verifyPath}
            target="_blank"
            rel="noreferrer"
            className="btn-secondary flex-1 text-xs"
          >
            <ExternalLink className="h-4 w-4" />
            Open Verify Page
          </a>
        </div>
      </div>
    </div>
  );
}
