import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  CheckCircle2,
  Ban,
  XCircle,
  Loader2,
  Copy,
  Check,
  Printer,
  ArrowLeft,
  ShieldAlert,
  Clock,
  Building2,
  Calendar,
  Hash,
  User,
  Award,
  BookOpen,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { apiRequest } from '../lib/api';
import { formatDisplayDate, formatDisplayDateTime, normalizeCodeInput } from '../lib/validation';

export default function VerificationResultPage() {
  const { code } = useParams();
  const normalizedCode = normalizeCodeInput(code || '');

  const [state, setState] = useState({
    loading: true,
    status: null, // 'ACTIVE' | 'REVOKED' | 'INVALID' | 'RATE_LIMITED' | 'ERROR'
    certificate: null,
    message: '',
    responseTimeMs: null,
    retryAfter: null,
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setState({
      loading: true,
      status: null,
      certificate: null,
      message: '',
      responseTimeMs: null,
      retryAfter: null,
    });

    const startClient = performance.now();

    apiRequest(`/api/verify/${encodeURIComponent(normalizedCode)}`, { skipAuth: true })
      .then((data) => {
        if (!active) return;
        setState({
          loading: false,
          status: data.status,
          certificate: data.certificate,
          message: '',
          responseTimeMs: data.response_time_ms ?? Math.round(performance.now() - startClient),
          retryAfter: null,
        });
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 404) {
          setState({
            loading: false,
            status: 'INVALID',
            certificate: null,
            message: err.data?.message || 'No matching credential was found in the official DEI registry.',
            responseTimeMs: err.data?.response_time_ms ?? Math.round(performance.now() - startClient),
            retryAfter: null,
          });
        } else if (err.status === 429) {
          setState({
            loading: false,
            status: 'RATE_LIMITED',
            certificate: null,
            message: err.message,
            responseTimeMs: null,
            retryAfter: err.data?.retry_after_seconds || 60,
          });
        } else {
          setState({
            loading: false,
            status: 'ERROR',
            certificate: null,
            message: err.message || 'Unable to verify right now. Please try again shortly.',
            responseTimeMs: null,
            retryAfter: null,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [normalizedCode]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const cert = state.certificate;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 lg:py-14">
        <div className="mb-6 flex items-center justify-between gap-4 print:hidden">
          <Link
            to="/verify"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-4 w-4" />
            Verify Another Certificate
          </Link>

          {state.responseTimeMs !== null && !state.loading && (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500">
              <Clock className="h-3 w-3 text-[#2563EB]" />
              {state.responseTimeMs} ms
            </span>
          )}
        </div>

        {/* Loading */}
        {state.loading && (
          <div className="card flex flex-col items-center justify-center px-6 py-20 text-center">
            <Loader2 className="h-10 w-10 animate-spin text-[#2563EB]" />
            <p className="mt-4 text-base font-semibold text-[#0F172A]">
              Checking DEI Centrify Registry...
            </p>
            <p className="code-text mt-1 text-sm text-slate-500">{normalizedCode}</p>
          </div>
        )}

        {/* GREEN: ACTIVE */}
        {!state.loading && state.status === 'ACTIVE' && cert && (
          <div className="overflow-hidden rounded-2xl border-2 border-[#10B981] bg-white shadow-card">
            <div className="bg-[#10B981] px-6 py-7 text-white sm:px-8">
              <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                    <CheckCircle2 className="h-7 w-7 text-white" />
                  </div>
                  <div>
                    <span className="inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                      Authentic &amp; Active
                    </span>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight">
                      Certificate Verified
                    </h1>
                  </div>
                </div>
                <div className="flex items-center gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/25"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/25"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Link Copied' : 'Copy Link'}
                  </button>
                </div>
              </div>
              <p className="mt-3 text-sm text-emerald-50">
                This credential is genuinely issued by Dayalbagh Educational Institute (DEI) and is currently valid.
              </p>
            </div>

            <div className="p-6 sm:p-8">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-emerald-50/70 px-4 py-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                  Verification Code
                </span>
                <span className="code-text text-lg font-bold text-[#0F172A]">
                  {cert.verification_code}
                </span>
              </div>

              <dl className="grid gap-5 sm:grid-cols-2">
                <DetailRow icon={User} label="Student Name" value={cert.student_name} emphasize />
                <DetailRow icon={Hash} label="Roll Number" value={cert.roll_no} mono />
                <DetailRow icon={BookOpen} label="Course / Event" value={cert.course_or_event} full />
                <DetailRow icon={Award} label="Achievement" value={cert.achievement} full />
                <DetailRow icon={Building2} label="Issuing Department" value={cert.department} />
                <DetailRow icon={Calendar} label="Issue Date" value={formatDisplayDate(cert.issue_date)} />
              </dl>

              {cert.citation && (
                <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Official Citation
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700 italic">
                    &ldquo;{cert.citation}&rdquo;
                  </p>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                <span>Authorized by: <strong className="text-slate-700">{cert.issued_by_name}</strong></span>
                <span>Registry Status: <strong className="text-emerald-700">ACTIVE</strong></span>
              </div>
            </div>
          </div>
        )}

        {/* ORANGE: REVOKED */}
        {!state.loading && state.status === 'REVOKED' && cert && (
          <div className="overflow-hidden rounded-2xl border-2 border-[#F59E0B] bg-white shadow-card">
            <div className="bg-[#F59E0B] px-6 py-7 text-white sm:px-8">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                  <Ban className="h-7 w-7 text-white" />
                </div>
                <div>
                  <span className="inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                    Credential Cancelled
                  </span>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight">
                    Certificate Revoked
                  </h1>
                </div>
              </div>
              <p className="mt-3 text-sm text-amber-50">
                Warning: This certificate was previously issued by DEI but has been officially <strong>revoked</strong>. Do not accept it as currently valid.
              </p>
            </div>

            <div className="p-6 sm:p-8">
              <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                  Revocation Details
                </p>
                <p className="mt-1.5 text-sm font-semibold text-amber-950">
                  {cert.revoke_reason || 'No reason recorded.'}
                </p>
                <p className="mt-1 text-xs text-amber-800">
                  Cancelled on: <strong>{formatDisplayDateTime(cert.revoked_at)}</strong>
                </p>
              </div>

              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Verification Code
                </span>
                <span className="code-text text-base font-bold text-slate-700 line-through">
                  {cert.verification_code}
                </span>
              </div>

              <dl className="grid gap-5 sm:grid-cols-2 opacity-85">
                <DetailRow icon={User} label="Student Name" value={cert.student_name} />
                <DetailRow icon={Hash} label="Roll Number" value={cert.roll_no} mono />
                <DetailRow icon={BookOpen} label="Course / Event" value={cert.course_or_event} full />
                <DetailRow icon={Award} label="Achievement" value={cert.achievement} full />
                <DetailRow icon={Building2} label="Issuing Department" value={cert.department} />
                <DetailRow icon={Calendar} label="Original Issue Date" value={formatDisplayDate(cert.issue_date)} />
              </dl>
            </div>
          </div>
        )}

        {/* RED: INVALID / NOT FOUND */}
        {!state.loading && state.status === 'INVALID' && (
          <div className="overflow-hidden rounded-2xl border-2 border-[#EF4444] bg-white shadow-card">
            <div className="bg-[#EF4444] px-6 py-7 text-white sm:px-8">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                  <XCircle className="h-7 w-7 text-white" />
                </div>
                <div>
                  <span className="inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                    Verification Failed
                  </span>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight">
                    Invalid or Unrecognized Code
                  </h1>
                </div>
              </div>
            </div>

            <div className="p-6 sm:p-8">
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700">
                  Submitted Code
                </p>
                <p className="code-text mt-1 text-lg font-bold text-red-900">
                  {normalizedCode || '—'}
                </p>
              </div>

              <p className="mt-5 text-sm leading-relaxed text-slate-700">{state.message}</p>

              <div className="mt-5 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">What to check:</p>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li>Confirm the code is a valid 6-character code (e.g. <span className="code-text font-semibold">X8K9M2</span>) or legacy <span className="code-text font-semibold">CENT-YYYY-XXXXXX</span> format.</li>
                  <li>Genuine Centrify codes never contain <strong>0, O, 1, I, or L</strong>.</li>
                  <li>If the code was copied exactly from a document, the certificate may be altered or fraudulent — contact Dayalbagh Educational Institute to report it.</li>
                </ul>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/verify" className="btn-navy">
                  Try Another Code
                </Link>
                <Link to="/" className="btn-secondary">
                  Back to Home
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* RATE LIMITED (429) */}
        {!state.loading && state.status === 'RATE_LIMITED' && (
          <div className="card border-amber-300 p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-[#0F172A]">Too Many Requests (HTTP 429)</h1>
            <p className="mt-2 text-sm text-slate-600">
              To protect against automated code guessing, verification is limited to <strong>20 requests per minute per IP</strong>.
            </p>
            <p className="mt-2 text-xs font-semibold text-amber-700">
              Please wait approximately {state.retryAfter} seconds and refresh.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary mt-6"
            >
              Retry Verification
            </button>
          </div>
        )}

        {/* Generic error / DB not configured */}
        {!state.loading && state.status === 'ERROR' && (
          <div className="card border-slate-300 p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-600">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-[#0F172A]">Verification Unavailable</h1>
            <p className="mt-2 text-sm text-slate-600">{state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary mt-6"
            >
              Try Again
            </button>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

function DetailRow({ icon: Icon, label, value, emphasize = false, mono = false, full = false }) {
  return (
    <div className={full ? 'sm:col-span-2' : ''}>
      <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <Icon className="h-3.5 w-3.5 text-slate-400" />
        {label}
      </dt>
      <dd
        className={`mt-1 text-slate-900 ${
          emphasize ? 'text-lg font-bold' : 'text-sm font-semibold'
        } ${mono ? 'code-text' : ''}`}
      >
        {value || '—'}
      </dd>
    </div>
  );
}
