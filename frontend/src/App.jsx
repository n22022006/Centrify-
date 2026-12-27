import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import ProtectedRoute from './components/ProtectedRoute';

// Eagerly load landing & instant verification result for minimal public latency
import LandingPage from './pages/LandingPage';
import VerificationResultPage from './pages/VerificationResultPage';
import LoginPage from './pages/LoginPage';

// Lazy-load heavier routes (html5-qrcode scanner, AI Studio, Admin console)
const VerifyPage = lazy(() => import('./pages/VerifyPage'));
const GeneralDashboard = lazy(() => import('./pages/general/GeneralDashboard'));
const TemplatesPage = lazy(() => import('./pages/general/TemplatesPage'));
const AIStudioPage = lazy(() => import('./pages/general/AIStudioPage'));
const MyCertificatesPage = lazy(() => import('./pages/general/MyCertificatesPage'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const ManageGeneralsPage = lazy(() => import('./pages/admin/ManageGeneralsPage'));
const AuditLogsPage = lazy(() => import('./pages/admin/AuditLogsPage'));

function RouteLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 text-slate-600">
      <Loader2 className="h-8 w-8 animate-spin text-[#2563EB]" />
      <p className="mt-3 text-sm font-medium">Loading Centrify...</p>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        {/* Public Reviewer Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/verify" element={<VerifyPage />} />
        <Route path="/v/:code" element={<VerificationResultPage />} />

        {/* Closed Staff Login (no sign-up route) */}
        <Route path="/login" element={<LoginPage />} />

        {/* General Staff Routes */}
        <Route
          path="/general"
          element={
            <ProtectedRoute allowedRoles={['general', 'admin']}>
              <GeneralDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/general/templates"
          element={
            <ProtectedRoute allowedRoles={['general', 'admin']}>
              <TemplatesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/general/ai-studio"
          element={
            <ProtectedRoute allowedRoles={['general', 'admin']}>
              <AIStudioPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/general/my-certificates"
          element={
            <ProtectedRoute allowedRoles={['general', 'admin']}>
              <MyCertificatesPage />
            </ProtectedRoute>
          }
        />

        {/* Administrator Routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/generals"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <ManageGeneralsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/audit-logs"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AuditLogsPage />
            </ProtectedRoute>
          }
        />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
