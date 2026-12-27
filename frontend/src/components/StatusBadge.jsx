import React from 'react';
import { CheckCircle2, Ban, XCircle } from 'lucide-react';

export default function StatusBadge({ status, size = 'sm' }) {
  const normalized = String(status || '').toUpperCase();
  const sizeClass =
    size === 'xs'
      ? 'px-2 py-0.5 text-[11px] gap-1'
      : 'px-2.5 py-1 text-xs gap-1.5';

  if (normalized === 'ACTIVE') {
    return (
      <span
        className={`inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 font-semibold text-emerald-700 ${sizeClass}`}
      >
        <CheckCircle2 className="h-3.5 w-3.5" />
        ACTIVE
      </span>
    );
  }

  if (normalized === 'REVOKED') {
    return (
      <span
        className={`inline-flex items-center rounded-full border border-amber-200 bg-amber-50 font-semibold text-amber-700 ${sizeClass}`}
      >
        <Ban className="h-3.5 w-3.5" />
        REVOKED
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border border-red-200 bg-red-50 font-semibold text-red-700 ${sizeClass}`}
    >
      <XCircle className="h-3.5 w-3.5" />
      INVALID
    </span>
  );
}
