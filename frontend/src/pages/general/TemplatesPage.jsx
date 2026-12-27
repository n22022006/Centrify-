import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  Sparkles,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Download,
  RefreshCw,
  ArrowRight,
  FileImage,
  FileText,
  Edit3,
  RotateCcw,
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import TemplatePlacementEditor from '../../components/TemplatePlacementEditor';
import { apiRequest, buildApiUrl, getStoredToken, resolveAssetUrl } from '../../lib/api';

function fileTypeLabel(mime) {
  if (mime === 'application/pdf') return 'PDF';
  if (mime === 'image/png') return 'PNG';
  return 'JPG';
}

export default function TemplatesPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [templates, setTemplates] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState('');

  // Upload & interactive editor state
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [editorError, setEditorError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');

  const [draft, setDraft] = useState(null); // { id?, name, file_url, file_type, aspectRatio, qr_box, code_box, text_boxes, ai_used, rationale, confidence, model }
  const [sampleDownloadingId, setSampleDownloadingId] = useState(null);

  const loadTemplates = async () => {
    setLoadingList(true);
    setListError('');
    try {
      const data = await apiRequest('/api/templates');
      setTemplates(data.templates || []);
    } catch (err) {
      setListError(err.message);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  const handleFileSelected = async (file) => {
    if (!file) return;
    setEditorError('');
    setSaveSuccess('');
    setAnalyzing(true);

    try {
      const fd = new FormData();
      fd.append('file', file);
      const data = await apiRequest('/api/templates/analyze', {
        method: 'POST',
        body: fd,
      });

      setDraft({
        id: null,
        name: data.name || 'Certificate Template',
        file_url: data.file_url,
        file_type: data.file_type,
        aspectRatio: data.dimensions?.aspectRatio || 1.414,
        qr_box: data.qr_box,
        code_box: data.code_box,
        text_boxes: data.text_boxes || {},
        ai_used: data.ai_used,
        rationale: data.rationale,
        confidence: data.confidence,
        model: data.model,
      });
    } catch (err) {
      setEditorError(err.message);
    } finally {
      setAnalyzing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleReanalyze = async () => {
    if (!draft) return;
    setReanalyzing(true);
    setEditorError('');
    try {
      const data = await apiRequest('/api/templates/reanalyze', {
        method: 'POST',
        body: {
          file_url: draft.file_url,
          file_type: draft.file_type,
        },
      });
      setDraft((prev) => ({
        ...prev,
        qr_box: data.qr_box,
        code_box: data.code_box,
        text_boxes: data.text_boxes || prev.text_boxes || {},
        aspectRatio: data.dimensions?.aspectRatio || prev.aspectRatio,
        ai_used: data.ai_used,
        rationale: data.rationale,
        confidence: data.confidence,
        model: data.model,
      }));
    } catch (err) {
      setEditorError(err.message);
    } finally {
      setReanalyzing(false);
    }
  };

  const handleResetDefault = () => {
    if (!draft) return;
    const ratio = draft.aspectRatio || 1.414;
    const w = 11.5;
    const h = Math.round(Math.min(28, Math.max(8, w * ratio)) * 10) / 10;
    const x = Math.round((92 - w) * 10) / 10;
    const y = Math.round((88 - h) * 10) / 10;
    setDraft((prev) => ({
      ...prev,
      qr_box: { x, y, width: w, height: h },
      code_box: { x: Math.max(2, Math.round((x - 1) * 10) / 10), y: Math.min(95, Math.round((y + h + 1.2) * 10) / 10), fontSize: 9 },
    }));
  };

  const handleSaveTemplate = async () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      setEditorError('Please enter a name for this template.');
      return;
    }

    setSaving(true);
    setEditorError('');
    setSaveSuccess('');
    try {
      if (draft.id) {
        const res = await apiRequest(`/api/templates/${draft.id}`, {
          method: 'PATCH',
          body: {
            name: draft.name.trim(),
            qr_box: draft.qr_box,
            code_box: draft.code_box,
            text_boxes: draft.text_boxes,
          },
        });
        setTemplates((prev) => prev.map((t) => (t.id === res.template.id ? { ...t, ...res.template } : t)));
        setSaveSuccess(`Updated template "${res.template.name}".`);
      } else {
        const res = await apiRequest('/api/templates', {
          method: 'POST',
          body: {
            name: draft.name.trim(),
            file_url: draft.file_url,
            file_type: draft.file_type,
            qr_box: draft.qr_box,
            code_box: draft.code_box,
            text_boxes: draft.text_boxes,
          },
        });
        setTemplates((prev) => [res.template, ...prev]);
        setDraft((prev) => ({ ...prev, id: res.template.id }));
        setSaveSuccess(`Saved template "${res.template.name}" — ready for zero-AI single & bulk generation!`);
      }
    } catch (err) {
      setEditorError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEditExisting = (tpl) => {
    const ratio =
      tpl.qr_box?.width && tpl.qr_box?.height
        ? tpl.qr_box.height / tpl.qr_box.width
        : 1.414;
    setDraft({
      id: tpl.id,
      name: tpl.name,
      file_url: tpl.file_url,
      file_type: tpl.file_type,
      aspectRatio: ratio,
      qr_box: tpl.qr_box,
      code_box: tpl.code_box,
      text_boxes: tpl.text_boxes || {},
      ai_used: null,
      rationale: 'Editing saved coordinates. Drag or resize boxes and click Save Changes.',
    });
    setSaveSuccess('');
    setEditorError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (tpl) => {
    if (!window.confirm(`Delete template "${tpl.name}"?`)) return;
    try {
      await apiRequest(`/api/templates/${tpl.id}`, { method: 'DELETE' });
      setTemplates((prev) => prev.filter((t) => t.id !== tpl.id));
      if (draft?.id === tpl.id) setDraft(null);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDownloadSamplePdf = async (tpl) => {
    setSampleDownloadingId(tpl.id);
    try {
      const token = getStoredToken();
      const response = await fetch(buildApiUrl(`/api/templates/${tpl.id}/sample-pdf`), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        const err = await response.json().catch(() => null);
        throw new Error(err?.error || 'Failed to generate sample PDF.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Sample-${tpl.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      alert(err.message);
    } finally {
      setSampleDownloadingId(null);
    }
  };

  return (
    <DashboardLayout
      title="Smart Certificate Templates"
      subtitle="Upload PNG, JPG, or PDF designs · One-shot AI placement · Zero-AI high-speed bulk stamping"
      actions={
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="btn-primary py-2 text-xs sm:text-sm"
        >
          <UploadCloud className="h-4 w-4" />
          Upload Template
        </button>
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,application/pdf,.png,.jpg,.jpeg,.pdf"
        className="hidden"
        onChange={(e) => handleFileSelected(e.target.files?.[0])}
      />

      {/* Upload Dropzone (always visible when no draft is active) */}
      {!draft && (
        <div
          onClick={() => !analyzing && fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) handleFileSelected(f);
          }}
          className="card mb-6 flex cursor-pointer flex-col items-center justify-center border-2 border-dashed border-slate-300 bg-white px-6 py-14 text-center transition hover:border-[#2563EB] hover:bg-blue-50/30"
        >
          {analyzing ? (
            <>
              <Loader2 className="h-10 w-10 animate-spin text-[#2563EB]" />
              <p className="mt-4 text-base font-bold text-[#0F172A]">
                Analyzing Template Layout...
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Running one-shot AI detection to find the safest empty area for QR &amp; code label
              </p>
            </>
          ) : (
            <>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-[#2563EB]">
                <UploadCloud className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-[#0F172A]">
                Drop your Certificate Template here
              </h2>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                Supports <strong>PNG, JPG, or PDF</strong> (up to 10 MB). Gemini detects the safest empty space once — then all single &amp; bulk certificates stamp in milliseconds with <strong>zero AI calls</strong>.
              </p>
              <button type="button" className="btn-primary mt-5 py-2.5 text-xs">
                Choose Template File
              </button>
            </>
          )}
        </div>
      )}

      {editorError && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{editorError}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {saveSuccess}
          </div>
          {draft?.id && (
            <button
              type="button"
              onClick={() => navigate('/general', { state: { selectedTemplateId: draft.id } })}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
            >
              Use in Issuer <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Interactive Drag & Resize Editor */}
      {draft && (
        <div className="card mb-8 p-5 sm:p-6">
          <div className="mb-4 flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex-1 max-w-md">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Template Name
              </label>
              <input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="e.g. DEI Tech Symposium 2026 Official"
                className="input-field py-2 font-semibold"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleReanalyze}
                disabled={reanalyzing}
                className="btn-secondary py-2 text-xs"
              >
                {reanalyzing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
                )}
                Re-run AI Placement
              </button>
              <button
                type="button"
                onClick={handleResetDefault}
                className="btn-secondary py-2 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="btn-secondary py-2 text-xs"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSaveTemplate}
                disabled={saving}
                className="btn-navy py-2 text-xs"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                {draft.id ? 'Save Changes' : 'Save Template'}
              </button>
            </div>
          </div>

          {/* AI Rationale Banner */}
          {draft.rationale && (
            <div
              className={`mb-4 flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${
                draft.ai_used === true
                  ? 'border-blue-200 bg-blue-50 text-blue-900'
                  : draft.ai_used === false
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <span className="font-bold">
                  {draft.ai_used === true
                    ? `AI Layout Suggestion (${draft.model}${draft.confidence ? ` · ${Math.round(draft.confidence * 100)}% confidence` : ''}): `
                    : draft.ai_used === false
                      ? 'Default Placement: '
                      : 'Editor: '}
                </span>
                {draft.rationale}
              </div>
            </div>
          )}

          <TemplatePlacementEditor
            fileUrl={draft.file_url}
            fileType={draft.file_type}
            aspectRatio={draft.aspectRatio}
            qrBox={draft.qr_box}
            codeBox={draft.code_box}
            textBoxes={draft.text_boxes}
            onChangeQrBox={(qr_box) => setDraft((prev) => ({ ...prev, qr_box }))}
            onChangeCodeBox={(code_box) => setDraft((prev) => ({ ...prev, code_box }))}
            onChangeTextBoxes={(text_boxes) => setDraft((prev) => ({ ...prev, text_boxes }))}
          />
        </div>
      )}

      {/* Saved Templates Library */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              Saved Templates ({templates.length})
            </h3>
            <p className="text-xs text-slate-500">
              Available inside Single Certificate and Bulk CSV upload flows for zero-AI stamping
            </p>
          </div>
          <button type="button" onClick={loadTemplates} className="btn-secondary py-1.5 text-xs">
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        {listError && (
          <div className="m-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            {listError}
          </div>
        )}

        {loadingList ? (
          <div className="flex items-center justify-center py-14 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
            <span className="ml-2 text-sm">Loading saved templates...</span>
          </div>
        ) : templates.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-500">
            No custom templates saved yet. Upload a PNG, JPG, or PDF certificate above to get started.
          </div>
        ) : (
          <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((tpl) => {
              const isPdf = tpl.file_type === 'application/pdf';
              return (
                <div
                  key={tpl.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:shadow-md"
                >
                  <div className="relative aspect-[1.414/1] w-full overflow-hidden border-b border-slate-100 bg-slate-100">
                    {isPdf ? (
                      <div className="flex h-full w-full flex-col items-center justify-center text-slate-500">
                        <FileText className="h-10 w-10 text-red-500" />
                        <span className="mt-1 text-xs font-semibold">PDF Template</span>
                      </div>
                    ) : (
                      <img
                        src={resolveAssetUrl(tpl.file_url)}
                        alt={tpl.name}
                        className="h-full w-full object-cover"
                      />
                    )}

                    {/* Mini QR marker showing saved position */}
                    {!isPdf && tpl.qr_box && (
                      <div
                        style={{
                          left: `${tpl.qr_box.x}%`,
                          top: `${tpl.qr_box.y}%`,
                          width: `${tpl.qr_box.width}%`,
                          height: `${tpl.qr_box.height}%`,
                        }}
                        className="pointer-events-none absolute border-2 border-[#2563EB] bg-blue-500/20"
                      />
                    )}

                    <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded bg-[#0F172A]/85 px-2 py-0.5 text-[10px] font-bold text-white">
                      {isPdf ? <FileText className="h-3 w-3" /> : <FileImage className="h-3 w-3" />}
                      {fileTypeLabel(tpl.file_type)}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <h4 className="truncate text-sm font-bold text-[#0F172A]">{tpl.name}</h4>
                    <p className="code-text mt-1 text-[10px] text-slate-500">
                      QR ({tpl.qr_box?.x}%, {tpl.qr_box?.y}%) · {tpl.qr_box?.width}% wide
                    </p>
                    {tpl.text_boxes?.extracted_details?.course_or_event && (
                      <p className="mt-1 truncate text-[11px] font-medium text-slate-600">
                        {tpl.text_boxes.extracted_details.course_or_event}
                      </p>
                    )}
                    {tpl.text_boxes?.student_name?.enabled && (
                      <span className="mt-1.5 inline-block w-fit rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        Student Name Rewrite Ready
                      </span>
                    )}

                    <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                      <button
                        type="button"
                        onClick={() =>
                          navigate('/general', { state: { selectedTemplateId: tpl.id } })
                        }
                        className="btn-primary flex-1 py-1.5 text-xs"
                      >
                        Use in Issuer
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadSamplePdf(tpl)}
                        disabled={sampleDownloadingId === tpl.id}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                        title="Download Sample Stamped PDF"
                      >
                        {sampleDownloadingId === tpl.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditExisting(tpl)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                        title="Adjust Placement"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(tpl)}
                        className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100"
                        title="Delete Template"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
