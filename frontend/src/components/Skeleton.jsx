import React, { useEffect, useState } from 'react';

export function Skeleton({ className = '' }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

/**
 * Matches table headers & row silhouettes while loading certificates,
 * staff accounts, or audit logs.
 */
export function TableSkeleton({ rows = 6, columns = 5 }) {
  const widths = ['w-24', 'w-36', 'w-44', 'w-20', 'w-16', 'w-24'];
  return (
    <div className="w-full overflow-hidden" role="status" aria-label="Loading records">
      <div className="grid gap-4 border-b border-slate-200 bg-slate-50 px-5 py-3.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }).map((_, c) => (
          <Skeleton key={c} className="h-3 w-20" />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, r) => (
          <div
            key={r}
            className="grid items-center gap-4 px-5 py-4"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((_, c) => (
              <div key={c} className={c === columns - 1 ? 'flex justify-end gap-1.5' : 'space-y-2'}>
                {c === columns - 1 ? (
                  <>
                    <Skeleton className="h-7 w-7 rounded-lg" />
                    <Skeleton className="h-7 w-7 rounded-lg" />
                  </>
                ) : (
                  <>
                    <Skeleton className={`h-3.5 ${widths[(c + r) % widths.length]}`} />
                    {c === 1 && <Skeleton className="h-2.5 w-20" />}
                  </>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
      <span className="sr-only">Loading...</span>
    </div>
  );
}

/**
 * Matches the KPI stat cards on Admin & General dashboards.
 */
export function KpiGridSkeleton({ count = 4 }) {
  return (
    <div
      className={`grid gap-4 sm:grid-cols-2 ${count === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}
      role="status"
      aria-label="Loading metrics"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="card flex items-center justify-between p-5">
          <div className="space-y-2.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-16" />
          </div>
          <Skeleton className="h-11 w-11 rounded-xl" />
        </div>
      ))}
      <span className="sr-only">Loading metrics...</span>
    </div>
  );
}

/**
 * Matches the Saved Templates card grid on /general/templates.
 */
export function CardGridSkeleton({ count = 3 }) {
  return (
    <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading templates">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <Skeleton className="aspect-[1.414/1] w-full rounded-none" />
          <div className="space-y-3 p-4">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
            <div className="flex gap-2 pt-2">
              <Skeleton className="h-8 flex-1 rounded-lg" />
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-8 w-8 rounded-lg" />
            </div>
          </div>
        </div>
      ))}
      <span className="sr-only">Loading templates...</span>
    </div>
  );
}

/**
 * Matches the public /v/:code verification card silhouette.
 * Shows a subtle cold-start message if Render free tier takes >3s to wake up.
 */
export function VerificationResultSkeleton({ code }) {
  const [slowLoad, setSlowLoad] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlowLoad(true), 3000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      className="overflow-hidden rounded-2xl border-2 border-slate-200 bg-white shadow-card"
      role="status"
      aria-label="Verifying certificate"
    >
      {/* Top banner skeleton */}
      <div className="bg-slate-200/80 px-6 py-7 sm:px-8">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Skeleton className="h-12 w-12 rounded-2xl bg-slate-300/70" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-28 rounded-full" />
              <Skeleton className="h-7 w-48" />
            </div>
          </div>
          <Skeleton className="hidden h-9 w-24 rounded-lg sm:block" />
        </div>
        <Skeleton className="mt-4 h-3.5 w-3/4" />
      </div>

      {/* Body skeleton */}
      <div className="p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <Skeleton className="h-3 w-28" />
          {code ? (
            <span className="code-text text-sm font-bold text-slate-400">{code}</span>
          ) : (
            <Skeleton className="h-5 w-24" />
          )}
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-5 w-40" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-5 w-28" />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-4 w-3/4" />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-4 w-2/3" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-4 w-44" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-28" />
          </div>
        </div>

        {slowLoad && (
          <p className="mt-6 rounded-lg border border-blue-100 bg-blue-50 px-3.5 py-2.5 text-center text-xs font-medium text-blue-800">
            Waking up the verification server — this can take a few extra seconds on first request...
          </p>
        )}
      </div>
      <span className="sr-only">Checking DEI Centrify registry...</span>
    </div>
  );
}

/**
 * Full-page dashboard skeleton used for lazy route transitions & session hydration.
 */
export function DashboardPageSkeleton() {
  return (
    <div className="flex min-h-screen bg-slate-50" role="status" aria-label="Loading page">
      {/* Sidebar placeholder (desktop) */}
      <aside className="hidden w-64 shrink-0 bg-[#0F172A] p-5 lg:block">
        <div className="flex items-center gap-2.5 border-b border-slate-800 pb-5">
          <div className="h-8 w-8 rounded-lg bg-slate-700/70 animate-pulse" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-20 rounded bg-slate-700/70 animate-pulse" />
            <div className="h-2.5 w-28 rounded bg-slate-800 animate-pulse" />
          </div>
        </div>
        <div className="mt-6 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-9 w-full rounded-lg bg-slate-800/80 animate-pulse" />
          ))}
        </div>
      </aside>

      {/* Main area placeholder */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6">
          <div className="space-y-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="hidden h-3 w-72 sm:block" />
          </div>
          <Skeleton className="h-9 w-32 rounded-lg" />
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 sm:p-6 lg:p-8">
          <KpiGridSkeleton count={4} />
          <div className="card overflow-hidden">
            <TableSkeleton rows={5} columns={5} />
          </div>
        </main>
      </div>
      <span className="sr-only">Loading Centrify...</span>
    </div>
  );
}
