import React, { useRef, useState } from 'react';
import { QrCode, Move, Type, FileText } from 'lucide-react';
import { resolveAssetUrl } from '../lib/api';

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

/**
 * Interactive pointer-based drag & resize overlay editor for certificate templates.
 * Supports PNG, JPG, and PDF (page 1) using percentage coordinates (0-100).
 * - QR Code Box: draggable & square-resizable (transparent preview)
 * - Code Label: draggable compact 6-char code (transparent preview)
 * - Student Name Box: draggable & resizable with placeholder mask background color
 * - Extracted Template Details: editable OCR fields saved with the template
 */
export default function TemplatePlacementEditor({
  fileUrl,
  fileType,
  aspectRatio = 1.414,
  qrBox,
  codeBox,
  textBoxes = {},
  onChangeQrBox,
  onChangeCodeBox,
  onChangeTextBoxes,
  sampleCode = 'X8K9M2',
  sampleName = 'Aarav Sharma',
}) {
  const containerRef = useRef(null);
  const [activeDrag, setActiveDrag] = useState(null);

  const safeRatio = aspectRatio > 0.25 && aspectRatio < 4 ? aspectRatio : 1.414;
  const studentNameBox = textBoxes?.student_name || null;
  const extracted = textBoxes?.extracted_details || {
    course_or_event: '',
    achievement: '',
    citation: '',
    issue_date: new Date().toISOString().slice(0, 10),
    placeholder_student_name: '',
  };

  const updateNameBox = (patch) => {
    if (!onChangeTextBoxes) return;
    onChangeTextBoxes({
      ...textBoxes,
      student_name: {
        enabled: true,
        x: 24,
        y: 42,
        width: 52,
        height: 9,
        fontSize: 28,
        align: 'center',
        color: '#0F172A',
        maskBg: '#FFFFFF',
        coverPlaceholder: true,
        ...(studentNameBox || {}),
        ...patch,
      },
    });
  };

  const updateExtracted = (patch) => {
    if (!onChangeTextBoxes) return;
    onChangeTextBoxes({
      ...textBoxes,
      extracted_details: {
        ...extracted,
        ...patch,
      },
    });
  };

  const beginDrag = (e, kind) => {
    e.preventDefault();
    e.stopPropagation();

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;

    const initial =
      kind === 'qr' || kind === 'qr-resize'
        ? { ...qrBox }
        : kind === 'code'
          ? { ...codeBox }
          : {
              enabled: true,
              x: 24,
              y: 42,
              width: 52,
              height: 9,
              fontSize: 28,
              align: 'center',
              color: '#0F172A',
              maskBg: '#FFFFFF',
              coverPlaceholder: true,
              ...(studentNameBox || {}),
            };

    const dragState = {
      kind,
      startClientX: e.clientX,
      startClientY: e.clientY,
      rectW: rect.width,
      rectH: rect.height,
      initial,
    };

    setActiveDrag(kind);

    const handleMove = (moveEvent) => {
      const dxPct = ((moveEvent.clientX - dragState.startClientX) / dragState.rectW) * 100;
      const dyPct = ((moveEvent.clientY - dragState.startClientY) / dragState.rectH) * 100;

      if (kind === 'qr') {
        const nextX = clamp(dragState.initial.x + dxPct, 0, 100 - dragState.initial.width);
        const nextY = clamp(dragState.initial.y + dyPct, 0, 100 - dragState.initial.height);
        onChangeQrBox({
          ...dragState.initial,
          x: round1(nextX),
          y: round1(nextY),
        });
      } else if (kind === 'qr-resize') {
        const maxW = Math.min(40, 100 - dragState.initial.x, (100 - dragState.initial.y) / safeRatio);
        const nextW = clamp(dragState.initial.width + dxPct, 5, Math.max(5, maxW));
        const nextH = clamp(nextW * safeRatio, 5, 100 - dragState.initial.y);
        onChangeQrBox({
          ...dragState.initial,
          width: round1(nextW),
          height: round1(nextH),
        });
      } else if (kind === 'code') {
        const nextX = clamp(dragState.initial.x + dxPct, 0, 94);
        const nextY = clamp(dragState.initial.y + dyPct, 0, 96);
        onChangeCodeBox({
          ...dragState.initial,
          x: round1(nextX),
          y: round1(nextY),
        });
      } else if (kind === 'name' && onChangeTextBoxes) {
        const w = Number(dragState.initial.width) || 52;
        const h = Number(dragState.initial.height) || 9;
        updateNameBox({
          x: round1(clamp(dragState.initial.x + dxPct, 0, 100 - w)),
          y: round1(clamp(dragState.initial.y + dyPct, 0, 100 - h)),
        });
      } else if (kind === 'name-resize' && onChangeTextBoxes) {
        const nextW = clamp((Number(dragState.initial.width) || 52) + dxPct, 12, 100 - dragState.initial.x);
        const nextH = clamp((Number(dragState.initial.height) || 9) + dyPct, 4, 24);
        updateNameBox({
          width: round1(nextW),
          height: round1(nextH),
        });
      }
    };

    const handleUp = () => {
      setActiveDrag(null);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const nameBoxW = Number(studentNameBox?.width) || 52;
  const nameBoxH = Number(studentNameBox?.height) || 9;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-slate-900/5 p-2 sm:p-4">
        <div
          ref={containerRef}
          className="relative mx-auto w-full select-none overflow-hidden rounded-lg border border-slate-300 bg-white shadow-card touch-none"
          style={{ aspectRatio: String(safeRatio) }}
        >
          {/* Underlying Template Layer */}
          {fileType === 'application/pdf' ? (
            <iframe
              src={`${resolveAssetUrl(fileUrl)}#toolbar=0&navpanes=0&scrollbar=0&view=Fit`}
              title="PDF Template Preview"
              className="pointer-events-none h-full w-full border-0 bg-white"
            />
          ) : (
            <img
              src={resolveAssetUrl(fileUrl)}
              alt="Uploaded certificate template"
              draggable={false}
              className="pointer-events-none h-full w-full object-fill"
            />
          )}

          {/* Alignment guide grid while dragging */}
          {activeDrag && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(37,99,235,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(37,99,235,0.18) 1px, transparent 1px)',
                backgroundSize: '10% 10%',
              }}
            />
          )}

          {/* Draggable & Resizable Student Name Replacement Box */}
          {studentNameBox?.enabled && (
            <div
              onPointerDown={(e) => beginDrag(e, 'name')}
              style={{
                left: `${studentNameBox.x}%`,
                top: `${studentNameBox.y}%`,
                width: `${nameBoxW}%`,
                height: `${nameBoxH}%`,
                backgroundColor:
                  studentNameBox.coverPlaceholder !== false
                    ? studentNameBox.maskBg || '#FFFFFF'
                    : 'rgba(16,185,129,0.08)',
                color: studentNameBox.color || '#0F172A',
                justifyContent:
                  studentNameBox.align === 'left'
                    ? 'flex-start'
                    : studentNameBox.align === 'right'
                      ? 'flex-end'
                      : 'center',
              }}
              className={`absolute flex cursor-grab items-center rounded border-2 border-dashed border-emerald-600 px-2 font-serif font-bold active:cursor-grabbing ${
                activeDrag === 'name' || activeDrag === 'name-resize' ? 'ring-2 ring-emerald-400' : ''
              }`}
              title="Drag over the old placeholder student name; resize corner to cover it fully"
            >
              <div className="absolute -top-5 left-0 flex items-center gap-1 whitespace-nowrap rounded bg-emerald-700 px-1.5 py-0.5 font-sans text-[10px] font-bold text-white shadow">
                <Type className="h-2.5 w-2.5" />
                Student Name
              </div>

              <span className="truncate text-sm sm:text-lg md:text-2xl">
                {sampleName}
              </span>

              <div
                onPointerDown={(e) => beginDrag(e, 'name-resize')}
                className="absolute -bottom-1.5 -right-1.5 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-white bg-emerald-600 shadow hover:scale-110"
                title="Resize Student Name mask box"
              />
            </div>
          )}

          {/* Draggable & Resizable QR Code Box (Transparent Preview) */}
          <div
            onPointerDown={(e) => beginDrag(e, 'qr')}
            style={{
              left: `${qrBox.x}%`,
              top: `${qrBox.y}%`,
              width: `${qrBox.width}%`,
              height: `${qrBox.height}%`,
            }}
            className={`group absolute flex cursor-grab flex-col items-center justify-center rounded border-2 border-dashed border-[#2563EB] bg-transparent shadow-sm active:cursor-grabbing ${
              activeDrag === 'qr' || activeDrag === 'qr-resize' ? 'ring-2 ring-blue-400' : ''
            }`}
            title="Drag to move QR code; drag bottom-right corner to resize"
          >
            <div className="absolute -top-5 left-0 flex items-center gap-1 whitespace-nowrap rounded bg-[#2563EB] px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
              <Move className="h-2.5 w-2.5" />
              QR
            </div>

            <QrCode className="h-[88%] w-[88%] text-[#0F172A]" />

            <div
              onPointerDown={(e) => beginDrag(e, 'qr-resize')}
              className="absolute -bottom-1.5 -right-1.5 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-white bg-[#2563EB] shadow hover:scale-110"
              title="Drag to resize QR code"
            />
          </div>

          {/* Draggable Verification Code Label (Transparent Preview) */}
          <div
            onPointerDown={(e) => beginDrag(e, 'code')}
            style={{
              left: `${codeBox.x}%`,
              top: `${codeBox.y}%`,
              fontSize: `${Math.max(8, Math.min(18, Number(codeBox.fontSize) || 9))}px`,
            }}
            className={`absolute cursor-grab whitespace-nowrap rounded border border-dashed border-[#0F172A] bg-transparent px-1 py-0.5 font-bold text-[#0F172A] code-text active:cursor-grabbing ${
              activeDrag === 'code' ? 'ring-2 ring-slate-400' : ''
            }`}
            title="Drag to position compact security code label"
          >
            {sampleCode}
          </div>
        </div>
      </div>

      {/* Numeric Nudge Controls: QR & Code */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
            QR Code Box (% Coordinates)
          </p>
          <div className="grid grid-cols-3 gap-2">
            <NumberControl
              label="X %"
              value={qrBox.x}
              min={0}
              max={round1(100 - qrBox.width)}
              onChange={(val) => onChangeQrBox({ ...qrBox, x: val })}
            />
            <NumberControl
              label="Y %"
              value={qrBox.y}
              min={0}
              max={round1(100 - qrBox.height)}
              onChange={(val) => onChangeQrBox({ ...qrBox, y: val })}
            />
            <NumberControl
              label="Size %"
              value={qrBox.width}
              min={5}
              max={40}
              onChange={(val) =>
                onChangeQrBox({
                  ...qrBox,
                  width: val,
                  height: round1(clamp(val * safeRatio, 5, 100 - qrBox.y)),
                })
              }
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-700">
            Security Code Label (% &amp; Font)
          </p>
          <div className="grid grid-cols-3 gap-2">
            <NumberControl
              label="X %"
              value={codeBox.x}
              min={0}
              max={94}
              onChange={(val) => onChangeCodeBox({ ...codeBox, x: val })}
            />
            <NumberControl
              label="Y %"
              value={codeBox.y}
              min={0}
              max={96}
              onChange={(val) => onChangeCodeBox({ ...codeBox, y: val })}
            />
            <NumberControl
              label="Font pt"
              value={codeBox.fontSize}
              min={6}
              max={24}
              step={1}
              onChange={(val) => onChangeCodeBox({ ...codeBox, fontSize: val })}
            />
          </div>
        </div>
      </div>

      {/* Student Name Rewrite Box Controls */}
      {onChangeTextBoxes && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs font-bold text-emerald-900">
              <input
                type="checkbox"
                checked={Boolean(studentNameBox?.enabled)}
                onChange={(e) => {
                  if (e.target.checked) {
                    updateNameBox({ enabled: true });
                  } else {
                    onChangeTextBoxes({ ...textBoxes, student_name: { ...(studentNameBox || {}), enabled: false } });
                  }
                }}
                className="h-4 w-4 rounded border-emerald-300 text-emerald-600"
              />
              Rewrite Student Name on this Template
            </label>

            {studentNameBox?.enabled && (
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
                <input
                  type="checkbox"
                  checked={studentNameBox.coverPlaceholder !== false}
                  onChange={(e) => updateNameBox({ coverPlaceholder: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-emerald-300 text-emerald-600"
                />
                Erase old placeholder name underneath
              </label>
            )}
          </div>

          {studentNameBox?.enabled && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
              <NumberControl
                label="Font pt"
                value={studentNameBox.fontSize || 28}
                min={10}
                max={64}
                step={1}
                onChange={(val) => updateNameBox({ fontSize: val })}
              />
              <NumberControl
                label="Width %"
                value={nameBoxW}
                min={12}
                max={92}
                onChange={(val) => updateNameBox({ width: val })}
              />
              <NumberControl
                label="Height %"
                value={nameBoxH}
                min={4}
                max={24}
                onChange={(val) => updateNameBox({ height: val })}
              />
              <label className="block text-[10px] font-semibold text-slate-600">
                Align
                <select
                  value={studentNameBox.align || 'center'}
                  onChange={(e) => updateNameBox({ align: e.target.value })}
                  className="mt-0.5 w-full rounded border border-emerald-300 bg-white px-2 py-1 text-xs font-semibold"
                >
                  <option value="center">Center</option>
                  <option value="left">Left</option>
                  <option value="right">Right</option>
                </select>
              </label>
              <label className="block text-[10px] font-semibold text-slate-600">
                Text Color
                <input
                  type="color"
                  value={studentNameBox.color || '#0F172A'}
                  onChange={(e) => updateNameBox({ color: e.target.value })}
                  className="mt-0.5 h-7 w-full cursor-pointer rounded border border-emerald-300 bg-white p-0.5"
                />
              </label>
              <label className="block text-[10px] font-semibold text-slate-600">
                Cover BG
                <input
                  type="color"
                  value={studentNameBox.maskBg || '#FFFFFF'}
                  onChange={(e) => updateNameBox({ maskBg: e.target.value })}
                  className="mt-0.5 h-7 w-full cursor-pointer rounded border border-emerald-300 bg-white p-0.5"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* Extracted Template Details (Auto-fetched by Gemini & locked during issuing) */}
      {onChangeTextBoxes && (
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#2563EB]" />
            <div>
              <p className="text-xs font-bold text-[#0F172A]">
                Template Details (Fetched Automatically from Certificate)
              </p>
              <p className="text-[11px] text-slate-500">
                When Generals/Admins pick this template, these details are locked &amp; reused automatically — only the <strong>Student Name</strong> is rewritten.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Course / Event Title
              </label>
              <input
                value={extracted.course_or_event || ''}
                onChange={(e) => updateExtracted({ course_or_event: e.target.value })}
                placeholder="e.g. Certificate of Participation — Tech Fest 2026"
                className="input-field py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Achievement / Recognition
              </label>
              <input
                value={extracted.achievement || ''}
                onChange={(e) => updateExtracted({ achievement: e.target.value })}
                placeholder="e.g. Certificate of Participation"
                className="input-field py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Formal Citation (Locked during certificate issuance)
              </label>
              <textarea
                rows={2}
                value={extracted.citation || ''}
                onChange={(e) => updateExtracted({ citation: e.target.value })}
                placeholder="Printed citation / recognition paragraph fetched from the template"
                className="input-field resize-none py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Printed Issue Date
              </label>
              <input
                type="date"
                value={extracted.issue_date || ''}
                onChange={(e) => updateExtracted({ issue_date: e.target.value })}
                className="input-field py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Old Placeholder Student Name Detected
              </label>
              <input
                value={extracted.placeholder_student_name || ''}
                onChange={(e) => updateExtracted({ placeholder_student_name: e.target.value })}
                placeholder="e.g. Harshvardhan Sani"
                className="input-field py-2 text-xs"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function NumberControl({ label, value, min, max, step = 0.5, onChange }) {
  return (
    <label className="block text-[10px] font-semibold text-slate-600">
      {label}
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(round1(clamp(Number(e.target.value) || 0, min, max)))}
        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
      />
    </label>
  );
}
