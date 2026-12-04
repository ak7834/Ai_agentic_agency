import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, formatTimeShort } from '../api';
import type {
  CompanySnapshot,
  LinkedInDataType,
  LinkedInExtractionJob,
} from '../types';

interface LinkedInExtractorViewProps {
  snapshot: CompanySnapshot;
  onSnapshotUpdate: (next: CompanySnapshot) => void;
  onSelectEmployee: (employeeId: string) => void;
}

const DATA_TYPE_OPTIONS: Array<{
  id: LinkedInDataType;
  label: string;
  desc: string;
}> = [
  { id: 'ALL', label: 'All LinkedIn Types', desc: 'People + Companies + Jobs + Posts' },
  { id: 'PEOPLE', label: 'People / Leads', desc: 'Founders, CXOs, Decision Makers' },
  { id: 'COMPANIES', label: 'Companies', desc: 'B2B Pages, HQ, Size, Website' },
  { id: 'JOBS', label: 'Job Openings', desc: 'Hiring Signals & Active Roles' },
  { id: 'POSTS', label: 'Posts & Insights', desc: 'Public Articles & Authors' },
];

const EXCEL_PRESETS: Record<string, { label: string; columns: string[] }> = {
  leads: {
    label: 'B2B Leads Format',
    columns: [
      'Full Name',
      'Headline / Role',
      'Company',
      'Location',
      'Industry',
      'LinkedIn URL',
      'Website',
      'Public Email / Contact',
      'Experience Summary',
    ],
  },
  companies: {
    label: 'Company Directory',
    columns: [
      'Company Name',
      'Industry',
      'Headquarters',
      'Company Size',
      'Website',
      'LinkedIn URL',
      'Key Decision Makers',
      'Overview',
    ],
  },
  jobs: {
    label: 'Hiring / Jobs Sheet',
    columns: [
      'Job Title',
      'Company',
      'Location',
      'Work Mode',
      'Seniority',
      'Skills Required',
      'LinkedIn URL',
      'Summary',
    ],
  },
  all: {
    label: 'All-in-One LinkedIn',
    columns: [
      'Name / Entity',
      'Data Type',
      'Title / Category',
      'Company',
      'Location',
      'LinkedIn URL',
      'Website / Contact',
      'Key Details',
      'Source URL',
    ],
  },
};

const QUICK_DURATIONS = [2, 5, 10, 15, 30, 60];

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LinkedInExtractorView({
  snapshot,
  onSnapshotUpdate,
  onSelectEmployee,
}: LinkedInExtractorViewProps) {
  const jobs = snapshot.linkedinJobs || [];
  const activeEmployees = useMemo(
    () => snapshot.employees.filter((e) => !e.accountDisabled),
    [snapshot.employees]
  );

  // Form state for assigning continuous timed LinkedIn extraction
  const [assignedToId, setAssignedToId] = useState(
    () =>
      activeEmployees.find((e) => e.id === 'E005')?.id ??
      activeEmployees.find((e) => !e.onLeave)?.id ??
      activeEmployees[0]?.id ??
      ''
  );
  const [dataType, setDataType] = useState<LinkedInDataType>('PEOPLE');
  const [targetQuery, setTargetQuery] = useState('');
  const [location, setLocation] = useState('');
  const [industry, setIndustry] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<number>(5);
  const [excelColumns, setExcelColumns] = useState<string[]>(EXCEL_PRESETS.leads.columns);
  const [newColumnName, setNewColumnName] = useState('');
  const [templateFileName, setTemplateFileName] = useState<string | undefined>(undefined);

  const [selectedJobId, setSelectedJobId] = useState<string | null>(jobs[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [batchRunningId, setBatchRunningId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [nowTick, setNowTick] = useState(Date.now());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Keep selectedJobId aligned when jobs arrive or are deleted
  useEffect(() => {
    if (jobs.length === 0) {
      setSelectedJobId(null);
    } else if (!selectedJobId || !jobs.some((j) => j.id === selectedJobId)) {
      setSelectedJobId(jobs[0].id);
    }
  }, [jobs, selectedJobId]);

  const hasRunningJobs = jobs.some((j) => j.status === 'Running');

  // 1-second UI countdown ticker while any job is running
  useEffect(() => {
    if (!hasRunningJobs) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasRunningJobs]);

  const selectedJob: LinkedInExtractionJob | null =
    jobs.find((j) => j.id === selectedJobId) ?? jobs[0] ?? null;

  const stats = useMemo(() => {
    const runningCount = jobs.filter((j) => j.status === 'Running').length;
    const totalRows = jobs.reduce((sum, j) => sum + j.records.length, 0);
    const totalBatches = jobs.reduce((sum, j) => sum + j.batchesCompleted, 0);
    return { runningCount, totalRows, totalBatches };
  }, [jobs]);

  function handlePresetColumns(presetKey: string) {
    const preset = EXCEL_PRESETS[presetKey];
    if (!preset) return;
    setExcelColumns([...preset.columns]);
    setTemplateFileName(undefined);
  }

  function handleDataTypeChange(nextType: LinkedInDataType) {
    setDataType(nextType);
    if (!templateFileName) {
      if (nextType === 'PEOPLE') setExcelColumns([...EXCEL_PRESETS.leads.columns]);
      else if (nextType === 'COMPANIES') setExcelColumns([...EXCEL_PRESETS.companies.columns]);
      else if (nextType === 'JOBS') setExcelColumns([...EXCEL_PRESETS.jobs.columns]);
      else setExcelColumns([...EXCEL_PRESETS.all.columns]);
    }
  }

  function handleAddColumn() {
    const trimmed = newColumnName.trim();
    if (!trimmed) return;
    if (!excelColumns.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setExcelColumns((prev) => [...prev, trimmed]);
    }
    setNewColumnName('');
  }

  function handleRemoveColumn(col: string) {
    if (excelColumns.length <= 1) return;
    setExcelColumns((prev) => prev.filter((c) => c !== col));
  }

  async function handleUploadExcelTemplate(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        setFeedback({ type: 'error', text: 'Uploaded Excel file has no sheets.' });
        return;
      }
      const ws = wb.Sheets[firstSheetName];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1 });
      const headerRow = Array.isArray(rows[0]) ? rows[0] : [];
      const extractedHeaders = headerRow
        .map((cell) => String(cell ?? '').trim())
        .filter((h) => h.length > 0 && h !== '#')
        .slice(0, 18);

      if (extractedHeaders.length === 0) {
        setFeedback({
          type: 'error',
          text: 'Could not detect column headers in row 1 of that Excel/CSV file.',
        });
        return;
      }
      setExcelColumns(extractedHeaders);
      setTemplateFileName(file.name);
      setFeedback({
        type: 'info',
        text: `Loaded ${extractedHeaders.length} Excel columns from "${file.name}". All extracted LinkedIn data will map directly into your sheet format.`,
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'Unable to read uploaded file. Please upload a valid .xlsx, .xls, or .csv template.',
      });
    } finally {
      e.target.value = '';
    }
  }

  async function handleStartJob(e: FormEvent) {
    e.preventDefault();
    if (!assignedToId || !targetQuery.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.createLinkedInJob({
        assignedToId,
        dataType,
        targetQuery: targetQuery.trim(),
        location: location.trim(),
        industry: industry.trim(),
        durationMinutes: Math.max(1, Math.min(480, Number(durationMinutes) || 5)),
        excelColumns,
        templateFileName,
      });
      onSnapshotUpdate(res.snapshot);
      setSelectedJobId(res.job.id);
      setTargetQuery('');
      setFeedback({
        type: 'info',
        text: `Assigned continuous ${res.job.durationMinutes}-minute LinkedIn extraction to ${res.job.assignedToName}. Batch #1 is collecting now.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to start LinkedIn extraction job.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleJobControl(
    action: 'pause' | 'resume' | 'stop' | 'batch' | 'delete',
    jobId: string
  ) {
    setFeedback(null);
    if (action === 'batch') setBatchRunningId(jobId);
    else setBusy(true);

    try {
      let snap: CompanySnapshot;
      if (action === 'pause') snap = (await api.pauseLinkedInJob(jobId)).snapshot;
      else if (action === 'resume') snap = (await api.resumeLinkedInJob(jobId)).snapshot;
      else if (action === 'stop') snap = (await api.stopLinkedInJob(jobId)).snapshot;
      else if (action === 'batch') snap = (await api.runLinkedInBatchNow(jobId)).snapshot;
      else snap = (await api.deleteLinkedInJob(jobId)).snapshot;
      onSnapshotUpdate(snap);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update extraction job.',
      });
    } finally {
      setBusy(false);
      setBatchRunningId(null);
    }
  }

  async function handleDownload(jobId: string, format: 'xlsx' | 'csv') {
    setFeedback(null);
    try {
      await api.downloadLinkedInExport(jobId, format);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Download failed.',
      });
    }
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-3.5 rounded-lg border text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-blue-50 border-blue-200 text-blue-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top 4-KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Employees Running Now</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {stats.runningCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Continuous timed extraction loops
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">LinkedIn Rows Collected</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {stats.totalRows}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Deduplicated public records ready
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Extraction Batches</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats.totalBatches}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Across {jobs.length} assigned job{jobs.length === 1 ? '' : 's'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Engine & Export Format</div>
          <div className="mt-1.5 text-sm font-semibold text-slate-900">
            Gemini Search · .XLSX / .CSV
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Uses server GEMINI_API_KEY (+ optional SERPER_API_KEY)
          </div>
        </div>
      </section>

      {/* Main Two-Column Workspace */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Assign Continuous LinkedIn Extraction Form */}
        <form
          onSubmit={handleStartJob}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="pb-3 border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-blue-600" />
              <span>Assign Continuous LinkedIn Extraction</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Assign an employee & work timer. They will continuously fetch public LinkedIn data in
              batches until the timer finishes and fill your exact Excel columns.
            </p>
          </div>

          {/* 1. Assign Employee */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Assign To Employee
            </label>
            <select
              required
              value={assignedToId}
              onChange={(e) => setAssignedToId(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
            >
              {activeEmployees.map((emp) => (
                <option key={emp.id} value={emp.id} disabled={emp.onLeave}>
                  {emp.id} · {emp.name} — {emp.title}
                  {emp.onLeave ? ' (On Leave)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* 2. LinkedIn Data Type */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              LinkedIn Data Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              {DATA_TYPE_OPTIONS.map((opt) => {
                const active = dataType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleDataTypeChange(opt.id)}
                    className={`p-2.5 rounded-md border text-left transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-slate-900'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[11px] text-slate-500 truncate">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Target Query, Location & Industry */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              LinkedIn Search Target / Keywords
            </label>
            <input
              type="text"
              required
              placeholder="e.g., SaaS Founders & CTOs, AI Startups, Digital Marketing Agencies"
              value={targetQuery}
              onChange={(e) => setTargetQuery(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
              <input
                type="text"
                placeholder="e.g., Bangalore, Dubai, USA"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Industry / Niche
              </label>
              <input
                type="text"
                placeholder="e.g., FinTech, SaaS, Healthcare"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>
          </div>

          {/* 4. Continuous Work Duration */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>Continuous Work Duration (Minutes)</span>
              </label>
              <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                {durationMinutes} min continuous
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_DURATIONS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setDurationMinutes(mins)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-mono transition-colors ${
                    durationMinutes === mins
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {mins}m
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={480}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Math.max(1, Number(e.target.value) || 1))}
                aria-label="Custom duration in minutes"
                className="w-20 h-8 px-2 rounded-md border border-slate-300 bg-white text-xs font-mono text-slate-900"
              />
            </div>
          </div>

          {/* 5. Custom Excel Column Format Builder + Template Upload */}
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-800">
                Your Excel Format Columns ({excelColumns.length})
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleUploadExcelTemplate}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-7 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1"
                >
                  <Upload className="w-3 h-3" />
                  <span>Upload My Excel Template</span>
                </button>
              </div>
            </div>

            {templateFileName && (
              <div className="text-[11px] text-emerald-700 font-medium">
                Using column structure imported from: {templateFileName}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {Object.entries(EXCEL_PRESETS).map(([key, p]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handlePresetColumns(key)}
                  className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-600"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5 p-2.5 rounded-md bg-slate-50 border border-slate-200 max-h-32 overflow-y-auto">
              {excelColumns.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => handleRemoveColumn(col)}
                  title="Click to remove column"
                  className="px-2 py-1 rounded bg-white border border-slate-200 hover:border-rose-300 hover:text-rose-700 text-xs text-slate-800 inline-flex items-center gap-1"
                >
                  <span>{col}</span>
                  <X className="w-3 h-3 text-slate-400" />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Add custom Excel column (e.g., Phone, Revenue, Notes)"
                value={newColumnName}
                onChange={(e) => setNewColumnName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddColumn();
                  }
                }}
                className="flex-1 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-900"
              />
              <button
                type="button"
                onClick={handleAddColumn}
                className="h-8 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Col</span>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || !targetQuery.trim() || !assignedToId}
            className="w-full h-10 rounded-md bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4" />
            <span>
              {busy
                ? 'Assigning & Starting...'
                : `Assign & Run Continuously (${durationMinutes} min)`}
            </span>
          </button>
        </form>

        {/* Right: Active & Completed Continuous Jobs + Live Excel Preview */}
        <div className="lg:col-span-7 space-y-5">
          {/* Assigned Jobs Strip */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Assigned LinkedIn Extraction Jobs ({jobs.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Employees run continuous batches on the server until their timer ends
                </p>
              </div>
              {hasRunningJobs && (
                <span className="text-xs font-mono text-blue-700 font-medium">
                  Auto-syncing live
                </span>
              )}
            </div>

            {jobs.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <div className="text-sm font-medium text-slate-800">
                  No LinkedIn extraction jobs assigned yet
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Pick an employee on the left, enter your LinkedIn target (People, Companies,
                  Jobs, or Posts), set a duration, and upload or customize your Excel format to
                  start continuous data collection.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {jobs.map((job) => {
                  const isSelected = selectedJob?.id === job.id;
                  const liveRemainingMs =
                    job.status === 'Running'
                      ? Math.max(0, new Date(job.endsAt).getTime() - nowTick)
                      : job.remainingMs;

                  return (
                    <div
                      key={job.id}
                      onClick={() => setSelectedJobId(job.id)}
                      className={`px-5 py-3.5 cursor-pointer transition-colors flex flex-wrap items-center justify-between gap-3 ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                          <span className="font-semibold text-slate-700">{job.id}</span>
                          <span className="text-slate-300">·</span>
                          <span
                            className={`font-semibold ${
                              job.status === 'Running'
                                ? 'text-blue-700'
                                : job.status === 'Completed'
                                  ? 'text-emerald-700'
                                  : job.status === 'Paused'
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                            }`}
                          >
                            {job.status}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500">{job.dataType}</span>
                        </div>
                        <div className="mt-0.5 text-sm font-medium text-slate-900 truncate">
                          {job.targetQuery}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            ({job.location})
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          Assigned to{' '}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectEmployee(job.assignedToId);
                            }}
                            className="font-medium text-blue-700 hover:underline"
                          >
                            {job.assignedToName} ({job.assignedToId})
                          </button>
                          {' · '}
                          <span className="font-mono tabular-nums">
                            {job.records.length} rows · {job.batchesCompleted} batches
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {job.status === 'Running' || job.status === 'Paused'
                            ? formatCountdown(liveRemainingMs)
                            : `${job.durationMinutes}m done`}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {job.status === 'Running'
                            ? 'time remaining'
                            : job.status === 'Paused'
                              ? 'paused timer'
                              : 'finished'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Selected Job Live Excel Data Table & Controls */}
          {selectedJob && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-mono text-slate-500">
                    {selectedJob.id} · {selectedJob.assignedToName} · {selectedJob.providerUsed}
                  </div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 truncate">
                    Live Excel Output ({selectedJob.records.length} rows ·{' '}
                    {selectedJob.excelColumns.length} columns)
                  </h3>
                </div>

                {/* Controls + Real Excel Downloads */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedJob.status === 'Running' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleJobControl('pause', selectedJob.id)}
                      className="h-8 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </button>
                  )}
                  {selectedJob.status === 'Paused' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleJobControl('resume', selectedJob.id)}
                      className="h-8 px-2.5 rounded-md bg-blue-600 hover:bg-blue-700 text-xs font-medium text-white inline-flex items-center gap-1"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Resume</span>
                    </button>
                  )}
                  {(selectedJob.status === 'Running' || selectedJob.status === 'Paused') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleJobControl('stop', selectedJob.id)}
                      className="h-8 px-2.5 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-medium text-rose-700 inline-flex items-center gap-1"
                    >
                      <Square className="w-3 h-3" />
                      <span>Stop</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={batchRunningId === selectedJob.id}
                    onClick={() => handleJobControl('batch', selectedJob.id)}
                    className="h-8 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        batchRunningId === selectedJob.id ? 'animate-spin' : ''
                      }`}
                    />
                    <span>Fetch Batch</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(selectedJob.id, 'xlsx')}
                    className="h-8 px-3 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(selectedJob.id, 'csv')}
                    className="h-8 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleJobControl('delete', selectedJob.id)}
                    className="h-8 px-2 rounded-md text-slate-400 hover:text-rose-600"
                    aria-label="Delete extraction job"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Dynamic Custom-Column Excel Table */}
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-3 font-mono">#</th>
                      {selectedJob.excelColumns.map((col) => (
                        <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                      <th className="py-2.5 px-3 whitespace-nowrap">Links</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {selectedJob.records.length === 0 ? (
                      <tr>
                        <td
                          colSpan={selectedJob.excelColumns.length + 2}
                          className="py-8 px-4 text-center text-slate-500"
                        >
                          {selectedJob.status === 'Running'
                            ? `${selectedJob.assignedToName} is actively searching public LinkedIn records via Google Search Grounding... First batch rows will appear here in a few seconds.`
                            : 'No records collected yet. Click Fetch Batch to collect rows.'}
                        </td>
                      </tr>
                    ) : (
                      selectedJob.records.map((rec, idx) => (
                        <tr key={rec.id} className="hover:bg-slate-50/70 align-top">
                          <td className="py-2.5 px-3 font-mono text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>
                          {selectedJob.excelColumns.map((col) => {
                            const val = rec.fields[col] ?? '—';
                            const isUrl = /^https?:\/\//i.test(val);
                            return (
                              <td
                                key={col}
                                className="py-2.5 px-3 text-slate-800 max-w-[220px] break-words"
                              >
                                {isUrl ? (
                                  <a
                                    href={val}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-blue-600 hover:underline inline-flex items-center gap-1"
                                  >
                                    <span className="truncate max-w-[160px]">{val}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                ) : (
                                  val
                                )}
                              </td>
                            );
                          })}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              {rec.linkedinUrl && (
                                <a
                                  href={rec.linkedinUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-blue-600 hover:underline font-medium"
                                >
                                  LinkedIn
                                </a>
                              )}
                              {rec.sourceUrl && (
                                <a
                                  href={rec.sourceUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-slate-500 hover:text-slate-800 hover:underline"
                                >
                                  Source
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Live Batch Activity Log */}
              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-600">
                  Live Employee Extraction Log
                </div>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {selectedJob.logs.slice(0, 12).map((log) => (
                    <div
                      key={log.id}
                      className="text-xs flex items-start justify-between gap-3"
                    >
                      <span
                        className={
                          log.level === 'error'
                            ? 'text-rose-700'
                            : log.level === 'success'
                              ? 'text-emerald-800'
                              : log.level === 'warning'
                                ? 'text-amber-800'
                                : 'text-slate-700'
                        }
                      >
                        {log.message}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                        {formatTimeShort(log.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
