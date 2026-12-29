import React, { useEffect, useState, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  PlusCircle,
  UploadCloud,
  Sparkles,
  Download,
  QrCode,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Loader2,
  Award,
  Ban,
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import CertificatePreview from '../../components/CertificatePreview';
import StatusBadge from '../../components/StatusBadge';
import QRModal from '../../components/QRModal';
import CustomTemplateNoticeModal from '../../components/CustomTemplateNoticeModal';
import { KpiGridSkeleton, TableSkeleton } from '../../components/Skeleton';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, downloadPdfArtifact, resolveAssetUrl } from '../../lib/api';
import { TEMPLATE_PRESETS } from '../../lib/validation';

const SAMPLE_CSV = `student_name,roll_no,course_or_event,achievement,issue_date
Aarav Sharma,220145,DEI Annual Tech Symposium 2026,First Prize - AI Track,2026-03-15
Ananya Verma,220182,DEI Annual Tech Symposium 2026,Second Prize - AI Track,2026-03-15
Rohan Gupta,220209,DEI Annual Tech Symposium 2026,Certificate of Participation,2026-03-15
`;

export default function GeneralDashboard() {
  const { profile } = useAuth();
  const location = useLocation();
  const fileInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState('single'); // 'single' | 'bulk'
  const [stats, setStats] = useState({ total_issued: 0, active_count: 0, revoked_count: 0 });
  const [recentCerts, setRecentCerts] = useState([]);
  const [loadingStats, setLoadingStats] = useState(true);

  // Single issue form state
  const [form, setForm] = useState({
    student_name: '',
    roll_no: '',
    course_or_event: '',
    achievement: '',
    issue_date: new Date().toISOString().slice(0, 10),
    citation: '',
    template_preset: 'classic',
  });
  const [issuing, setIssuing] = useState(false);
  const [issueError, setIssueError] = useState('');
  const [issuedResult, setIssuedResult] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  // Bulk CSV state
  const [csvFile, setCsvFile] = useState(null);
  const [bulkPreset, setBulkPreset] = useState('classic');
  const [bulkTemplateId, setBulkTemplateId] = useState('');
  const [bulkCitation, setBulkCitation] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);
  const [bulkError, setBulkError] = useState('');

  // Saved Smart Templates (for zero-AI stamping)
  const [savedTemplates, setSavedTemplates] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [noticeTemplate, setNoticeTemplate] = useState(null);

  // QR modal
  const [qrCert, setQrCert] = useState(null);

  const applyCustomTemplateSelection = (tplId, templatesList = savedTemplates, showModal = true) => {
    setSelectedTemplateId(tplId);
    if (!tplId) return;
    const tpl = templatesList.find((t) => t.id === tplId);
    if (!tpl) return;
    const extracted = tpl.text_boxes?.extracted_details || {};
    setForm((prev) => ({
      ...prev,
      course_or_event: extracted.course_or_event || tpl.name || prev.course_or_event,
      achievement: extracted.achievement || 'Certificate of Participation',
      citation: extracted.citation || extracted.achievement || '',
      issue_date: extracted.issue_date || prev.issue_date,
    }));
    if (showModal) {
      setNoticeTemplate(tpl);
    }
  };

  // Hydrate draft or selected template sent from AI Studio / Templates page
  useEffect(() => {
    const draft = location.state?.presetDraft;
    if (draft) {
      setForm((prev) => ({
        ...prev,
        course_or_event: draft.course_or_event || prev.course_or_event,
        achievement: draft.achievement || prev.achievement,
        citation: draft.citation || prev.citation,
        template_preset: draft.template_preset || prev.template_preset,
        issue_date: draft.suggested_issue_date || prev.issue_date,
      }));
      setActiveTab('single');
    }
    if (location.state?.selectedTemplateId) {
      setBulkTemplateId(location.state.selectedTemplateId);
      if (savedTemplates.length > 0) {
        applyCustomTemplateSelection(location.state.selectedTemplateId, savedTemplates, true);
      } else {
        setSelectedTemplateId(location.state.selectedTemplateId);
      }
    }
  }, [location.state, savedTemplates.length]);

  const loadStats = async () => {
    try {
      const data = await apiRequest('/api/general/stats');
      setStats(data.stats);
      setRecentCerts(data.recent_certificates || []);
    } catch {
      // ignore initial error if DB unconfigured
    } finally {
      setLoadingStats(false);
    }
  };

  useEffect(() => {
    loadStats();
    apiRequest('/api/templates')
      .then((res) => setSavedTemplates(res.templates || []))
      .catch(() => {});
  }, []);

  const handleSingleSubmit = async (e) => {
    e.preventDefault();
    setIssueError('');
    setIssuedResult(null);
    setIssuing(true);

    try {
      const data = await apiRequest('/api/general/certificates', {
        method: 'POST',
        body: {
          ...form,
          template_id: selectedTemplateId || null,
        },
      });
      setIssuedResult(data);
      setForm((prev) => ({
        ...prev,
        student_name: '',
        roll_no: '',
      }));
      loadStats();
    } catch (err) {
      setIssueError(err.message);
    } finally {
      setIssuing(false);
    }
  };

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    if (!csvFile) {
      setBulkError('Please select a CSV file to upload.');
      return;
    }

    setBulkError('');
    setBulkResult(null);
    setUploading(true);

    try {
      const fd = new FormData();
      fd.append('file', csvFile);
      fd.append('template_preset', bulkPreset);
      if (bulkTemplateId) fd.append('template_id', bulkTemplateId);
      fd.append('citation', bulkCitation);
      fd.append('skip_duplicates', String(skipDuplicates));

      const data = await apiRequest('/api/general/certificates/bulk', {
        method: 'POST',
        body: fd,
      });
      setBulkResult(data);
      setCsvFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      loadStats();
    } catch (err) {
      if (err.data?.errors) {
        setBulkResult(err.data);
      } else {
        setBulkError(err.message);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'centrify-sample-bulk.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = async (cert) => {
    setDownloadingId(cert.id);
    try {
      await downloadPdfArtifact(cert.id, cert.verification_code);
    } catch (err) {
      alert(err.message);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <DashboardLayout
      title="Issue & Upload Certificates"
      subtitle={`${profile?.department || 'Department Portal'} · Generate tamper-proof credentials with embedded QR codes`}
      actions={
        <Link to="/general/ai-studio" className="btn-primary py-2 text-xs sm:text-sm">
          <Sparkles className="h-4 w-4" />
          <span className="hidden sm:inline">AI Certificate Studio</span>
          <span className="sm:hidden">AI Studio</span>
        </Link>
      }
    >
      {/* KPI Cards */}
      <div className="mb-6">
        {loadingStats ? (
          <KpiGridSkeleton count={3} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Total Issued by You"
              value={stats.total_issued}
              icon={Award}
              color="bg-blue-50 text-[#2563EB]"
            />
            <StatCard
              label="Active Credentials"
              value={stats.active_count}
              icon={CheckCircle2}
              color="bg-emerald-50 text-[#10B981]"
            />
            <StatCard
              label="Revoked Credentials"
              value={stats.revoked_count}
              icon={Ban}
              color="bg-amber-50 text-[#F59E0B]"
            />
          </div>
        )}
      </div>

      {/* Mode Switch Tabs */}
      <div className="mb-6 flex gap-2 rounded-xl border border-slate-200 bg-white p-1.5 w-fit shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab('single')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
            activeTab === 'single'
              ? 'bg-[#0F172A] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <PlusCircle className="h-4 w-4" />
          Single Certificate
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('bulk')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
            activeTab === 'bulk'
              ? 'bg-[#0F172A] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <UploadCloud className="h-4 w-4" />
          Bulk CSV Upload
        </button>
      </div>

      {/* TAB: Single Certificate */}
      {activeTab === 'single' && (
        <div className="grid gap-6 xl:grid-cols-12">
          <div className="card p-6 xl:col-span-6">
            <div className="mb-5 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">Issue Single Certificate</h2>
                <p className="text-xs text-slate-500">
                  Assigns a unique compact 6-char code (<span className="code-text">X8K9M2</span>) automatically.
                </p>
              </div>
              <Link
                to="/general/ai-studio"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Draft with AI
              </Link>
            </div>

            {issueError && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{issueError}</span>
              </div>
            )}

            {issuedResult && (
              <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-emerald-900">Certificate Issued Successfully!</p>
                    <p className="code-text mt-1 text-base font-bold text-[#0F172A]">
                      {issuedResult.certificate.verification_code}
                    </p>
                    <p className="mt-0.5 text-xs text-emerald-800">
                      {issuedResult.certificate.student_name} · {issuedResult.certificate.roll_no}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(issuedResult.certificate)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setQrCert(issuedResult.certificate)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        View QR
                      </button>
                      <a
                        href={`/v/${issuedResult.certificate.verification_code}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        Test Verify Link →
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSingleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Student Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    value={form.student_name}
                    onChange={(e) => setForm({ ...form, student_name: e.target.value })}
                    placeholder="e.g. Aarav Sharma"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Roll Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    value={form.roll_no}
                    onChange={(e) => setForm({ ...form, roll_no: e.target.value.toUpperCase() })}
                    placeholder="e.g. 220145"
                    className="input-field code-text uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>
                    Course / Event Name <span className="text-red-500">*</span>
                  </span>
                  {selectedTemplateId && (
                    <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#2563EB]">
                      Fetched from template
                    </span>
                  )}
                </label>
                <input
                  required
                  readOnly={Boolean(selectedTemplateId)}
                  value={form.course_or_event}
                  onChange={(e) => setForm({ ...form, course_or_event: e.target.value })}
                  placeholder="e.g. National Workshop on Quantum Computing 2026"
                  className={`input-field ${selectedTemplateId ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''}`}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>
                      Achievement / Award <span className="text-red-500">*</span>
                    </span>
                    {selectedTemplateId && (
                      <span className="text-[10px] font-semibold text-[#2563EB]">Locked</span>
                    )}
                  </label>
                  <input
                    required
                    readOnly={Boolean(selectedTemplateId)}
                    value={form.achievement}
                    onChange={(e) => setForm({ ...form, achievement: e.target.value })}
                    placeholder="e.g. Certificate of Excellence"
                    className={`input-field ${selectedTemplateId ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''}`}
                  />
                </div>
                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>
                      Issue Date <span className="text-red-500">*</span>
                    </span>
                    {selectedTemplateId && (
                      <span className="text-[10px] font-semibold text-[#2563EB]">Locked</span>
                    )}
                  </label>
                  <input
                    type="date"
                    required
                    readOnly={Boolean(selectedTemplateId)}
                    value={form.issue_date}
                    onChange={(e) => setForm({ ...form, issue_date: e.target.value })}
                    className={`input-field ${selectedTemplateId ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''}`}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>
                    Formal Citation{' '}
                    {!selectedTemplateId && <span className="text-slate-400">(optional)</span>}
                  </span>
                  {selectedTemplateId && (
                    <span className="text-[10px] font-semibold text-[#2563EB]">
                      Locked (from template)
                    </span>
                  )}
                </label>
                <textarea
                  rows={2}
                  readOnly={Boolean(selectedTemplateId)}
                  value={form.citation}
                  onChange={(e) => setForm({ ...form, citation: e.target.value })}
                  placeholder={
                    selectedTemplateId
                      ? 'Citation is printed on the uploaded template.'
                      : 'Optional printed citation beneath the achievement headline.'
                  }
                  className={`input-field resize-none ${
                    selectedTemplateId ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                  }`}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Custom Saved Template <span className="text-slate-400">(Zero-AI Stamping)</span>
                  </label>
                  <Link
                    to="/general/templates"
                    className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                  >
                    + Upload / Manage Templates
                  </Link>
                </div>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => applyCustomTemplateSelection(e.target.value, savedTemplates, true)}
                  className="input-field"
                >
                  <option value="">Use Built-in Centrify Preset (below)</option>
                  {savedTemplates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      Custom: {tpl.name} ({tpl.file_type === 'application/pdf' ? 'PDF' : tpl.file_type === 'image/png' ? 'PNG' : 'JPG'})
                    </option>
                  ))}
                </select>
              </div>

              {!selectedTemplateId && (
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-700">
                    PDF Style Preset
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {TEMPLATE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setForm({ ...form, template_preset: preset.id })}
                        className={`rounded-lg border p-2 text-left transition ${
                          form.template_preset === preset.id
                            ? 'border-[#2563EB] bg-blue-50 ring-2 ring-blue-500/20'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className={`mb-1.5 h-2.5 w-full rounded bg-gradient-to-r ${preset.swatch}`} />
                        <p className="text-xs font-bold text-[#0F172A]">{preset.label}</p>
                        <p className="text-[10px] text-slate-500">{preset.subtitle}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button type="submit" disabled={issuing} className="btn-primary w-full py-3">
                {issuing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Issuing Certificate...
                  </>
                ) : (
                  <>
                    <PlusCircle className="h-4 w-4" />
                    Issue Certificate &amp; Generate QR
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Live Certificate Preview */}
          <div className="space-y-4 xl:col-span-6">
            <div className="card p-6">
              {(() => {
                const activeTpl = selectedTemplateId
                  ? savedTemplates.find((t) => t.id === selectedTemplateId)
                  : null;
                if (activeTpl) {
                  const isPdf = activeTpl.file_type === 'application/pdf';
                  return (
                    <>
                      <div className="mb-4 flex items-center justify-between gap-2">
                        <h3 className="truncate text-sm font-bold text-[#0F172A]">
                          Custom Template: {activeTpl.name}
                        </h3>
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          Zero-AI Stamp
                        </span>
                      </div>
                      <div className="relative aspect-[1.414/1] w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                        {isPdf ? (
                          <iframe
                            src={`${resolveAssetUrl(activeTpl.file_url)}#toolbar=0&navpanes=0&scrollbar=0&view=Fit`}
                            title={activeTpl.name}
                            className="pointer-events-none h-full w-full border-0"
                          />
                        ) : (
                          <img
                            src={resolveAssetUrl(activeTpl.file_url)}
                            alt={activeTpl.name}
                            className="h-full w-full object-fill"
                          />
                        )}
                        {activeTpl.text_boxes?.student_name?.enabled && (
                          <div
                            style={{
                              left: `${activeTpl.text_boxes.student_name.x}%`,
                              top: `${activeTpl.text_boxes.student_name.y}%`,
                              width: `${activeTpl.text_boxes.student_name.width || 52}%`,
                              height: `${activeTpl.text_boxes.student_name.height || 9}%`,
                              backgroundColor:
                                activeTpl.text_boxes.student_name.coverPlaceholder !== false
                                  ? activeTpl.text_boxes.student_name.maskBg || '#FFFFFF'
                                  : 'transparent',
                              color: activeTpl.text_boxes.student_name.color || '#0F172A',
                              justifyContent:
                                activeTpl.text_boxes.student_name.align === 'left'
                                  ? 'flex-start'
                                  : activeTpl.text_boxes.student_name.align === 'right'
                                    ? 'flex-end'
                                    : 'center',
                            }}
                            className="pointer-events-none absolute flex items-center overflow-hidden px-1 font-serif font-bold"
                          >
                            <span className="truncate text-sm sm:text-base md:text-xl">
                              {form.student_name || 'Student Name'}
                            </span>
                          </div>
                        )}
                        {activeTpl.qr_box && (
                          <div
                            style={{
                              left: `${activeTpl.qr_box.x}%`,
                              top: `${activeTpl.qr_box.y}%`,
                              width: `${activeTpl.qr_box.width}%`,
                              height: `${activeTpl.qr_box.height}%`,
                            }}
                            className="pointer-events-none absolute flex items-center justify-center rounded border border-dashed border-[#2563EB]/70 bg-transparent"
                          >
                            <QrCode className="h-[88%] w-[88%] text-[#0F172A]" />
                          </div>
                        )}
                        {activeTpl.code_box && (
                          <div
                            style={{
                              left: `${activeTpl.code_box.x}%`,
                              top: `${activeTpl.code_box.y}%`,
                              fontSize: `${Math.max(8, Number(activeTpl.code_box.fontSize) || 9)}px`,
                            }}
                            className="code-text pointer-events-none absolute whitespace-nowrap bg-transparent font-bold text-[#0F172A]"
                          >
                            {issuedResult?.certificate?.verification_code || 'X8K9M2'}
                          </div>
                        )}
                      </div>
                      <p className="mt-3 text-xs text-slate-500">
                        PDFs will stamp the QR code &amp; code label directly onto this saved template using <code className="rounded bg-slate-100 px-1 py-0.5">pdf-lib</code> — zero AI calls per certificate.{' '}
                        <Link to="/general/templates" className="font-semibold text-[#2563EB] hover:underline">
                          Adjust placement →
                        </Link>
                      </p>
                    </>
                  );
                }
                return (
                  <>
                    <div className="mb-4 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#0F172A]">Live Certificate Preview</h3>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        A4 Landscape PDF
                      </span>
                    </div>
                    <CertificatePreview
                      studentName={form.student_name || 'Aarav Sharma'}
                      rollNo={form.roll_no || '220145'}
                      courseOrEvent={form.course_or_event || 'DEI Annual Tech Symposium 2026'}
                      achievement={form.achievement || 'Certificate of Excellence'}
                      citation={
                        form.citation ||
                        `In recognition of exemplary dedication and successful completion under the ${profile?.department || 'Issuing Department'}, Dayalbagh Educational Institute.`
                      }
                      issueDate={form.issue_date}
                      department={profile?.department || 'Issuing Department'}
                      issuerName={profile?.full_name || 'Authorized Faculty'}
                      verificationCode={issuedResult?.certificate?.verification_code || 'X8K9M2'}
                      preset={form.template_preset}
                    />
                    <p className="mt-3 text-xs text-slate-500">
                      Downloadable PDFs are rendered server-side via <code className="rounded bg-slate-100 px-1 py-0.5">pdf-lib</code> with a compact scannable QR code pointing to <code className="rounded bg-slate-100 px-1 py-0.5">/v/CODE</code>.
                    </p>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* TAB: Bulk CSV Upload */}
      {activeTab === 'bulk' && (
        <div className="space-y-6">
          <div className="card p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">Bulk CSV Certificate Ingestion</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Upload 100+ rows in a single batch with automatic column normalization, unique code generation, and instant row-level error reporting.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={handleDownloadSampleCsv} className="btn-secondary py-2 text-xs">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Download Sample CSV
                </button>
                <Link to="/general/ai-studio" className="btn-primary py-2 text-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  Messy CSV? Clean with AI
                </Link>
              </div>
            </div>

            <form onSubmit={handleBulkSubmit} className="mt-6 space-y-5">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center transition hover:border-[#2563EB] hover:bg-blue-50/40"
              >
                <UploadCloud className="h-10 w-10 text-[#2563EB]" />
                <p className="mt-3 text-sm font-semibold text-[#0F172A]">
                  {csvFile ? csvFile.name : 'Click to select a CSV file (.csv)'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Required columns: <code className="rounded bg-white px-1 py-0.5">student_name</code>,{' '}
                  <code className="rounded bg-white px-1 py-0.5">roll_no</code>,{' '}
                  <code className="rounded bg-white px-1 py-0.5">course_or_event</code>,{' '}
                  <code className="rounded bg-white px-1 py-0.5">achievement</code>,{' '}
                  <code className="rounded bg-white px-1 py-0.5">issue_date</code>
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    setCsvFile(e.target.files?.[0] || null);
                    setBulkError('');
                  }}
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Certificate Template for Batch
                  </label>
                  <select
                    value={bulkTemplateId ? `tpl:${bulkTemplateId}` : `preset:${bulkPreset}`}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.startsWith('tpl:')) {
                        const id = val.slice(4);
                        setBulkTemplateId(id);
                        const tpl = savedTemplates.find((t) => t.id === id);
                        if (tpl) {
                          const ext = tpl.text_boxes?.extracted_details || {};
                          setBulkCitation(ext.citation || ext.achievement || '');
                          setNoticeTemplate(tpl);
                        }
                      } else {
                        setBulkTemplateId('');
                        setBulkPreset(val.slice(7));
                      }
                    }}
                    className="input-field"
                  >
                    <optgroup label="Built-in Centrify Presets">
                      {TEMPLATE_PRESETS.map((p) => (
                        <option key={p.id} value={`preset:${p.id}`}>
                          {p.label} ({p.subtitle})
                        </option>
                      ))}
                    </optgroup>
                    {savedTemplates.length > 0 && (
                      <optgroup label="Saved Custom Templates (Zero-AI Stamp)">
                        {savedTemplates.map((tpl) => (
                          <option key={tpl.id} value={`tpl:${tpl.id}`}>
                            {tpl.name} ({tpl.file_type === 'application/pdf' ? 'PDF' : tpl.file_type === 'image/png' ? 'PNG' : 'JPG'})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>
                      Shared Citation{' '}
                      {!bulkTemplateId && <span className="text-slate-400">(optional)</span>}
                    </span>
                    {bulkTemplateId && (
                      <span className="text-[10px] font-semibold text-[#2563EB]">Locked</span>
                    )}
                  </label>
                  <input
                    readOnly={Boolean(bulkTemplateId)}
                    value={bulkCitation}
                    onChange={(e) => setBulkCitation(e.target.value)}
                    placeholder={
                      bulkTemplateId
                        ? 'Fetched from uploaded template'
                        : 'Applied to all rows that lack a citation column'
                    }
                    className={`input-field ${
                      bulkTemplateId ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                    }`}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#2563EB]"
                />
                Skip duplicate rows within the same CSV (matched by Roll No. + Course/Event)
              </label>

              {bulkError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{bulkError}</span>
                </div>
              )}

              <button type="submit" disabled={uploading || !csvFile} className="btn-navy py-3 px-6">
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processing &amp; Issuing Batch...
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-4 w-4" />
                    Upload &amp; Issue All Valid Rows
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Bulk Result Summary & Row-Level Error Report */}
          {bulkResult && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="card p-4">
                  <p className="text-xs font-medium text-slate-500">Total CSV Rows</p>
                  <p className="mt-1 text-2xl font-bold text-[#0F172A]">{bulkResult.total_rows}</p>
                </div>
                <div className="card border-emerald-200 bg-emerald-50/50 p-4">
                  <p className="text-xs font-medium text-emerald-700">Issued Successfully</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700">{bulkResult.inserted_count}</p>
                </div>
                <div className="card border-red-200 bg-red-50/50 p-4">
                  <p className="text-xs font-medium text-red-700">Row Errors / Skipped</p>
                  <p className="mt-1 text-2xl font-bold text-red-700">{bulkResult.error_count}</p>
                </div>
              </div>

              {bulkResult.inserted?.length > 0 && (
                <div className="card overflow-hidden border-emerald-200">
                  <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-50 px-5 py-3">
                    <h3 className="text-sm font-bold text-emerald-900">
                      Issued Certificates ({bulkResult.inserted.length})
                    </h3>
                    <Link
                      to="/general/my-certificates"
                      className="text-xs font-semibold text-emerald-800 hover:underline"
                    >
                      Manage All →
                    </Link>
                  </div>
                  <div className="max-h-72 overflow-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">Verification Code</th>
                          <th className="px-4 py-2.5 font-semibold">Student</th>
                          <th className="px-4 py-2.5 font-semibold">Course / Event</th>
                          <th className="px-4 py-2.5 text-right font-semibold">Artifacts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {bulkResult.inserted.slice(0, 100).map((cert) => (
                          <tr key={cert.id} className="hover:bg-slate-50/70">
                            <td className="code-text whitespace-nowrap px-4 py-2.5 font-bold text-[#0F172A]">
                              <a
                                href={`/v/${cert.verification_code}`}
                                target="_blank"
                                rel="noreferrer"
                                className="hover:text-[#2563EB] hover:underline"
                              >
                                {cert.verification_code}
                              </a>
                            </td>
                            <td className="px-4 py-2.5 text-slate-800">
                              <span className="font-semibold">{cert.student_name}</span>{' '}
                              <span className="text-slate-500">({cert.roll_no})</span>
                            </td>
                            <td className="px-4 py-2.5 text-slate-600">{cert.course_or_event}</td>
                            <td className="whitespace-nowrap px-4 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setQrCert(cert)}
                                  className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                                  title="View QR"
                                >
                                  <QrCode className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadPdf(cert)}
                                  disabled={downloadingId === cert.id}
                                  className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                                  title="Download PDF"
                                >
                                  {downloadingId === cert.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Download className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {bulkResult.inserted.length > 100 && (
                    <p className="border-t border-slate-100 bg-slate-50 px-5 py-2 text-[11px] text-slate-500">
                      Showing first 100 of {bulkResult.inserted.length} issued certificates. View all in My Certificates.
                    </p>
                  )}
                </div>
              )}

              {bulkResult.errors?.length > 0 && (
                <div className="card overflow-hidden border-red-200">
                  <div className="border-b border-red-100 bg-red-50 px-5 py-3">
                    <h3 className="text-sm font-bold text-red-800">
                      Row-Level Error Report ({bulkResult.errors.length})
                    </h3>
                  </div>
                  <div className="max-h-72 overflow-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">Row #</th>
                          <th className="px-4 py-2.5 font-semibold">Student / Roll</th>
                          <th className="px-4 py-2.5 font-semibold">Error Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {bulkResult.errors.map((err, idx) => (
                          <tr key={idx}>
                            <td className="px-4 py-2.5 font-mono font-semibold text-slate-700">
                              {err.row}
                            </td>
                            <td className="px-4 py-2.5 text-slate-700">
                              {err.data?.student_name || '—'} ({err.data?.roll_no || '—'})
                            </td>
                            <td className="px-4 py-2.5 text-red-700">{err.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Recent Certificates Strip */}
      <div className="card mt-8 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h3 className="text-sm font-bold text-[#0F172A]">Recently Issued by You</h3>
          <Link to="/general/my-certificates" className="text-xs font-semibold text-[#2563EB] hover:underline">
            View All →
          </Link>
        </div>
        {loadingStats ? (
          <TableSkeleton rows={4} columns={5} />
        ) : recentCerts.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            No certificates issued yet. Use the form above or bulk upload a CSV to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-6 py-3 font-semibold">Code</th>
                  <th className="px-6 py-3 font-semibold">Student</th>
                  <th className="px-6 py-3 font-semibold">Course / Event</th>
                  <th className="px-6 py-3 font-semibold">Status</th>
                  <th className="px-6 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentCerts.map((cert) => (
                  <tr key={cert.id} className="hover:bg-slate-50/70">
                    <td className="code-text whitespace-nowrap px-6 py-3 text-xs font-bold text-[#0F172A]">
                      {cert.verification_code}
                    </td>
                    <td className="px-6 py-3">
                      <p className="font-semibold text-slate-900">{cert.student_name}</p>
                      <p className="text-xs text-slate-500">Roll: {cert.roll_no}</p>
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-700">{cert.course_or_event}</td>
                    <td className="px-6 py-3">
                      <StatusBadge status={cert.status} size="xs" />
                    </td>
                    <td className="whitespace-nowrap px-6 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setQrCert(cert)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                          title="Show QR Code"
                        >
                          <QrCode className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(cert)}
                          disabled={downloadingId === cert.id}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                          title="Download Printable PDF"
                        >
                          {downloadingId === cert.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <QRModal certificate={qrCert} onClose={() => setQrCert(null)} />
      <CustomTemplateNoticeModal template={noticeTemplate} onClose={() => setNoticeTemplate(null)} />
    </DashboardLayout>
  );
}

function StatCard({ label, value, icon: Icon, color }) {
  return (
    <div className="card flex items-center justify-between p-5">
      <div>
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="mt-1 text-3xl font-bold tracking-tight text-[#0F172A]">{value}</p>
      </div>
      <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}>
        <Icon className="h-5 w-5" />
      </div>
    </div>
  );
}
