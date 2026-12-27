import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  QrCode,
  Search,
  Sparkles,
  Lock,
  Zap,
  CheckCircle2,
  Ban,
  XCircle,
  ArrowRight,
  FileCheck2,
  Building2,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { extractCodeFromScanOrInput } from '../lib/validation';

export default function LandingPage() {
  const [quickCode, setQuickCode] = useState('');
  const navigate = useNavigate();

  const handleQuickVerify = (e) => {
    e.preventDefault();
    const cleaned = extractCodeFromScanOrInput(quickCode);
    if (!cleaned) return;
    navigate(`/v/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-slate-200 bg-[#0F172A] text-white">
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'radial-gradient(circle at 20% 25%, #2563EB 0%, transparent 45%), radial-gradient(circle at 80% 70%, #10B981 0%, transparent 40%)',
            }}
          />
          <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-12 lg:px-8">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3.5 py-1.5 text-xs font-semibold text-blue-200">
                <Building2 className="h-3.5 w-3.5" />
                Dayalbagh Educational Institute (DEI), Agra
              </div>

              <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
                Instant, Tamper-Proof{' '}
                <span className="bg-gradient-to-r from-blue-400 to-emerald-300 bg-clip-text text-transparent">
                  Credential Verification
                </span>
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Centrify protects the academic integrity of Dayalbagh Educational Institute.
                Every certificate carries a unique, unambiguous verification code and dynamic QR link — verified in milliseconds with zero login required.
              </p>

              {/* Quick Verify Form */}
              <form
                onSubmit={handleQuickVerify}
                className="mt-8 flex max-w-xl flex-col gap-3 rounded-2xl border border-white/10 bg-white/10 p-2 backdrop-blur-md sm:flex-row"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
                  <input
                    type="text"
                    value={quickCode}
                    onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
                    placeholder="Enter code (e.g. X8K9M2)"
                    className="code-text w-full rounded-xl bg-white px-10 py-3 text-sm font-semibold text-[#0F172A] placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400"
                    aria-label="Certificate verification code"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-900/30 transition hover:bg-blue-500"
                >
                  Check Code
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              <div className="mt-6 flex flex-wrap items-center gap-4">
                <Link
                  to="/verify"
                  className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-bold text-[#0F172A] shadow-sm transition hover:bg-slate-100"
                >
                  <QrCode className="h-4 w-4 text-[#2563EB]" />
                  Verify a Certificate (QR Scanner)
                </Link>
                <span className="text-xs text-slate-400">
                  No account needed for employers &amp; reviewers
                </span>
              </div>
            </div>

            {/* Right visual card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5 shadow-2xl backdrop-blur-md">
                <div className="rounded-xl bg-white p-6 text-slate-900 shadow-lg">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-[#10B981]">
                        <CheckCircle2 className="h-6 w-6" />
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                          Authentic Record
                        </p>
                        <p className="text-sm font-bold text-[#0F172A]">Status: ACTIVE</p>
                      </div>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                      ~42 ms
                    </span>
                  </div>

                  <div className="mt-4 space-y-3 text-sm">
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">Verification Code</span>
                      <span className="code-text font-bold text-[#0F172A]">CENT-2026-X8K9M2</span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">Format</span>
                      <span className="font-medium text-slate-700">31-char Safe Alphabet</span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">Index Lookup</span>
                      <span className="font-medium text-slate-700">PostgreSQL B-Tree</span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">Rate Limit</span>
                      <span className="font-medium text-slate-700">20 req / min / IP</span>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center text-[11px] font-semibold">
                    <div className="rounded-lg bg-emerald-50 py-2 text-emerald-700">
                      <CheckCircle2 className="mx-auto mb-1 h-4 w-4" />
                      ACTIVE
                    </div>
                    <div className="rounded-lg bg-amber-50 py-2 text-amber-700">
                      <Ban className="mx-auto mb-1 h-4 w-4" />
                      REVOKED
                    </div>
                    <div className="rounded-lg bg-red-50 py-2 text-red-700">
                      <XCircle className="mx-auto mb-1 h-4 w-4" />
                      INVALID
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-center text-[11px] text-slate-400">
                  Illustrative preview of a Centrify verification status card
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How Centrify Stops Forgery */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-widest text-[#2563EB]">
              Institutional Security Architecture
            </span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#0F172A]">
              Built to Stop Forgery at Every Step
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              Paper copies and editable PDFs can be altered in minutes. Centrify anchors every credential in a closed, audited university registry.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Lock,
                title: 'Closed Staff Auth',
                desc: 'Zero public sign-ups. Only Administrator-provisioned DEI faculty accounts can issue credentials, with instant revocation of access.',
              },
              {
                icon: Zap,
                title: 'Unambiguous Codes',
                desc: 'Cryptographically generated CENT-YYYY-XXXXXX codes omit look-alike characters (0, O, 1, I, L) for error-free manual entry.',
              },
              {
                icon: FileCheck2,
                title: 'Immutable Audit Trail',
                desc: 'Every account creation, certificate issue, CSV bulk batch, and revocation is permanently logged with actor and timestamp.',
              },
              {
                icon: Sparkles,
                title: 'AI Studio & Cleanup',
                desc: 'Gemini-powered studio drafts formal DEI citations and cleans messy spreadsheets while catching duplicates before issuance.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="card p-6 transition hover:-translate-y-0.5 hover:shadow-card">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-[#0F172A]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Three-State Verification Explanation */}
        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="grid gap-6 md:grid-cols-3">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6">
                <div className="flex items-center gap-2 text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" />
                  <h3 className="font-bold">Verified Active</h3>
                </div>
                <p className="mt-2 text-sm text-emerald-900/80">
                  Confirms the credential exists in DEI&apos;s official database and displays student name, roll number, course/event, achievement, date, and issuing department.
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6">
                <div className="flex items-center gap-2 text-amber-700">
                  <Ban className="h-5 w-5" />
                  <h3 className="font-bold">Revoked Warning</h3>
                </div>
                <p className="mt-2 text-sm text-amber-900/80">
                  Immediately alerts reviewers if a previously issued certificate was cancelled, displaying the exact revocation timestamp and official reason.
                </p>
              </div>

              <div className="rounded-2xl border border-red-200 bg-red-50/70 p-6">
                <div className="flex items-center gap-2 text-red-700">
                  <XCircle className="h-5 w-5" />
                  <h3 className="font-bold">Invalid / Not Found</h3>
                </div>
                <p className="mt-2 text-sm text-red-900/80">
                  Flags forged, altered, or unrecognized codes that do not exist in the registry so recruiters can stop fraudulent submissions instantly.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="mx-auto max-w-5xl px-4 py-16 text-center sm:px-6">
          <div className="rounded-2xl bg-[#0F172A] px-6 py-12 text-white shadow-card sm:px-12">
            <ShieldCheck className="mx-auto h-10 w-10 text-emerald-400" />
            <h2 className="mt-4 text-2xl font-bold sm:text-3xl">
              Have a DEI Certificate in Hand?
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-slate-300">
              Scan its QR code directly from your phone or desktop browser, or enter the printed verification code to confirm authenticity instantly.
            </p>
            <Link
              to="/verify"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-blue-500"
            >
              <QrCode className="h-4 w-4" />
              Open Verification Gateway
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
