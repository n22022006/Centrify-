import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Wand2,
  FileSpreadsheet,
  Upload,
  Loader2,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Trash2,
  Send,
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import CertificatePreview from '../../components/CertificatePreview';
import CustomTemplateNoticeModal from '../../components/CustomTemplateNoticeModal';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { TEMPLATE_PRESETS } from '../../lib/validation';

const MESSY_EXAMPLE = `Name,roll,date,award
  rAhUl  sharma , 220145 , 15th march 2026 , 1st prize robotics
priya singh,220198,15/03/2026,2nd prize robotics
RAHUL SHARMA, 220145, 2026-03-15, first prize robotics
  vikram   patel , 220210 , mar 15 26 , participation certificate`;

export default function AIStudioPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef(null);

  const [tab, setTab] = useState('designer'); // 'designer' | 'cleanup'
  const [aiStatus, setAiStatus] = useState({ configured: true, model: 'gemini-2.5-flash' });

  // Designer state
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [draft, setDraft] = useState(null);
  const [designError, setDesignError] = useState('');

  // Smart CSV cleanup state
  const [rawText, setRawText] = useState('');
  const [rawFile, setRawFile] = useState(null);
  const [defaultCourse, setDefaultCourse] = useState('');
  const [defaultAchievement, setDefaultAchievement] = useState('');
  const [defaultDate, setDefaultDate] = useState(new Date().toISOString().slice(0, 10));
  const [cleaning, setCleaning] = useState(false);
  const [cleanupResult, setCleanupResult] = useState(null);
  const [editableRows, setEditableRows] = useState([]);
  const [cleanupError, setCleanupError] = useState('');
  const [issuingBatch, setIssuingBatch] = useState(false);
  const [batchSuccess, setBatchSuccess] = useState(null);
  const [batchPreset, setBatchPreset] = useState('modern');
  const [batchTemplateId, setBatchTemplateId] = useState('');
  const [savedTemplates, setSavedTemplates] = useState([]);
  const [noticeTemplate, setNoticeTemplate] = useState(null);

  useEffect(() => {
    apiRequest('/api/ai/status')
      .then((res) => setAiStatus(res))
      .catch(() => {});
    apiRequest('/api/templates')
      .then((res) => setSavedTemplates(res.templates || []))
      .catch(() => {});
  }, []);

  const handleGenerateDraft = async (e) => {
    e.preventDefault();
    setDesignError('');
    setGenerating(true);

    try {
      const res = await apiRequest('/api/ai/generate-certificate', {
        method: 'POST',
        body: { prompt },
      });
      setDraft(res.draft);
    } catch (err) {
      setDesignError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleUseInIssuer = () => {
    if (!draft) return;
    navigate('/general', { state: { presetDraft: draft } });
  };

  const handleRunCleanup = async (e) => {
    e.preventDefault();
    setCleanupError('');
    setBatchSuccess(null);
    setCleaning(true);

    try {
      let res;
      if (rawFile) {
        const fd = new FormData();
        fd.append('file', rawFile);
        fd.append('default_course', defaultCourse);
        fd.append('default_achievement', defaultAchievement);
        fd.append('default_issue_date', defaultDate);
        res = await apiRequest('/api/ai/cleanup-csv', { method: 'POST', body: fd });
      } else {
        res = await apiRequest('/api/ai/cleanup-csv', {
          method: 'POST',
          body: {
            raw_text: rawText,
            default_course: defaultCourse,
            default_achievement: defaultAchievement,
            default_issue_date: defaultDate,
          },
        });
      }
      setCleanupResult(res);
      setEditableRows(res.cleaned_rows || []);
    } catch (err) {
      setCleanupError(err.message);
    } finally {
      setCleaning(false);
    }
  };

  const updateRowField = (index, field, value) => {
    setEditableRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  };

  const removeRow = (index) => {
    setEditableRows((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleIssueCleanBatch = async () => {
    if (editableRows.length === 0) return;
    setIssuingBatch(true);
    setCleanupError('');
    setBatchSuccess(null);

    try {
      const res = await apiRequest('/api/general/certificates/bulk-json', {
        method: 'POST',
        body: {
          rows: editableRows,
          template_preset: batchPreset,
          template_id: batchTemplateId || null,
          skip_duplicates: true,
          citation: draft?.citation || null,
        },
      });
      setBatchSuccess(res);
    } catch (err) {
      setCleanupError(err.message);
    } finally {
      setIssuingBatch(false);
    }
  };

  return (
    <DashboardLayout
      title="AI Certificate Studio"
      subtitle={`Powered by Google Gemini (${aiStatus.model}) · Generate formal copy & clean messy student rosters`}
    >
      {!aiStatus.configured && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">Gemini API Key Not Configured</p>
            <p className="mt-0.5 text-xs text-amber-800">
              Add <code className="rounded bg-amber-100 px-1 py-0.5">GEMINI_API_KEY</code> to{' '}
              <code className="rounded bg-amber-100 px-1 py-0.5">backend/.env</code> and restart the backend server to activate AI generation and smart CSV cleanup.
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-1.5 w-fit shadow-sm">
        <button
          type="button"
          onClick={() => setTab('designer')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'designer'
              ? 'bg-[#2563EB] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Wand2 className="h-4 w-4" />
          1. Certificate Designer
        </button>
        <button
          type="button"
          onClick={() => setTab('cleanup')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'cleanup'
              ? 'bg-[#2563EB] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FileSpreadsheet className="h-4 w-4" />
          2. Smart CSV Cleanup
        </button>
      </div>

      {/* TAB 1: AI Certificate Designer */}
      {tab === 'designer' && (
        <div className="grid gap-6 xl:grid-cols-12">
          <div className="card p-6 xl:col-span-5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-[#2563EB]">
                <Sparkles className="h-4 w-4" />
              </div>
              <h2 className="text-base font-bold text-[#0F172A]">Generate Formal Copy &amp; Theme</h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              Describe your event, workshop, or competition in one sentence. Gemini will produce formal DEI certificate phrasing, an institutional citation, and a matching visual preset.
            </p>

            <form onSubmit={handleGenerateDraft} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Short Description Prompt
                </label>
                <textarea
                  rows={4}
                  required
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g., 3-day hands-on workshop on Generative AI & Ethical Computing organized by CS Dept, award for Top Project Team"
                  className="input-field resize-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  '2-day AI & Robotics hackathon winner',
                  'NSS Annual Blood Donation volunteer appreciation',
                  'Gold medal distinction in M.Sc. Physics research',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setPrompt(sample)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-[#2563EB]"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              {designError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{designError}</span>
                </div>
              )}

              <button type="submit" disabled={generating || !prompt.trim()} className="btn-primary w-full py-3">
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating with Gemini...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate Certificate Draft
                  </>
                )}
              </button>
            </form>

            {draft && (
              <div className="mt-6 space-y-4 border-t border-slate-100 pt-5">
                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Generated Title
                  </label>
                  <input
                    value={draft.course_or_event}
                    onChange={(e) => setDraft({ ...draft, course_or_event: e.target.value })}
                    className="input-field mt-1 font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Achievement Headline
                  </label>
                  <input
                    value={draft.achievement}
                    onChange={(e) => setDraft({ ...draft, achievement: e.target.value })}
                    className="input-field mt-1"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Formal Citation
                  </label>
                  <textarea
                    rows={3}
                    value={draft.citation}
                    onChange={(e) => setDraft({ ...draft, citation: e.target.value })}
                    className="input-field mt-1 resize-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Recommended Preset
                  </label>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {TEMPLATE_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, template_preset: p.id })}
                        className={`rounded-lg border p-2 text-left text-xs transition ${
                          draft.template_preset === p.id
                            ? 'border-[#2563EB] bg-blue-50 font-semibold text-[#2563EB]'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className={`mb-1 h-2 w-full rounded bg-gradient-to-r ${p.swatch}`} />
                        {p.label}
                      </button>
                    ))}
                  </div>
                  {draft.preset_rationale && (
                    <p className="mt-1.5 text-[11px] text-slate-500">{draft.preset_rationale}</p>
                  )}
                </div>

                <button type="button" onClick={handleUseInIssuer} className="btn-navy w-full py-3">
                  Use This Template in Issuer
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div className="card p-6 xl:col-span-7">
            <h3 className="mb-4 text-sm font-bold text-[#0F172A]">AI Template Preview</h3>
            <CertificatePreview
              studentName="Sample Student Name"
              rollNo="220145"
              courseOrEvent={draft?.course_or_event || 'Describe your event to generate a formal title'}
              achievement={draft?.achievement || 'Certificate of Excellence'}
              citation={
                draft?.citation ||
                'Your AI-crafted institutional citation will appear here, ready to print on A4 landscape PDFs.'
              }
              issueDate={draft?.suggested_issue_date || new Date().toISOString().slice(0, 10)}
              department={profile?.department || 'Issuing Department'}
              issuerName={profile?.full_name || 'Authorized Faculty'}
              preset={draft?.template_preset || 'classic'}
            />
          </div>
        </div>
      )}

      {/* TAB 2: Smart CSV Cleanup */}
      {tab === 'cleanup' && (
        <div className="space-y-6">
          <div className="card p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  Smart CSV &amp; Unstructured List Cleanup
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Paste messy spreadsheets, inconsistent capitalization, mixed date formats, or upload a raw CSV. Gemini normalizes every record, maps columns, and flags duplicates against the database.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRawText(MESSY_EXAMPLE);
                  setRawFile(null);
                  setDefaultCourse('DEI Robotics Challenge 2026');
                }}
                className="btn-secondary py-1.5 text-xs"
              >
                Load Messy Sample
              </button>
            </div>

            <form onSubmit={handleRunCleanup} className="mt-5 space-y-4">
              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Default Course / Event <span className="text-slate-400">(fallback)</span>
                  </label>
                  <input
                    value={defaultCourse}
                    onChange={(e) => setDefaultCourse(e.target.value)}
                    placeholder="Used if missing from rows"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Default Achievement <span className="text-slate-400">(fallback)</span>
                  </label>
                  <input
                    value={defaultAchievement}
                    onChange={(e) => setDefaultAchievement(e.target.value)}
                    placeholder="e.g. Certificate of Participation"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Default Issue Date <span className="text-slate-400">(fallback)</span>
                  </label>
                  <input
                    type="date"
                    value={defaultDate}
                    onChange={(e) => setDefaultDate(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Paste Messy Student List / CSV Text
                  </label>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {rawFile ? `File: ${rawFile.name}` : 'Or upload raw CSV/TXT'}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".csv,.txt,.tsv"
                    className="hidden"
                    onChange={(e) => setRawFile(e.target.files?.[0] || null)}
                  />
                </div>
                <textarea
                  rows={6}
                  value={rawText}
                  onChange={(e) => {
                    setRawText(e.target.value);
                    if (rawFile) setRawFile(null);
                  }}
                  placeholder="Paste inconsistent names, dates like '15th march 2026', arbitrary headers, or bullet lists..."
                  className="code-text input-field resize-y text-xs"
                />
              </div>

              {cleanupError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{cleanupError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={cleaning || (!rawText.trim() && !rawFile)}
                className="btn-primary py-2.5 px-6"
              >
                {cleaning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Cleaning &amp; Detecting Duplicates...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Clean &amp; Normalize with Gemini
                  </>
                )}
              </button>
            </form>
          </div>

          {batchSuccess && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                Issued {batchSuccess.inserted_count} clean certificate(s)!
              </div>
              <p className="mt-1 text-xs text-emerald-800">
                Skipped/Errors: {batchSuccess.error_count}. View them anytime in{' '}
                <button
                  type="button"
                  onClick={() => navigate('/general/my-certificates')}
                  className="font-bold underline"
                >
                  My Certificates
                </button>
                .
              </p>
            </div>
          )}

          {/* Review & Edit Table */}
          {cleanupResult && (
            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    Cleaned Review Table ({editableRows.length} rows)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">{cleanupResult.summary}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {cleanupResult.duplicate_count > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {cleanupResult.duplicate_count} Duplicate(s) Flagged
                    </span>
                  )}
                  <select
                    value={batchTemplateId ? `tpl:${batchTemplateId}` : `preset:${batchPreset}`}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.startsWith('tpl:')) {
                        const id = val.slice(4);
                        setBatchTemplateId(id);
                        const tpl = savedTemplates.find((t) => t.id === id);
                        if (tpl) setNoticeTemplate(tpl);
                      } else {
                        setBatchTemplateId('');
                        setBatchPreset(val.slice(7));
                      }
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                  >
                    <optgroup label="Built-in Presets">
                      {TEMPLATE_PRESETS.map((p) => (
                        <option key={p.id} value={`preset:${p.id}`}>
                          Preset: {p.label}
                        </option>
                      ))}
                    </optgroup>
                    {savedTemplates.length > 0 && (
                      <optgroup label="Saved Custom Templates">
                        {savedTemplates.map((tpl) => (
                          <option key={tpl.id} value={`tpl:${tpl.id}`}>
                            Template: {tpl.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={handleIssueCleanBatch}
                    disabled={issuingBatch || editableRows.length === 0}
                    className="btn-navy py-2 text-xs"
                  >
                    {issuingBatch ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Issue Clean Batch
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-white text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">#</th>
                      <th className="px-4 py-3 font-semibold">Student Name</th>
                      <th className="px-4 py-3 font-semibold">Roll No</th>
                      <th className="px-4 py-3 font-semibold">Course / Event</th>
                      <th className="px-4 py-3 font-semibold">Achievement</th>
                      <th className="px-4 py-3 font-semibold">Issue Date</th>
                      <th className="px-4 py-3 font-semibold">Warnings / Fixes</th>
                      <th className="px-3 py-3 text-right font-semibold">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {editableRows.map((row, idx) => (
                      <tr
                        key={idx}
                        className={row.is_duplicate ? 'bg-amber-50/70' : 'hover:bg-slate-50/60'}
                      >
                        <td className="px-4 py-2 font-mono text-slate-500">{idx + 1}</td>
                        <td className="px-2 py-2">
                          <input
                            value={row.student_name}
                            onChange={(e) => updateRowField(idx, 'student_name', e.target.value)}
                            className="w-36 rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            value={row.roll_no}
                            onChange={(e) => updateRowField(idx, 'roll_no', e.target.value.toUpperCase())}
                            className="code-text w-24 rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            value={row.course_or_event}
                            onChange={(e) => updateRowField(idx, 'course_or_event', e.target.value)}
                            className="w-44 rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            value={row.achievement}
                            onChange={(e) => updateRowField(idx, 'achievement', e.target.value)}
                            className="w-40 rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="date"
                            value={row.issue_date}
                            onChange={(e) => updateRowField(idx, 'issue_date', e.target.value)}
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-4 py-2">
                          {row.issues?.length > 0 ? (
                            <div className="space-y-1">
                              {row.issues.map((iss, i) => (
                                <span
                                  key={i}
                                  className={`inline-block mr-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                    row.is_duplicate
                                      ? 'bg-amber-200/80 text-amber-900'
                                      : 'bg-blue-100 text-blue-800'
                                  }`}
                                >
                                  {iss}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-emerald-700 font-medium">Clean</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeRow(idx)}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Remove row"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
      <CustomTemplateNoticeModal template={noticeTemplate} onClose={() => setNoticeTemplate(null)} />
    </DashboardLayout>
  );
}
