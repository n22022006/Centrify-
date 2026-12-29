import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DashboardPageSkeleton } from './Skeleton';

export default function ProtectedRoute({ allowedRoles = [], children }) {
  const { profile, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return <DashboardPageSkeleton />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(profile.role)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <div className="card max-w-md p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#0F172A]">Access Restricted</h2>
          <p className="mt-2 text-sm text-slate-600">
            Your account role (<strong className="uppercase">{profile.role}</strong>) does not have permission to view this area.
          </p>
          <a href={profile.role === 'admin' ? '/admin' : '/general'} className="btn-navy mt-6 w-full">
            Return to Your Dashboard
          </a>
        </div>
      </div>
    );
  }

  return children;
}
