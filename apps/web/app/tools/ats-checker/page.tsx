'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  FileSearch,
  FileText,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  ATS_HANDOFF_STORAGE_KEY,
  RESUME_DRAFT_STORAGE_KEY,
  SAMPLE_JOB_DESCRIPTIONS,
  SAMPLE_RESUME_SWE,
  normalizeResume,
  type MuxaroResume,
} from '@/lib/resume/types';
import { analyzeAtsResume, resumeToPlainText } from '@/lib/resume/ats-engine';
import {
  applyResumeFaultFix,
  autoRepairSafeResumeFaults,
  type ResumeFault,
} from '@/lib/resume/fault-detector';
import { extractStructuredResumeFromText, type ResumeParseDiagnostics } from '@/lib/resume/parser';

type DiagnosticTab = 'overview' | 'faults' | 'platforms' | 'keywords' | 'bullets' | 'parser';
type CheckFilter = 'all' | 'fail' | 'warn' | 'pass';

export default function AtsCheckerPage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [resumeText, setResumeText] = useState<string>(() => resumeToPlainText(SAMPLE_RESUME_SWE));
  const [linearStreamText, setLinearStreamText] = useState<string>(() => resumeToPlainText(SAMPLE_RESUME_SWE));
  const [parsedResume, setParsedResume] = useState<MuxaroResume>(SAMPLE_RESUME_SWE);
  const [targetTitle, setTargetTitle] = useState<string>(SAMPLE_JOB_DESCRIPTIONS[0].title);
  const [jobDesc, setJobDesc] = useState<string>(SAMPLE_JOB_DESCRIPTIONS[0].jd);
  const [diagnostics, setDiagnostics] = useState<ResumeParseDiagnostics | null>(null);
  const [fileSourceLabel, setFileSourceLabel] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<DiagnosticTab>('overview');
  const [checkFilter, setCheckFilter] = useState<CheckFilter>('all');
  const [parserStreamMode, setParserStreamMode] = useState<'smart' | 'linear'>('smart');
  const [parsing, setParsing] = useState<boolean>(false);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>('');

  const report = useMemo(
    () =>
      analyzeAtsResume({
        text: resumeText,
        resume: parsedResume,
        jobDescription: jobDesc,
        targetTitle,
        parseHints: diagnostics || undefined,
      }),
    [resumeText, parsedResume, jobDesc, targetTitle, diagnostics]
  );

  const handleUpload = async (file: File) => {
    setParsing(true);
    setStatusMsg('');
    try {
      const { parseResumeFileClient } = await import('@/lib/resume/parser');
      const result = await parseResumeFileClient(file);
      setResumeText(result.rawText);
      setLinearStreamText(result.linearStreamText);
      setParsedResume(result.structured);
      setDiagnostics(result.diagnostics);
      setFileSourceLabel(`${file.name} (${result.fileType.toUpperCase()})`);
      const ocrInfo = result.diagnostics.ocrUsed
        ? ` · Local Tesseract OCR (${result.diagnostics.ocrConfidence ?? '?'}% conf)`
        : '';
      setStatusMsg(
        `Parsed "${file.name}" (${result.pageCount} page${result.pageCount === 1 ? '' : 's'}${ocrInfo}).`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to parse file.');
    } finally {
      setParsing(false);
    }
  };

  const handleImportFromBuilder = () => {
    try {
      const saved = window.localStorage.getItem(RESUME_DRAFT_STORAGE_KEY);
      if (saved) {
        const draft = normalizeResume(JSON.parse(saved) as Partial<MuxaroResume>);
        const txt = resumeToPlainText(draft);
        setParsedResume(draft);
        setResumeText(txt);
        setLinearStreamText(txt);
        setDiagnostics(null);
        setFileSourceLabel('Resume Builder Draft');
        setStatusMsg('Loaded latest Resume Builder draft locally.');
        return;
      }
    } catch {}
    const txt = resumeToPlainText(SAMPLE_RESUME_SWE);
    setParsedResume(SAMPLE_RESUME_SWE);
    setResumeText(txt);
    setLinearStreamText(txt);
    setStatusMsg('Loaded sample Software Engineer resume.');
  };

  const handleSendToBuilder = () => {
    const structured =
      fileSourceLabel || !parsedResume.profile.name
        ? extractStructuredResumeFromText(resumeText)
        : parsedResume;
    try {
      window.localStorage.setItem(
        ATS_HANDOFF_STORAGE_KEY,
        JSON.stringify({
          resume: structured,
          jobDescription: jobDesc,
          targetTitle,
        })
      );
    } catch {}
    router.push('/tools/resume-builder');
  };

  const scoreRingColor =
    report.overallScore >= 82
      ? 'text-emerald-600 dark:text-emerald-400'
      : report.overallScore >= 65
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-rose-600 dark:text-rose-400';

  const failCount = report.checks.filter((c) => c.status === 'fail').length;
  const warnCount = report.checks.filter((c) => c.status === 'warn').length;
  const passCount = report.checks.filter((c) => c.status === 'pass').length;
  const visibleChecks =
    checkFilter === 'all' ? report.checks : report.checks.filter((c) => c.status === checkFilter);

  return (
    <div className="min-h-screen bg-base py-6 sm:py-8">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 space-y-5">
        {/* Top Bar */}
        <header className="ios-glass-card rounded-[22px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/tools"
              className="ios-glass-pill w-9 h-9 rounded-full inline-flex items-center justify-center text-content-secondary hover:text-content shrink-0"
              aria-label="Back to tools"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-display font-bold text-content tracking-[-0.02em]">
                  Multi-ATS Resume Checker &amp; Job Matcher
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">
                  <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                  <span>{report.checks.length} Checks · 6 ATS Simulators · OCR + Context Proof</span>
                </span>
              </div>
              <p className="text-xs text-content-secondary">
                Simulates Workday, Greenhouse, Lever, Taleo, iCIMS &amp; SuccessFactors with Hard/Soft/Semantic match &amp; XYZ grader
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleImportFromBuilder}
              className="ios-glass-pill h-9 px-3.5 rounded-full text-xs font-semibold text-content"
            >
              Import Builder Draft
            </button>
            <button
              type="button"
              onClick={handleSendToBuilder}
              className="h-9 px-4 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Fix &amp; Tailor in Builder</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Drag-Drop Upload / Resume Text + Target JD */}
          <section className="lg:col-span-5 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleUpload(f);
              }}
              className={`ios-glass-card rounded-[24px] p-5 space-y-3.5 transition-colors ${
                dragOver ? 'ring-2 ring-brand bg-brand/5' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-content flex items-center gap-2">
                  <FileText className="w-4 h-4 text-brand" aria-hidden="true" />
                  <span>1. Resume File or Text</span>
                </h2>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".pdf,.docx,.yaml,.yml,.json,.txt,.md"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUpload(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={parsing}
                  onClick={() => fileRef.current?.click()}
                  className="ios-glass-pill h-8 px-3 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                  <span>{parsing ? 'Parsing + OCR…' : 'Drop or Upload PDF/DOCX/YAML'}</span>
                </button>
              </div>

              {statusMsg && (
                <div className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">{statusMsg}</div>
              )}

              <textarea
                rows={9}
                value={resumeText}
                onChange={(e) => {
                  const val = e.target.value;
                  setResumeText(val);
                  setLinearStreamText(val);
                  setParsedResume(extractStructuredResumeFromText(val));
                  setDiagnostics(null);
                  setFileSourceLabel(null);
                }}
                placeholder="Drop a PDF (including Canva/scanned OCR), Word DOCX, RenderCV YAML, JSON Resume, or paste resume text..."
                className="w-full p-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.04] text-xs font-mono text-content leading-relaxed focus:outline-none focus:ring-2 focus:ring-focus"
              />
            </div>

            <div className="ios-glass-card rounded-[24px] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-content flex items-center gap-2">
                  <Target className="w-4 h-4 text-brand" aria-hidden="true" />
                  <span>2. Target Job Description</span>
                </h2>
                <div className="flex flex-wrap gap-1">
                  {SAMPLE_JOB_DESCRIPTIONS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setTargetTitle(s.title);
                        setJobDesc(s.jd);
                      }}
                      className="ios-glass-pill px-2.5 py-0.5 rounded-full text-[11px] font-medium text-content-secondary hover:text-content"
                    >
                      {s.id.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                value={targetTitle}
                onChange={(e) => setTargetTitle(e.target.value)}
                placeholder="Target Role Title (e.g., Senior Software Engineer)"
                className="w-full h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.04] text-xs text-content"
              />

              <textarea
                rows={7}
                value={jobDesc}
                onChange={(e) => setJobDesc(e.target.value)}
                placeholder="Paste job posting for Hard/Soft skill frequency gaps, priority ranking, and semantic cosine match..."
                className="w-full p-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.04] text-xs text-content leading-relaxed focus:outline-none focus:ring-2 focus:ring-focus"
              />
            </div>
          </section>

          {/* RIGHT: Multi-Dimensional Scoreboard & Deep Diagnostics */}
          <section className="lg:col-span-7 space-y-4">
            <div className="ios-glass-card rounded-[24px] p-5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-4 text-center sm:border-r border-line sm:pr-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
                  Composite ATS Score
                </div>
                <div className={`text-5xl font-display font-bold tabular-nums mt-1 ${scoreRingColor}`}>
                  {report.overallScore}
                  <span className="text-lg text-content-tertiary font-normal">/100</span>
                </div>
                <div className="text-xs text-content-secondary mt-1">
                  {report.overallScore >= 82
                    ? 'Top-Quartile ATS Fit'
                    : report.overallScore >= 65
                      ? 'Needs Targeted Keyword Tuning'
                      : 'High ATS Filter Risk'}
                </div>
                <div className="mt-2 text-[11px] font-mono text-content-tertiary">
                  {passCount} pass · {warnCount} warn · {failCount} fail
                </div>
              </div>

              <div className="sm:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border border-line bg-white/60 dark:bg-white/[0.04] p-3">
                  <div className="text-[11px] text-content-secondary">Structure Score</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-content">
                    {report.structureScore}/100
                  </div>
                </div>
                <div className="rounded-xl border border-line bg-white/60 dark:bg-white/[0.04] p-3">
                  <div className="text-[11px] text-content-secondary">Hard Skills Fit</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-content">
                    {report.hardMatchScore !== null ? `${report.hardMatchScore}%` : 'No JD'}
                  </div>
                </div>
                <div className="rounded-xl border border-line bg-white/60 dark:bg-white/[0.04] p-3">
                  <div className="text-[11px] text-content-secondary">Soft Skills Fit</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-content">
                    {report.softMatchScore !== null ? `${report.softMatchScore}%` : 'No JD'}
                  </div>
                </div>
                <div className="rounded-xl border border-line bg-white/60 dark:bg-white/[0.04] p-3">
                  <div className="text-[11px] text-content-secondary">Semantic Match</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-content">
                    {report.semanticSimilarityPct !== null ? `${report.semanticSimilarityPct}%` : '--'}
                  </div>
                </div>
                <div className="rounded-xl border border-line bg-white/60 dark:bg-white/[0.04] p-3">
                  <div className="text-[11px] text-content-secondary">Timeline Exp</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-content">
                    {report.candidateYears}y
                    {report.requiredYears ? ` / ${report.requiredYears}y` : ''}
                  </div>
                </div>
                <div className="rounded-xl border border-line bg-white/60 dark:bg-white/[0.04] p-3">
                  <div className="text-[11px] text-content-secondary">Word Count</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-content">
                    {report.wordCount}
                  </div>
                </div>
              </div>
            </div>

            {/* Simple Mode Verdict: Already Good / Add These / Improve These */}
            <div className="ios-glass-card rounded-[22px] p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 space-y-1">
                <div className="font-bold text-emerald-700 dark:text-emerald-300">Already Good</div>
                <p className="text-content-secondary leading-snug">
                  {passCount}/{report.checks.length} checks pass.{' '}
                  {report.matchedKeywords.length > 0
                    ? `Matched ${report.matchedKeywords.length} JD skills${
                        report.contextProofPct !== null ? ` (${report.contextProofPct}% proved in Experience)` : ''
                      }.`
                    : `${report.quantifiedMetricCount} metrics & ${report.actionVerbCount} strong verbs detected.`}
                </p>
              </div>
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 space-y-1">
                <div className="font-bold text-amber-700 dark:text-amber-300">Add These (Missing)</div>
                <p className="text-content-secondary leading-snug">
                  {report.missingKeywords.length > 0
                    ? `Missing JD skills: ${report.missingKeywords.slice(0, 5).join(', ')}${
                        report.missingKeywords.length > 5 ? ` (+${report.missingKeywords.length - 5} more)` : ''
                      }.`
                    : 'Zero missing JD terms detected — great keyword coverage!'}
                </p>
              </div>
              <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-3 space-y-1">
                <div className="font-bold text-rose-700 dark:text-rose-300">Improve These First</div>
                <p className="text-content-secondary leading-snug">
                  {report.tips.length > 0
                    ? report.tips.slice(0, 2).map((t) => t.category).join(' & ') + ': ' + report.tips[0].message
                    : 'No critical structural blockers — ready to export & apply.'}
                </p>
              </div>
            </div>

            {/* Diagnostic Tabs */}
            <div className="ios-glass-card rounded-[24px] p-5 space-y-4">
              <div className="flex flex-wrap gap-1.5 border-b border-line pb-3">
                {(
                  [
                    { id: 'overview', label: `${report.checks.length} Checks (${failCount} fail)` },
                    { id: 'faults', label: `Faults (${report.faultReport.faults.length}) · ${report.faultReport.healthGrade}` },
                    { id: 'platforms', label: '6 ATS Simulators' },
                    { id: 'keywords', label: `JD Matrix (${report.missingKeywords.length} missing)` },
                    { id: 'bullets', label: `Bullet Grader (${report.bulletAudits.length})` },
                    { id: 'parser', label: 'Parser & Fonts' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      activeTab === t.id
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-sm'
                        : 'ios-glass-pill text-content-secondary hover:text-content'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* TAB 1: 7 RUBRIC BARS + 28 TECHNICAL CHECKS */}
              {activeTab === 'overview' && (
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    {report.categories.map((cat) => {
                      const pct = Math.round((cat.score / cat.max) * 100);
                      return (
                        <div key={cat.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-content">{cat.key}</span>
                            <span className="font-mono text-content-secondary tabular-nums">
                              {cat.score}/{cat.max} — {cat.detail}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-black/[0.07] dark:bg-white/[0.1] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                cat.status === 'pass'
                                  ? 'bg-emerald-500'
                                  : cat.status === 'warn'
                                    ? 'bg-amber-500'
                                    : 'bg-rose-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Filterable 28-Check Audit Matrix */}
                  <div className="pt-4 border-t border-line space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-content">{report.checks.length}-Point Parsing &amp; Recruiter Audit</h3>
                      <div className="flex gap-1 text-[11px]">
                        {(
                          [
                            { id: 'all', label: `All (${report.checks.length})` },
                            { id: 'fail', label: `Fail (${failCount})` },
                            { id: 'warn', label: `Warn (${warnCount})` },
                            { id: 'pass', label: `Pass (${passCount})` },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setCheckFilter(f.id)}
                            className={`px-2.5 py-0.5 rounded-full font-semibold ${
                              checkFilter === f.id
                                ? 'bg-brand text-white'
                                : 'ios-glass-pill text-content-secondary'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {visibleChecks.map((chk) => (
                        <div
                          key={chk.id}
                          className="rounded-xl border border-line bg-white/65 dark:bg-white/[0.03] p-2.5 flex items-start gap-2"
                        >
                          {chk.status === 'pass' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          ) : chk.status === 'warn' ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-content truncate">{chk.label}</div>
                            <div className="text-[11px] text-content-secondary">{chk.detail}</div>
                            {chk.fixHint && (
                              <div className="text-[11px] text-brand mt-0.5">{chk.fixHint}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 1B: ADVANCED FAULT DETECTOR & 1-CLICK AUTO-REPAIR */}
              {activeTab === 'faults' && (
                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white/60 dark:bg-white/[0.03] p-3">
                    <div className="space-y-0.5">
                      <div className="font-bold text-content">
                        Resume Health Grade {report.faultReport.healthGrade} · {report.faultReport.faults.length} Fault(s) Found
                      </div>
                      <div className="text-[11px] text-content-secondary">
                        Detects [X%]/[90%] placeholders, location strings inside bullets, split project bullets, OCR typos, lowercase acronyms &amp; duplicate links.
                      </div>
                    </div>
                    {report.faultReport.autoFixableCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const base =
                            parsedResume.profile.name ? parsedResume : extractStructuredResumeFromText(resumeText);
                          const { resume: fixed, fixesApplied } = autoRepairSafeResumeFaults(base, {
                            targetTitle,
                            matchedKeywords: report.matchedKeywords,
                          });
                          if (fixesApplied > 0) {
                            setParsedResume(fixed);
                            const nextPlain = resumeToPlainText(fixed);
                            setResumeText(nextPlain);
                            setLinearStreamText(nextPlain);
                            setStatusMsg(`Auto-repaired ${fixesApplied} structural/prose fault(s) in ATS Checker.`);
                          }
                        }}
                        className="h-8 px-3 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold text-[11px]"
                      >
                        Auto-Fix All ({report.faultReport.autoFixableCount})
                      </button>
                    )}
                  </div>

                  {report.faultReport.faults.length === 0 ? (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-emerald-700 dark:text-emerald-300 font-medium">
                      Zero structural, placeholder, or OCR faults detected (Health Grade A).
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {report.faultReport.faults.map((fault: ResumeFault) => (
                        <div
                          key={fault.id}
                          className={`rounded-xl border p-3 flex items-start justify-between gap-3 ${
                            fault.severity === 'critical'
                              ? 'border-rose-500/35 bg-rose-500/5'
                              : fault.severity === 'warning'
                                ? 'border-amber-500/30 bg-amber-500/5'
                                : 'border-line bg-white/65 dark:bg-white/[0.03]'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 text-[10.5px] font-mono">
                              <span
                                className={`uppercase font-bold ${
                                  fault.severity === 'critical'
                                    ? 'text-rose-600'
                                    : fault.severity === 'warning'
                                      ? 'text-amber-600'
                                      : 'text-blue-600'
                                }`}
                              >
                                {fault.severity}
                              </span>
                              <span className="text-content-tertiary">{fault.location}</span>
                            </div>
                            <div className="font-bold text-content">{fault.title}</div>
                            <p className="text-[11px] text-content-secondary">{fault.explanation}</p>
                            {fault.evidence && (
                              <div className="text-[10.5px] font-mono text-content-tertiary truncate max-w-[540px]">
                                &ldquo;{fault.evidence}&rdquo;
                              </div>
                            )}
                          </div>
                          {fault.autoFixable && (
                            <button
                              type="button"
                              onClick={() => {
                                const base =
                                  parsedResume.profile.name ? parsedResume : extractStructuredResumeFromText(resumeText);
                                const fixed = applyResumeFaultFix(base, fault, {
                                  targetTitle,
                                  matchedKeywords: report.matchedKeywords,
                                });
                                setParsedResume(fixed);
                                const nextPlain = resumeToPlainText(fixed);
                                setResumeText(nextPlain);
                                setLinearStreamText(nextPlain);
                                setStatusMsg(`Applied fix: ${fault.title}.`);
                              }}
                              className="shrink-0 h-7 px-2.5 rounded-full border border-line bg-white dark:bg-zinc-900 text-brand font-semibold text-[11px] hover:border-brand"
                            >
                              {fault.fixLabel || 'Fix'}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: 6 ATS SIMULATORS WITH PARSED RECORD OUTPUT */}
              {activeTab === 'platforms' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {report.platformSimulations.map((sim) => (
                    <div
                      key={sim.name}
                      className="rounded-2xl border border-line bg-white/65 dark:bg-white/[0.04] p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-content text-sm">{sim.name}</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-mono font-bold text-[11px] ${
                            sim.status === 'Pass'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : sim.status === 'Caution'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {sim.score}% {sim.status}
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-brand">{sim.focus}</div>
                      <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-line/60 p-2.5 font-mono text-[10.5px] space-y-1 text-content-secondary">
                        <div>Name: <span className="text-content">{sim.extractedFields.candidateName}</span></div>
                        <div>Email: <span className="text-content">{sim.extractedFields.emailDetected}</span></div>
                        <div>Phone: <span className="text-content">{sim.extractedFields.phoneDetected}</span></div>
                        <div>Role: <span className="text-content">{sim.extractedFields.currentRole}</span></div>
                        <div>Timeline: <span className="text-content">{sim.extractedFields.yearsExperience}</span></div>
                        <div>Skills: <span className="text-content">{sim.extractedFields.skillsCaptured}</span></div>
                      </div>
                      {sim.extractedFields.riskFlags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {sim.extractedFields.riskFlags.map((rf, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[10.5px]"
                            >
                              {rf}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* TAB 3: JOBSCAN-STYLE KEYWORD FREQUENCY & PRIORITY MATRIX */}
              {activeTab === 'keywords' && (
                <div className="space-y-4 text-xs">
                  {report.keywordAnalysis.length === 0 ? (
                    <p className="text-content-secondary">
                      Paste a target Job Description on the left to generate a prioritized keyword frequency table.
                    </p>
                  ) : (
                    <>
                      <div className="overflow-x-auto rounded-xl border border-line">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-black/[0.04] dark:bg-white/[0.05] text-[11px] uppercase text-content-secondary">
                            <tr>
                              <th className="py-2 px-3">Keyword / Skill</th>
                              <th className="py-2 px-2">Type</th>
                              <th className="py-2 px-2">Priority</th>
                              <th className="py-2 px-2 text-center">JD / Res</th>
                              <th className="py-2 px-3">Context Proof</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line">
                            {report.keywordAnalysis.map((item) => (
                              <tr key={item.term} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                                <td className="py-2 px-3 font-mono font-semibold text-content">
                                  {item.term}
                                  {item.matchedAliases.length > 0 && item.matchedAliases[0] !== item.term && (
                                    <span className="ml-1.5 text-[10px] font-normal text-content-tertiary">
                                      ({item.matchedAliases[0]})
                                    </span>
                                  )}
                                  {item.evidenceSnippet && (
                                    <div className="text-[10px] font-sans font-normal text-content-tertiary truncate max-w-[230px]">
                                      &ldquo;{item.evidenceSnippet}&rdquo;
                                    </div>
                                  )}
                                </td>
                                <td className="py-2 px-2 capitalize text-content-secondary">{item.category}</td>
                                <td className="py-2 px-2">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                      item.priority === 'must-have'
                                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                        : item.priority === 'high'
                                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                          : 'bg-zinc-500/15 text-content-secondary'
                                    }`}
                                  >
                                    {item.priority}
                                  </span>
                                </td>
                                <td className="py-2 px-2 text-center font-mono tabular-nums">
                                  {item.jdCount} / {item.resumeCount}
                                </td>
                                <td className="py-2 px-3">
                                  {!item.matched ? (
                                    <span className="text-rose-600 dark:text-rose-400 font-semibold">Missing</span>
                                  ) : item.inExperience ? (
                                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Exp Bullet ✓</span>
                                  ) : item.inSummary ? (
                                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Summary ✓</span>
                                  ) : (
                                    <span className="text-amber-600 dark:text-amber-400 font-semibold">Skills Only ⚠</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {report.discoveredAcronyms.length > 0 && (
                        <div className="text-[11px] text-content-secondary">
                          <span className="font-semibold text-content">Dynamic Acronym Pairs Linked: </span>
                          {report.discoveredAcronyms.map((a) => `${a.phrase} (${a.acronym.toUpperCase()})`).join(' · ')}
                        </div>
                      )}

                      {report.missingKeywords.length > 0 && (
                        <div className="flex items-center justify-between rounded-xl border border-brand/30 bg-brand/5 p-3">
                          <span className="text-content">
                            Want to insert these <strong>{report.missingKeywords.length}</strong> missing skills in one click?
                          </span>
                          <button
                            type="button"
                            onClick={handleSendToBuilder}
                            className="px-3 py-1.5 rounded-full bg-brand text-white font-semibold text-[11px]"
                          >
                            Open in Resume Builder
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB 4: RESUME WORDED LINE-BY-LINE BULLET GRADER + XYZ REWRITE PREVIEW */}
              {activeTab === 'bullets' && (
                <div className="space-y-3 text-xs">
                  {report.bulletAudits.length === 0 ? (
                    <p className="text-content-secondary">
                      No bullet lines found. Add bulleted work achievements (`- ...`) to inspect verb strength, XYZ metrics, and rewrite suggestions.
                    </p>
                  ) : (
                    report.bulletAudits.map((b, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-line bg-white/65 dark:bg-white/[0.04] p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-content font-medium leading-snug">{b.bullet}</span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-mono font-bold text-[11px] shrink-0 ${
                              b.score >= 85
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {b.score}/100
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[10.5px] font-mono">
                          <span className={b.hasActionVerb ? 'text-emerald-600' : 'text-rose-600'}>
                            Verb: {b.hasActionVerb ? '✓' : '✗'}
                          </span>
                          <span>·</span>
                          <span className={b.hasMetric ? 'text-emerald-600' : 'text-rose-600'}>
                            Metric: {b.hasMetric ? '✓' : '✗'}
                          </span>
                          <span>·</span>
                          <span className="text-content-secondary">{b.wordCount} words</span>
                        </div>
                        {b.suggestion && (
                          <div className="text-[11px] text-amber-700 dark:text-amber-300">
                            {b.suggestion}
                          </div>
                        )}
                        {b.score < 90 && (
                          <div className="rounded-lg border border-brand/25 bg-brand/5 p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-content">
                            <div className="flex-1 min-w-[200px]">
                              <span className="font-semibold text-brand">AI Clean Rewrite: </span>
                              {b.rewriteExample}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const updated = resumeText.replace(b.bullet, b.rewriteExample);
                                setResumeText(updated);
                                setLinearStreamText(updated);
                                setParsedResume(extractStructuredResumeFromText(updated));
                                setStatusMsg('Applied clean XYZ bullet rewrite to resume.');
                              }}
                              className="shrink-0 px-2.5 py-1 rounded-full bg-brand text-white font-semibold text-[10.5px]"
                            >
                              Apply Rewrite
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 5: OPENRESUME DUAL PARSER READING ORDER & TELEMETRY */}
              {activeTab === 'parser' && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div className="rounded-xl border border-line p-2.5">
                      <div className="text-[10px] text-content-secondary">Readability / Passive</div>
                      <div className="font-bold font-mono">
                        Flesch {report.readability.fleschEase} · {report.readability.passiveVoicePct}% pass.
                      </div>
                    </div>
                    <div className="rounded-xl border border-line p-2.5">
                      <div className="text-[10px] text-content-secondary">PDF Fonts Detected</div>
                      <div className="font-bold font-mono truncate">
                        {report.detectedFonts.length ? report.detectedFonts.join(', ') : 'Plain Text / N/A'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-line p-2.5">
                      <div className="text-[10px] text-content-secondary">PDF Links</div>
                      <div className="font-bold font-mono">
                        {report.linkAnnotationCount} clickable link(s)
                      </div>
                    </div>
                    {diagnostics && (
                      <>
                        <div className="rounded-xl border border-line p-2.5">
                          <div className="text-[10px] text-content-secondary">Column Gaps</div>
                          <div className="font-bold font-mono">{diagnostics.multiColumnGapCount}</div>
                        </div>
                        <div className="rounded-xl border border-line p-2.5">
                          <div className="text-[10px] text-content-secondary">Header/Footer Trap</div>
                          <div className="font-bold font-mono flex items-center gap-1">
                            {diagnostics.contactInHeaderFooter ? (
                              <>
                                <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                                <span className="text-rose-600">Contact Trapped</span>
                              </>
                            ) : (
                              'Clean Body'
                            )}
                          </div>
                        </div>
                        <div className="rounded-xl border border-line p-2.5">
                          <div className="text-[10px] text-content-secondary">DOCX Tables / PUA</div>
                          <div className="font-bold font-mono">
                            {diagnostics.tableCount} tbl · {diagnostics.puaGlyphCount} icon
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-content-secondary">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-content">
                      <FileSearch className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                      <span>Extracted ATS Stream</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setParserStreamMode('smart')}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                          parserStreamMode === 'smart'
                            ? 'bg-brand text-white'
                            : 'ios-glass-pill text-content-secondary'
                        }`}
                      >
                        Smart Reading Order
                      </button>
                      <button
                        type="button"
                        onClick={() => setParserStreamMode('linear')}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                          parserStreamMode === 'linear'
                            ? 'bg-brand text-white'
                            : 'ios-glass-pill text-content-secondary'
                        }`}
                      >
                        Raw Linear Stream (Legacy ATS)
                      </button>
                    </div>
                  </div>

                  <pre className="p-3.5 rounded-xl bg-zinc-950 text-zinc-100 font-mono text-[11px] overflow-x-auto max-h-[380px] whitespace-pre-wrap leading-relaxed">
                    {parserStreamMode === 'smart' ? resumeText : linearStreamText}
                  </pre>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
