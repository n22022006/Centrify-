import React from 'react';
import { Link } from 'react-router-dom';
import { Info, Lock, Edit3, CheckCircle2, X } from 'lucide-react';
import { formatDisplayDate } from '../lib/validation';

/**
 * Pop-up notice shown to Generals and Admins whenever a custom uploaded template
 * is selected during single or bulk certificate generation.
 */
export default function CustomTemplateNoticeModal({ template, onClose }) {
  if (!template) return null;

  const extracted = template.text_boxes?.extracted_details || {};
  const hasNameBox = Boolean(template.text_boxes?.student_name?.enabled);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="card relative w-full max-w-lg overflow-hidden">
        <div className="flex items-start justify-between gap-3 bg-[#0F172A] px-6 py-5 text-white">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2563EB]/30 text-blue-300">
              <Info className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">Using Your Custom Template</h3>
              <p className="mt-0.5 text-xs text-slate-300">{template.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close notice"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
            <p className="font-semibold">
              When using your own uploaded certificate template, <span className="underline">only the Student Name</span> (plus the QR code and short security code) can be rewritten on the PDF.
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-blue-900/80">
              All other details below are automatically fetched from the uploaded template and locked so every issued certificate matches the printed artwork accurately.
            </p>
          </div>

          {/* Fetched Details Preview */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2.5">
            <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-500 text-[10px]">
              <Lock className="h-3 w-3" />
              Details Fetched from Template
            </p>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <span className="text-slate-500">Course / Event:</span>{' '}
                <strong className="text-[#0F172A]">
                  {extracted.course_or_event || template.name}
                </strong>
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500">Achievement:</span>{' '}
                <strong className="text-[#0F172A]">
                  {extracted.achievement || 'Certificate of Participation'}
                </strong>
              </div>
              {extracted.citation && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500">Formal Citation:</span>{' '}
                  <strong className="text-[#0F172A]">{extracted.citation}</strong>
                </div>
              )}
              <div>
                <span className="text-slate-500">Issue Date:</span>{' '}
                <strong className="text-[#0F172A]">
                  {extracted.issue_date ? formatDisplayDate(extracted.issue_date) : 'Today'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Name Rewrite:</span>{' '}
                <strong className={hasNameBox ? 'text-emerald-700' : 'text-amber-700'}>
                  {hasNameBox ? 'Enabled & Ready' : 'Not yet positioned'}
                </strong>
              </div>
            </div>

            {extracted.placeholder_student_name && (
              <p className="border-t border-slate-200 pt-2 text-[11px] text-slate-600">
                Detected placeholder name to replace:{' '}
                <strong className="text-slate-900">{extracted.placeholder_student_name}</strong>
              </p>
            )}
          </div>

          {!hasNameBox && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              This template does not have a Student Name box saved yet. Click{' '}
              <strong>Adjust Layout</strong> below and run <strong>Re-run AI Detection</strong> so new student names replace the placeholder text automatically.
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Link
              to="/general/templates"
              onClick={onClose}
              className="btn-secondary py-2 text-xs"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Adjust Layout
            </Link>
            <button type="button" onClick={onClose} className="btn-primary py-2 text-xs">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Got It, Continue
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
