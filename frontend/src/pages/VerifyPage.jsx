import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, QrCode, ArrowRight, ShieldCheck, Info } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import QRScanner from '../components/QRScanner';
import { extractCodeFromScanOrInput } from '../lib/validation';

export default function VerifyPage() {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const navigateToCode = (rawInput) => {
    const extracted = extractCodeFromScanOrInput(rawInput);
    if (!extracted) {
      setError('Please enter a valid Centrify verification code (e.g. CENT-2026-X8K9M2).');
      return;
    }
    setError('');
    navigate(`/v/${encodeURIComponent(extracted)}`);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    navigateToCode(code);
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#2563EB]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-[#0F172A]">
            Certificate Verification Gateway
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Verify any Dayalbagh Educational Institute credential instantly by entering its code or scanning its embedded QR code.
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {/* Manual Entry */}
          <div className="card flex flex-col justify-between p-6 sm:p-8">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A] text-white">
                  <Search className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">Manual Code Entry</h2>
                  <p className="text-xs text-slate-500">Type the code printed at the bottom of the certificate</p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="verify-code" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Verification Code
                  </label>
                  <input
                    id="verify-code"
                    type="text"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.toUpperCase());
                      if (error) setError('');
                    }}
                    placeholder="X8K9M2"
                    autoComplete="off"
                    className="code-text input-field py-3.5 text-center text-lg font-bold uppercase tracking-widest"
                  />
                  {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
                </div>

                <button type="submit" className="btn-primary w-full py-3">
                  Verify Credential
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>

            <div className="mt-6 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
              <div>
                <p className="font-semibold text-slate-800">Anti-Typo Clean Alphabet</p>
                <p className="mt-0.5 leading-relaxed">
                  Centrify security codes are a compact 6 characters (e.g. <span className="code-text font-semibold">X8K9M2</span>) excluding <strong>0, O, 1, I, L</strong>. Legacy <span className="code-text font-semibold">CENT-YYYY-XXXXXX</span> codes also work.
                </p>
              </div>
            </div>
          </div>

          {/* QR Camera Scanner */}
          <div className="card p-6 sm:p-8">
            <div className="mb-5 flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2563EB] text-white">
                <QrCode className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">Scan QR Code</h2>
                <p className="text-xs text-slate-500">Use your mobile or webcam to scan directly in browser</p>
              </div>
            </div>

            <QRScanner onScanSuccess={navigateToCode} />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
