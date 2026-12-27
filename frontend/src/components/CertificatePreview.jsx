import React from 'react';
import { QrCode } from 'lucide-react';
import { TEMPLATE_PRESETS, formatDisplayDate } from '../lib/validation';

export default function CertificatePreview({
  studentName = 'Student Name',
  rollNo = '220145',
  courseOrEvent = 'Certificate Course / Event Title',
  achievement = 'Certificate of Excellence',
  citation = 'In recognition of exemplary dedication and successful completion under Dayalbagh Educational Institute.',
  issueDate = '',
  department = 'Issuing Department',
  issuerName = 'Authorized Faculty',
  verificationCode = 'CENT-2026-X8K9M2',
  preset = 'classic',
}) {
  const style = TEMPLATE_PRESETS.find((p) => p.id === preset) || TEMPLATE_PRESETS[0];

  return (
    <div
      className={`relative aspect-[1.414/1] w-full overflow-hidden rounded-lg border-4 bg-[#FCFBF7] p-4 shadow-card sm:p-6 ${style.border}`}
    >
      {/* Inner accent frame */}
      <div
        className={`flex h-full flex-col justify-between rounded border px-4 py-3 text-center sm:px-6 sm:py-4 ${style.accent}`}
      >
        {/* Top bar */}
        <div className="space-y-1">
          <div className={`mx-auto mb-2 h-1.5 w-24 rounded-full ${style.headerBg}`} />
          <p className={`text-[10px] font-bold tracking-[0.2em] sm:text-xs ${style.textPrimary}`}>
            DAYALBAGH EDUCATIONAL INSTITUTE
          </p>
          <p className="text-[8px] font-medium uppercase tracking-widest text-slate-500 sm:text-[9px]">
            (Deemed to be University) · Dayalbagh, Agra
          </p>
          <div className="pt-1">
            <span className={`inline-block rounded px-2.5 py-0.5 text-[8px] font-bold uppercase tracking-widest sm:text-[9px] ${style.badge}`}>
              Verified Digital Credential
            </span>
          </div>
        </div>

        {/* Center content */}
        <div className="my-2 space-y-1.5 sm:space-y-2">
          <p className={`line-clamp-1 text-xs font-bold uppercase tracking-wide sm:text-sm ${style.textPrimary}`}>
            {courseOrEvent || 'Course or Event Title'}
          </p>
          <p className="text-[10px] italic text-slate-500 sm:text-xs">
            This is to proudly certify that
          </p>
          <p className={`truncate font-serif text-xl font-bold sm:text-2xl ${style.textPrimary}`}>
            {studentName || 'Student Name'}
          </p>
          <p className="text-[10px] font-semibold text-slate-500 sm:text-[11px]">
            Roll No.: {rollNo || '—'}
          </p>
          <p className={`text-xs font-bold sm:text-sm ${style.textAccent}`}>
            {achievement || 'Certificate of Achievement'}
          </p>
          <p className="mx-auto line-clamp-2 max-w-md text-[9px] leading-relaxed text-slate-500 sm:text-[10px]">
            {citation}
          </p>
        </div>

        {/* Footer */}
        <div className="flex items-end justify-between gap-2 border-t border-slate-200/80 pt-2 text-left">
          <div className="min-w-0 flex-1">
            <p className={`truncate text-[10px] font-bold sm:text-[11px] ${style.textPrimary}`}>
              {issuerName}
            </p>
            <p className="truncate text-[8px] text-slate-500 sm:text-[9px]">{department}</p>
            <p className="text-[8px] text-slate-400 sm:text-[9px]">
              {issueDate ? formatDisplayDate(issueDate) : 'Issue Date'}
            </p>
          </div>

          <div className="hidden rounded border border-slate-200 bg-white px-2.5 py-1 text-center sm:block">
            <p className="text-[7px] font-semibold uppercase tracking-wider text-slate-400">
              Verification Code
            </p>
            <p className="code-text text-[10px] font-bold text-[#0F172A]">{verificationCode}</p>
          </div>

          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-slate-200 bg-white text-[#0F172A] sm:h-12 sm:w-12">
            <QrCode className="h-8 w-8 sm:h-9 sm:w-9" />
          </div>
        </div>
      </div>
    </div>
  );
}
