import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ShieldCheck, QrCode, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { isAuthenticated, isAdmin } = useAuth();
  const location = useLocation();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A] text-white shadow-sm transition group-hover:bg-[#2563EB]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-[#0F172A]">
              Centrify
            </span>
            <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
              Dayalbagh Educational Institute
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-4">
          <Link
            to="/verify"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
              location.pathname === '/verify'
                ? 'bg-blue-50 text-[#2563EB]'
                : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]'
            }`}
          >
            <QrCode className="h-4 w-4" />
            <span>Verify</span>
          </Link>

          {isAuthenticated ? (
            <Link
              to={isAdmin ? '/admin' : '/general'}
              className="btn-navy py-2 text-xs sm:text-sm"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>{isAdmin ? 'Admin Console' : 'Staff Portal'}</span>
            </Link>
          ) : (
            <Link
              to="/login"
              className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-[#0F172A] sm:text-sm"
            >
              Staff Login
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
