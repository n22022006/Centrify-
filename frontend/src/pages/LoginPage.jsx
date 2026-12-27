import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { ShieldCheck, Lock, Loader2, ArrowLeft, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login, isAuthenticated, profile, authError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isAuthenticated && profile) {
      const target =
        location.state?.from || (profile.role === 'admin' ? '/admin' : '/general');
      navigate(target, { replace: true });
    }
  }, [isAuthenticated, profile, navigate, location.state]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const userProfile = await login(loginId.trim(), password);
      const destination =
        location.state?.from &&
        ((userProfile.role === 'admin') || !location.state.from.startsWith('/admin'))
          ? location.state.from
          : userProfile.role === 'admin'
            ? '/admin'
            : '/general';
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.message || 'Sign-in failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition hover:text-[#0F172A]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Public Portal
        </Link>

        <div className="card overflow-hidden">
          <div className="bg-[#0F172A] px-6 py-7 text-white sm:px-8">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-md">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">Centrify Staff Login</h1>
                <p className="text-xs text-slate-300">Dayalbagh Educational Institute</p>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <div className="mb-6 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#0F172A]" />
              <span>
                <strong>Closed Institutional Access.</strong> Accounts are provisioned exclusively by the DEI Administrator. Public registration is disabled.
              </span>
            </div>

            {(error || authError) && (
              <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{error || authError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-id" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Assigned Login ID / Email
                </label>
                <input
                  id="login-id"
                  type="text"
                  autoComplete="username"
                  required
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="admin or faculty.dept@dei.ac.in"
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="password" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your assigned password"
                  className="input-field"
                />
              </div>

              <button type="submit" disabled={submitting} className="btn-navy w-full py-3">
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Signing In...
                  </>
                ) : (
                  'Sign In to Portal'
                )}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-slate-500">
              Need to verify a certificate?{' '}
              <Link to="/verify" className="font-semibold text-[#2563EB] hover:underline">
                No login required →
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
