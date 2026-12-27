import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white print:hidden">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0F172A] text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <span>
            <strong className="font-semibold text-slate-800">Centrify</strong> — Dayalbagh Educational Institute (Deemed University), Agra
          </span>
        </div>

        <div className="flex items-center gap-6">
          <Link to="/verify" className="hover:text-[#0F172A] transition">
            Verify Credential
          </Link>
          <Link to="/login" className="hover:text-[#0F172A] transition">
            Staff Portal
          </Link>
          <span className="text-xs text-slate-400">
            © {new Date().getFullYear()} DEI Centrify
          </span>
        </div>
      </div>
    </footer>
  );
}
