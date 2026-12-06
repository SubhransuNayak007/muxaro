'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FileText,
  Layers,
  Link2,
  Mail,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Upload,
  Wand2,
  Wrench,
} from 'lucide-react';
import {
  ALL_SECTION_KEYS,
  ATS_HANDOFF_STORAGE_KEY,
  DEFAULT_RESUME_SETTINGS,
  RESUME_DRAFT_STORAGE_KEY,
  RESUME_JD_STORAGE_KEY,
  RESUME_JOB_TRACKER_STORAGE_KEY,
  RESUME_VERSIONS_STORAGE_KEY,
  SAMPLE_JOB_DESCRIPTIONS,
  SAMPLE_RESUME_FINANCE,
  SAMPLE_RESUME_PM,
  SAMPLE_RESUME_SWE,
  normalizeResume,
  type MuxaroResume,
  type ResumeSectionKey,
  type ResumeTemplateId,
  type ResumeVersionRecord,
  type TrackedJobRecord,
} from '@/lib/resume/types';
import { analyzeAtsResume, auditBullet, resumeToPlainText } from '@/lib/resume/ats-engine';
import {
  applyResumeFaultFix,
  autoRepairSafeResumeFaults,
  type ResumeFault,
} from '@/lib/resume/fault-detector';
import { aiPolishBullet, aiTailorSummary } from '@/lib/resume/ai-assist';
import {
  estimateResumePageBudget,
  generateCoverLetterAndOutreach,
  normalizeAllResumeDates,
} from '@/lib/resume/tailor';

type EditorTab = 'profile' | 'experience' | 'skills' | 'education' | 'tailor' | 'style';

const SECTION_LABELS: Record<ResumeSectionKey, string> = {
  summary: 'Summary',
  experience: 'Work Experience',
  projects: 'Projects',
  skills: 'Technical Skills',
  education: 'Education',
  certifications: 'Certifications',
  awards: 'Honors & Awards',
  publications: 'Publications',
};

const TEMPLATE_PRESETS: ReadonlyArray<{
  id: ResumeTemplateId;
  name: string;
  desc: string;
}> = [
  { id: 'jake', name: "Jake's Classic", desc: 'Centered header + sharp hairline rules' },
  { id: 'ivy', name: 'Ivy Executive', desc: 'Harvard serif elegance for leadership/finance' },
  { id: 'modern', name: 'Modern Tech', desc: 'Accent section dividers & crisp hierarchy' },
  { id: 'compact', name: 'Compact 1-Pg', desc: 'Tight margins built to fit dense CVs' },
  { id: 'minimal', name: 'FlowCV Minimal', desc: 'Ultra-clean whitespace, zero divider clutter' },
  { id: 'academic', name: 'Academic CV', desc: 'Research & publications-ready serif flow' },
];

const ACCENT_PRESETS = ['#1E4ED8', '#0F172A', '#059669', '#7C3AED', '#B45309', '#0E7490'];

function triggerBlobDownload(bytes: Uint8Array | string, filename: string, mime: string) {
  const part: BlobPart =
    typeof bytes === 'string'
      ? bytes
      : (new Uint8Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)) as BlobPart);
  const blob = new Blob([part], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function swapItems<T>(arr: T[], idxA: number, idxB: number): T[] {
  if (idxA < 0 || idxB < 0 || idxA >= arr.length || idxB >= arr.length) return arr;
  const copy = [...arr];
  const tmp = copy[idxA];
  copy[idxA] = copy[idxB];
  copy[idxB] = tmp;
  return copy;
}

function AutoResizeTextarea({
  value,
  onChange,
  placeholder,
  className = '',
  style,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(20, el.scrollHeight)}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      placeholder={placeholder}
      style={style}
      onChange={(e) => {
        onChange(e.target.value);
        e.target.style.height = 'auto';
        e.target.style.height = `${Math.max(20, e.target.scrollHeight)}px`;
      }}
      className={`overflow-hidden resize-none ${className}`}
    />
  );
}

export default function ResumeBuilderPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [resume, setResume] = useState<MuxaroResume>(SAMPLE_RESUME_SWE);
  const [targetTitle, setTargetTitle] = useState<string>(SAMPLE_JOB_DESCRIPTIONS[0].title);
  const [companyName, setCompanyName] = useState<string>(SAMPLE_JOB_DESCRIPTIONS[0].company);
  const [jobDesc, setJobDesc] = useState<string>(SAMPLE_JOB_DESCRIPTIONS[0].jd);

  const [versions, setVersions] = useState<ResumeVersionRecord[]>([]);
  const [activeVersionId, setActiveVersionId] = useState<string>('default');
  const [trackedJobs, setTrackedJobs] = useState<TrackedJobRecord[]>([]);
  const [outreachMode, setOutreachMode] = useState<'coverLetter' | 'recruiterEmail' | 'linkedinNote'>('coverLetter');

  const [activeTab, setActiveTab] = useState<EditorTab>('profile');
  const [previewEditMode, setPreviewEditMode] = useState<boolean>(true);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [showFaultPanel, setShowFaultPanel] = useState<boolean>(true);
  const [aiBusyKey, setAiBusyKey] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [hydrated, setHydrated] = useState(false);

  const toggleSelectKey = (key: string) => {
    setSelectedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const deleteSelectedOnPreview = () => {
    if (!selectedKeys.length) return;
    const set = new Set(selectedKeys);
    setResume((prev) => ({
      ...prev,
      experience: prev.experience.filter((e) => !set.has(`exp:${e.id}`)),
      projects: prev.projects.filter((p) => !set.has(`proj:${p.id}`)),
      skills: prev.skills.filter((s) => !set.has(`sk:${s.id}`)),
      education: prev.education.filter((ed) => !set.has(`edu:${ed.id}`)),
      certifications: prev.certifications.filter((_, i) => !set.has(`cert:${i}`)),
      awards: (prev.awards || []).filter((_, i) => !set.has(`award:${i}`)),
      publications: (prev.publications || []).filter((pb) => !set.has(`pub:${pb.id}`)),
    }));
    setStatusMsg(`Deleted ${selectedKeys.length} selected item(s) directly from preview.`);
    setSelectedKeys([]);
  };

  // Hydrate saved draft, versions, job tracker, or ATS Checker handoff on mount
  useEffect(() => {
    try {
      const savedVersionsRaw = window.localStorage.getItem(RESUME_VERSIONS_STORAGE_KEY);
      if (savedVersionsRaw) {
        const parsedV = JSON.parse(savedVersionsRaw) as ResumeVersionRecord[];
        if (Array.isArray(parsedV)) setVersions(parsedV);
      }

      const savedJobsRaw = window.localStorage.getItem(RESUME_JOB_TRACKER_STORAGE_KEY);
      if (savedJobsRaw) {
        const parsedJ = JSON.parse(savedJobsRaw) as TrackedJobRecord[];
        if (Array.isArray(parsedJ)) setTrackedJobs(parsedJ);
      }

      const handoffRaw = window.localStorage.getItem(ATS_HANDOFF_STORAGE_KEY);
      if (handoffRaw) {
        const handoff = JSON.parse(handoffRaw) as {
          resume?: Partial<MuxaroResume>;
          jobDescription?: string;
          targetTitle?: string;
        };
        if (handoff.resume) {
          setResume(normalizeResume(handoff.resume));
          setStatusMsg('Imported parsed resume and JD from ATS Checker.');
        }
        if (handoff.jobDescription) setJobDesc(handoff.jobDescription);
        if (handoff.targetTitle) setTargetTitle(handoff.targetTitle);
        window.localStorage.removeItem(ATS_HANDOFF_STORAGE_KEY);
        setHydrated(true);
        return;
      }

      const draftRaw = window.localStorage.getItem(RESUME_DRAFT_STORAGE_KEY);
      if (draftRaw) {
        const parsed = JSON.parse(draftRaw) as Partial<MuxaroResume>;
        if (parsed?.profile) setResume(normalizeResume(parsed));
      }
      const savedJd = window.localStorage.getItem(RESUME_JD_STORAGE_KEY);
      if (savedJd !== null) setJobDesc(savedJd);
    } catch {
      // keep sample defaults cleanly
    }
    setHydrated(true);
  }, []);

  // Auto-save active draft + versions + tracker locally
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(RESUME_DRAFT_STORAGE_KEY, JSON.stringify(resume));
      window.localStorage.setItem(RESUME_JD_STORAGE_KEY, jobDesc);
      window.localStorage.setItem(RESUME_VERSIONS_STORAGE_KEY, JSON.stringify(versions));
      window.localStorage.setItem(RESUME_JOB_TRACKER_STORAGE_KEY, JSON.stringify(trackedJobs));
    } catch {
      // ignore storage quota limits
    }
  }, [resume, jobDesc, versions, trackedJobs, hydrated]);

  const plainText = useMemo(() => resumeToPlainText(resume), [resume]);
  const liveAts = useMemo(
    () =>
      analyzeAtsResume({
        text: plainText,
        resume,
        jobDescription: jobDesc,
        targetTitle,
      }),
    [plainText, resume, jobDesc, targetTitle]
  );

  const pageBudget = useMemo(() => estimateResumePageBudget(resume), [resume]);
  const outreach = useMemo(
    () =>
      generateCoverLetterAndOutreach(resume, {
        targetTitle,
        companyName,
        matchedKeywords: liveAts.matchedKeywords,
        missingKeywords: liveAts.missingKeywords,
      }),
    [resume, targetTitle, companyName, liveAts.matchedKeywords, liveAts.missingKeywords]
  );

  const stemName = (resume.profile.name || 'muxaro-resume')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const faultReport = liveAts.faultReport;

  const handleSmartTailorSummary = async () => {
    setAiBusyKey('summary');
    try {
      const res = await aiTailorSummary({
        resume,
        targetTitle,
        matchedKeywords: liveAts.matchedKeywords,
        missingKeywords: liveAts.missingKeywords,
        jobDescription: jobDesc,
      });
      setResume((p) => ({ ...p, profile: { ...p.profile, summary: res.text } }));
      setStatusMsg(`Drafted grounded summary via ${res.engineLabel}.`);
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleSmartPolishBullet = async (expId: string, bIdx: number, bulletText: string, roleTitle?: string, company?: string) => {
    const busyId = `bul:${expId}:${bIdx}`;
    setAiBusyKey(busyId);
    try {
      const res = await aiPolishBullet({
        bullet: bulletText,
        roleTitle,
        company,
        targetTitle,
        missingKeyword: liveAts.missingKeywords[0],
      });
      setResume((p) => ({
        ...p,
        experience: p.experience.map((it) =>
          it.id === expId
            ? { ...it, bullets: it.bullets.map((old, bi) => (bi === bIdx ? res.text : old)) }
            : it
        ),
      }));
      setStatusMsg(`Polished bullet via ${res.engineLabel}.`);
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleFixFault = (fault: ResumeFault) => {
    setResume((prev) =>
      applyResumeFaultFix(prev, fault, {
        targetTitle,
        matchedKeywords: liveAts.matchedKeywords,
      })
    );
    setStatusMsg(`Fixed: ${fault.title}.`);
  };

  const handleFixAllFaults = () => {
    const result = autoRepairSafeResumeFaults(resume, {
      targetTitle,
      matchedKeywords: liveAts.matchedKeywords,
    });
    if (result.fixesApplied > 0) {
      setResume(result.resume);
      setStatusMsg(`Auto-repaired ${result.fixesApplied} structural & prose fault(s).`);
    } else {
      setStatusMsg('No auto-fixable faults remaining.');
    }
  };

  const handleImportFile = async (file: File) => {
    setStatusMsg('Parsing file locally...');
    try {
      const { parseResumeFileClient } = await import('@/lib/resume/parser');
      const parsed = await parseResumeFileClient(file);
      setResume(parsed.structured);
      const ocrNote = parsed.diagnostics.ocrUsed
        ? ` via local OCR (${parsed.diagnostics.ocrConfidence ?? '?'}% conf)`
        : '';
      setStatusMsg(`Imported "${file.name}" (${parsed.fileType.toUpperCase()}${ocrNote}) locally.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to parse resume file.');
    }
  };

  const handleExportPdf = async () => {
    setExporting('pdf');
    try {
      const { exportResumePdfWithMeta } = await import('@/lib/resume/exporters');
      const { bytes, pageCount } = await exportResumePdfWithMeta(resume);
      triggerBlobDownload(bytes, `${stemName}-ats-resume.pdf`, 'application/pdf');
      setStatusMsg(`Exported ${pageCount}-page vector ATS PDF with clickable links.`);
    } finally {
      setExporting(null);
    }
  };

  const handleExportDocx = async () => {
    setExporting('docx');
    try {
      const { exportResumeDocx } = await import('@/lib/resume/exporters');
      const bytes = await exportResumeDocx(resume);
      triggerBlobDownload(
        bytes,
        `${stemName}-resume.docx`,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      setStatusMsg('Exported styled Word (.docx) with right-aligned dates & borders.');
    } finally {
      setExporting(null);
    }
  };

  const handleExportTextFormat = async (kind: 'json' | 'jsonresume' | 'yaml' | 'md' | 'tex' | 'txt') => {
    const exp = await import('@/lib/resume/exporters');
    if (kind === 'json') {
      triggerBlobDownload(exp.exportResumeJson(resume), `${stemName}.muxaro.json`, 'application/json');
    } else if (kind === 'jsonresume') {
      triggerBlobDownload(exp.exportResumeJsonResume(resume), `${stemName}.resume.json`, 'application/json');
    } else if (kind === 'yaml') {
      triggerBlobDownload(exp.exportResumeYaml(resume), `${stemName}.rendercv.yaml`, 'text/yaml');
    } else if (kind === 'tex') {
      triggerBlobDownload(exp.exportResumeLatex(resume), `${stemName}.tex`, 'application/x-tex');
    } else if (kind === 'txt') {
      triggerBlobDownload(plainText, `${stemName}.txt`, 'text/plain');
    } else {
      triggerBlobDownload(exp.exportResumeMarkdown(resume), `${stemName}.md`, 'text/markdown');
    }
    setStatusMsg(`Exported ${kind.toUpperCase()} file.`);
  };

  const handleForkVersion = () => {
    const label = targetTitle.trim() || `Tailored v${versions.length + 1}`;
    const newRec: ResumeVersionRecord = {
      id: `ver-${Date.now()}`,
      name: `${label}${companyName ? ` @ ${companyName}` : ''}`,
      targetTitle,
      jobDescription: jobDesc,
      updatedAt: new Date().toISOString(),
      resume: normalizeResume(resume),
    };
    setVersions((prev) => [newRec, ...prev].slice(0, 12));
    setActiveVersionId(newRec.id);
    setStatusMsg(`Saved resume snapshot "${newRec.name}".`);
  };

  const handleSaveJobToTracker = () => {
    const rec: TrackedJobRecord = {
      id: `job-${Date.now()}`,
      company: companyName.trim() || 'Target Company',
      title: targetTitle.trim() || 'Target Role',
      status: 'saved',
      jd: jobDesc,
      linkedVersionId: activeVersionId !== 'default' ? activeVersionId : undefined,
      updatedAt: new Date().toISOString(),
    };
    setTrackedJobs((prev) => [rec, ...prev].slice(0, 30));
    setStatusMsg(`Tracked "${rec.title}" at ${rec.company}.`);
  };

  const addMissingKeywordToSkills = (kw: string) => {
    setResume((prev) => {
      const nextSkills = prev.skills.length
        ? prev.skills.map((grp, idx) =>
            idx === 0 && !grp.items.some((i) => i.toLowerCase() === kw.toLowerCase())
              ? { ...grp, items: [...grp.items, kw] }
              : grp
          )
        : [{ id: 'sk-1', group: 'Core Skills', items: [kw] }];
      return { ...prev, skills: nextSkills };
    });
    setStatusMsg(`Added "${kw}" to skills.`);
  };

  const toggleSectionVisibility = (sec: ResumeSectionKey) => {
    setResume((prev) => {
      const hidden = new Set(prev.settings.hiddenSections);
      if (hidden.has(sec)) hidden.delete(sec);
      else hidden.add(sec);
      return {
        ...prev,
        settings: { ...prev.settings, hiddenSections: [...hidden] },
      };
    });
  };

  const moveSectionOrder = (sec: ResumeSectionKey, dir: -1 | 1) => {
    setResume((prev) => {
      const idx = prev.settings.sectionOrder.indexOf(sec);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.settings.sectionOrder.length) return prev;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          sectionOrder: swapItems(prev.settings.sectionOrder, idx, nextIdx),
        },
      };
    });
  };

  const fitOnePageCompact = () => {
    setResume((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        template: 'compact',
        fontSize: 'sm',
        fontSizePt: 9.2,
        lineHeight: 1.24,
        marginPreset: 'narrow',
        sectionSpacing: 'tight',
      },
    }));
    setStatusMsg('Applied 1-page compact typography & narrow margin preset.');
  };

  const scoreTone =
    liveAts.overallScore >= 82
      ? 'text-emerald-700 bg-emerald-500/15 border-emerald-500/30 dark:text-emerald-300'
      : liveAts.overallScore >= 65
        ? 'text-amber-700 bg-amber-500/15 border-amber-500/30 dark:text-amber-300'
        : 'text-rose-700 bg-rose-500/15 border-rose-500/30 dark:text-rose-300';

  const currentTpl = resume.settings.template || 'jake';
  const alignPref = resume.settings.headerAlign || 'auto';
  const centeredPreviewHeader =
    alignPref === 'center' ? true : alignPref === 'left' ? false : currentTpl === 'jake' || currentTpl === 'ivy' || currentTpl === 'academic';
  const showPreviewRules = resume.settings.showSectionRules ?? currentTpl !== 'minimal';
  const isUppercaseHeading = (resume.settings.headingCase || 'uppercase') === 'uppercase';
  const getSectionTitle = (key: ResumeSectionKey, fallback: string) =>
    resume.settings.sectionTitles?.[key]?.trim() || fallback;
  const previewBulletListClass =
    resume.settings.bulletStyle === 'dash'
      ? "list-['-_'] pl-4"
      : resume.settings.bulletStyle === 'square'
        ? 'list-square pl-4'
        : resume.settings.bulletStyle === 'arrow'
          ? "list-['>_'] pl-4"
          : 'list-disc pl-4';
  const previewUseSerif = resume.settings.fontFamily === 'serif' || currentTpl === 'ivy' || currentTpl === 'academic';
  const previewFontSizePx = ((resume.settings.fontSizePt ?? 10) / 10) * 13;
  const previewLineHeight = resume.settings.lineHeight ?? 1.38;

  return (
    <div className="min-h-screen bg-base py-6 sm:py-8">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 space-y-4">
        {/* Top Header & Actions */}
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
                  Muxaro ATS Resume Studio
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">
                  <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                  <span>100% browser-local</span>
                </span>
              </div>
              <p className="text-xs text-content-secondary truncate">
                6 ATS templates, vector PDF, styled DOCX, LaTeX, JSON Resume, OCR import &amp; live JD tailoring
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFaultPanel((v) => !v)}
              className={`h-9 px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 tabular-nums transition-colors ${
                faultReport.criticalCount > 0
                  ? 'text-rose-700 bg-rose-500/15 border-rose-500/35 dark:text-rose-300'
                  : faultReport.warningCount > 0
                    ? 'text-amber-700 bg-amber-500/15 border-amber-500/35 dark:text-amber-300'
                    : 'text-emerald-700 bg-emerald-500/15 border-emerald-500/30 dark:text-emerald-300'
              }`}
              title="Toggle Advanced Fault Detector & Auto-Repair"
            >
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {faultReport.faults.length === 0
                  ? 'Grade A · 0 Faults'
                  : `Grade ${faultReport.healthGrade} · ${faultReport.faults.length} Fault${faultReport.faults.length === 1 ? '' : 's'}`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('tailor')}
              className={`h-9 px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 tabular-nums transition-colors ${scoreTone}`}
            >
              <Target className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ATS {liveAts.overallScore}/100</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.json,.yaml,.yml,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="ios-glass-pill h-9 px-3.5 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>Import PDF/DOCX/YAML</span>
            </button>

            <button
              type="button"
              disabled={exporting === 'docx'}
              onClick={() => void handleExportDocx()}
              className="ios-glass-pill h-9 px-3.5 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>{exporting === 'docx' ? 'Exporting…' : 'DOCX'}</span>
            </button>

            <button
              type="button"
              disabled={exporting === 'pdf'}
              onClick={() => void handleExportPdf()}
              className="h-9 px-4 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{exporting === 'pdf' ? 'Building…' : 'Download ATS PDF'}</span>
            </button>

            <Link
              href="/tools/ats-checker"
              onClick={() => {
                try {
                  window.localStorage.setItem(RESUME_DRAFT_STORAGE_KEY, JSON.stringify(resume));
                  window.localStorage.setItem(RESUME_JD_STORAGE_KEY, jobDesc);
                } catch {}
              }}
              className="ios-glass-pill h-9 px-3.5 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1"
            >
              <span>Deep ATS Audit</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
            </Link>

            <Link
              href="/tools/one-link"
              onClick={() => {
                try {
                  window.localStorage.setItem(RESUME_DRAFT_STORAGE_KEY, JSON.stringify(resume));
                } catch {}
              }}
              className="ios-glass-pill h-9 px-3.5 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5"
            >
              <Link2 className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>One-Link Bio</span>
            </Link>
          </div>
        </header>

        {/* Version Switcher + Sample Presets + Format Exports Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-1 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-content-secondary font-medium mr-1">Samples:</span>
            <button
              type="button"
              onClick={() => {
                setResume(SAMPLE_RESUME_SWE);
                setTargetTitle(SAMPLE_JOB_DESCRIPTIONS[0].title);
                setCompanyName(SAMPLE_JOB_DESCRIPTIONS[0].company);
                setJobDesc(SAMPLE_JOB_DESCRIPTIONS[0].jd);
                setStatusMsg('Loaded Senior Engineer sample.');
              }}
              className="ios-glass-pill px-2.5 py-1 rounded-full font-medium text-content-secondary hover:text-content"
            >
              SWE
            </button>
            <button
              type="button"
              onClick={() => {
                setResume(SAMPLE_RESUME_PM);
                setTargetTitle(SAMPLE_JOB_DESCRIPTIONS[1].title);
                setCompanyName(SAMPLE_JOB_DESCRIPTIONS[1].company);
                setJobDesc(SAMPLE_JOB_DESCRIPTIONS[1].jd);
                setStatusMsg('Loaded Product Manager sample.');
              }}
              className="ios-glass-pill px-2.5 py-1 rounded-full font-medium text-content-secondary hover:text-content"
            >
              PM
            </button>
            <button
              type="button"
              onClick={() => {
                setResume(SAMPLE_RESUME_FINANCE);
                setTargetTitle(SAMPLE_JOB_DESCRIPTIONS[3].title);
                setCompanyName(SAMPLE_JOB_DESCRIPTIONS[3].company);
                setJobDesc(SAMPLE_JOB_DESCRIPTIONS[3].jd);
                setStatusMsg('Loaded FP&A Finance sample.');
              }}
              className="ios-glass-pill px-2.5 py-1 rounded-full font-medium text-content-secondary hover:text-content"
            >
              Finance
            </button>

            <span className="text-content-tertiary mx-1">|</span>

            <button
              type="button"
              onClick={handleForkVersion}
              className="ios-glass-pill px-2.5 py-1 rounded-full font-medium text-brand inline-flex items-center gap-1"
            >
              <Plus className="w-3 h-3" aria-hidden="true" />
              <span>Save Version</span>
            </button>

            {versions.length > 0 && (
              <select
                value={activeVersionId}
                onChange={(e) => {
                  const id = e.target.value;
                  setActiveVersionId(id);
                  const found = versions.find((v) => v.id === id);
                  if (found) {
                    setResume(normalizeResume(found.resume));
                    setTargetTitle(found.targetTitle);
                    setJobDesc(found.jobDescription);
                    setStatusMsg(`Switched to version "${found.name}".`);
                  }
                }}
                aria-label="Select saved resume version"
                className="h-7 px-2.5 rounded-full border border-line bg-white/80 dark:bg-zinc-900 text-content text-[11px]"
              >
                <option value="default">Active Draft ({versions.length} saved)</option>
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {statusMsg && (
              <span className="text-emerald-700 dark:text-emerald-300 font-medium inline-flex items-center gap-1 mr-2">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{statusMsg}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleExportTextFormat('tex')}
              className="ios-glass-pill px-2.5 py-1 rounded-full font-mono text-[11px] text-content-secondary hover:text-content inline-flex items-center gap-1"
              title="Export compilable Jake's Resume LaTeX"
            >
              <FileCode2 className="w-3 h-3" aria-hidden="true" />
              <span>.TEX</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportTextFormat('jsonresume')}
              className="ios-glass-pill px-2.5 py-1 rounded-full font-mono text-[11px] text-content-secondary hover:text-content"
              title="Export standard JSON Resume schema"
            >
              JSON-Resume
            </button>
            <button
              type="button"
              onClick={() => void handleExportTextFormat('yaml')}
              className="ios-glass-pill px-2.5 py-1 rounded-full font-mono text-[11px] text-content-secondary hover:text-content"
            >
              .YAML
            </button>
            <button
              type="button"
              onClick={() => void handleExportTextFormat('md')}
              className="ios-glass-pill px-2.5 py-1 rounded-full font-mono text-[11px] text-content-secondary hover:text-content"
            >
              .MD
            </button>
            <button
              type="button"
              onClick={() => void handleExportTextFormat('txt')}
              className="ios-glass-pill px-2.5 py-1 rounded-full font-mono text-[11px] text-content-secondary hover:text-content"
            >
              .TXT
            </button>
            <button
              type="button"
              onClick={() => {
                setResume(normalizeResume({ profile: { name: '', headline: '', email: '', phone: '', location: '', url: '', summary: '' }, skills: [{ id: 'sk-1', group: 'Skills', items: [] }] }));
                setStatusMsg('Started blank resume.');
              }}
              className="text-content-tertiary hover:text-content inline-flex items-center gap-1 ml-1"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Blank</span>
            </button>
          </div>
        </div>

        {/* Main Workspace Split */}
        {showFaultPanel && faultReport.faults.length > 0 && (
          <section className="ios-glass-card rounded-[22px] border border-amber-500/30 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
                <span className="font-bold text-content">
                  Advanced Fault Detector · Health Grade {faultReport.healthGrade}
                </span>
                {faultReport.criticalCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold text-[11px]">
                    {faultReport.criticalCount} critical
                  </span>
                )}
                {faultReport.warningCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold text-[11px]">
                    {faultReport.warningCount} warning
                  </span>
                )}
                {faultReport.polishCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold text-[11px]">
                    {faultReport.polishCount} polish
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {faultReport.autoFixableCount > 0 && (
                  <button
                    type="button"
                    onClick={handleFixAllFaults}
                    className="h-7 px-3 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold inline-flex items-center gap-1.5 text-[11px] transition-colors"
                  >
                    <Wrench className="w-3 h-3" aria-hidden="true" />
                    <span>Auto-Fix Safe Faults ({faultReport.autoFixableCount})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowFaultPanel(false)}
                  className="text-content-tertiary hover:text-content px-2 py-1 text-[11px] font-semibold"
                >
                  Hide
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {faultReport.faults.slice(0, 6).map((fault) => (
                <div
                  key={fault.id}
                  className={`rounded-xl border p-2.5 flex items-start justify-between gap-2.5 ${
                    fault.severity === 'critical'
                      ? 'border-rose-500/35 bg-rose-500/5'
                      : fault.severity === 'warning'
                        ? 'border-amber-500/30 bg-amber-500/5'
                        : 'border-line bg-white/60 dark:bg-white/[0.03]'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10px] font-mono uppercase font-bold ${
                          fault.severity === 'critical'
                            ? 'text-rose-600 dark:text-rose-400'
                            : fault.severity === 'warning'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-blue-600 dark:text-blue-400'
                        }`}
                      >
                        {fault.severity}
                      </span>
                      <span className="text-[10px] text-content-tertiary font-mono truncate">
                        {fault.location}
                      </span>
                    </div>
                    <div className="font-semibold text-content leading-snug">{fault.title}</div>
                    <div className="text-[11px] text-content-secondary leading-snug">{fault.explanation}</div>
                    {fault.evidence && (
                      <div className="text-[10.5px] font-mono text-content-tertiary truncate max-w-[420px]">
                        &ldquo;{fault.evidence}&rdquo;
                      </div>
                    )}
                  </div>
                  {fault.autoFixable && (
                    <button
                      type="button"
                      onClick={() => handleFixFault(fault)}
                      className="shrink-0 h-7 px-2.5 rounded-full bg-white dark:bg-zinc-900 border border-line hover:border-brand text-brand font-semibold text-[11px]"
                    >
                      {fault.fixLabel || 'Fix'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Structured Editor */}
          <section className="lg:col-span-6 ios-glass-card rounded-[24px] p-5 space-y-5">
            <div className="flex flex-wrap gap-1.5 border-b border-line pb-3">
              {(
                [
                  { id: 'profile', label: 'Profile' },
                  { id: 'experience', label: `Experience (${resume.experience.length})` },
                  { id: 'skills', label: 'Skills & Extras' },
                  { id: 'education', label: 'Edu & Projects' },
                  { id: 'tailor', label: 'JD Tailor & Cover' },
                  { id: 'style', label: 'Templates & Fit' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    activeTab === tab.id
                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-sm'
                      : 'ios-glass-pill text-content-secondary hover:text-content'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* TAB 1: PROFILE */}
            {activeTab === 'profile' && (
              <div className="space-y-3.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Full name</span>
                    <input
                      type="text"
                      value={resume.profile.name}
                      onChange={(e) => setResume((p) => ({ ...p, profile: { ...p.profile, name: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content focus:outline-none focus:ring-2 focus:ring-focus"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Target headline</span>
                    <input
                      type="text"
                      value={resume.profile.headline}
                      onChange={(e) => setResume((p) => ({ ...p, profile: { ...p.profile, headline: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content focus:outline-none focus:ring-2 focus:ring-focus"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Email</span>
                    <input
                      type="email"
                      value={resume.profile.email}
                      onChange={(e) => setResume((p) => ({ ...p, profile: { ...p.profile, email: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Phone</span>
                    <input
                      type="text"
                      value={resume.profile.phone}
                      onChange={(e) => setResume((p) => ({ ...p, profile: { ...p.profile, phone: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">City / Country</span>
                    <input
                      type="text"
                      value={resume.profile.location}
                      onChange={(e) => setResume((p) => ({ ...p, profile: { ...p.profile, location: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Portfolio / GitHub / LinkedIn</span>
                    <input
                      type="text"
                      value={resume.profile.url}
                      onChange={(e) => setResume((p) => ({ ...p, profile: { ...p.profile, url: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-content-secondary">
                    <input
                      type="checkbox"
                      checked={Boolean(resume.settings.hidePhone)}
                      onChange={(e) =>
                        setResume((p) => ({ ...p, settings: { ...p.settings, hidePhone: e.target.checked } }))
                      }
                      className="rounded accent-brand"
                    />
                    <span>Hide phone on export</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-content-secondary">
                    <input
                      type="checkbox"
                      checked={Boolean(resume.settings.hideLocation)}
                      onChange={(e) =>
                        setResume((p) => ({ ...p, settings: { ...p.settings, hideLocation: e.target.checked } }))
                      }
                      className="rounded accent-brand"
                    />
                    <span>Hide location on export</span>
                  </label>
                </div>

                {/* Extra Bio / Linktree Links */}
                <div className="space-y-2 pt-2 border-t border-line">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-content-secondary inline-flex items-center gap-1">
                      <Link2 className="w-3.5 h-3.5 text-brand" />
                      <span>Extra Header &amp; One-Link Bio Links</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setResume((p) => ({
                          ...p,
                          profile: {
                            ...p.profile,
                            links: [
                              ...(p.profile.links || []),
                              { id: `lnk-${Date.now()}`, label: 'Portfolio', url: '' },
                            ],
                          },
                        }))
                      }
                      className="text-brand font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add link</span>
                    </button>
                  </div>
                  {(resume.profile.links || []).map((lnk) => (
                    <div key={lnk.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Label (e.g., Kaggle)"
                        value={lnk.label}
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            profile: {
                              ...p.profile,
                              links: (p.profile.links || []).map((x) =>
                                x.id === lnk.id ? { ...x, label: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        className="col-span-4 h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                      />
                      <input
                        type="text"
                        placeholder="https://..."
                        value={lnk.url}
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            profile: {
                              ...p.profile,
                              links: (p.profile.links || []).map((x) =>
                                x.id === lnk.id ? { ...x, url: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        className="col-span-7 h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        aria-label="Remove profile link"
                        onClick={() =>
                          setResume((p) => ({
                            ...p,
                            profile: {
                              ...p.profile,
                              links: (p.profile.links || []).filter((x) => x.id !== lnk.id),
                            },
                          }))
                        }
                        className="col-span-1 text-rose-500 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 pt-2 border-t border-line">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-content-secondary">Executive Summary</span>
                    <button
                      type="button"
                      disabled={aiBusyKey === 'summary'}
                      onClick={() => void handleSmartTailorSummary()}
                      className="text-brand hover:underline font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <Wand2 className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {aiBusyKey === 'summary' ? 'AI Synthesizing…' : 'AI Tailor Summary from Profile & JD'}
                      </span>
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={resume.profile.summary}
                    onChange={(e) => setResume((p) => ({ ...p, profile: { ...p.profile, summary: e.target.value } }))}
                    className="w-full p-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content leading-relaxed focus:outline-none focus:ring-2 focus:ring-focus"
                  />
                </div>
              </div>
            )}

            {/* TAB 2: EXPERIENCE WITH LIVE XYZ BULLET COACH & TEAL TOGGLES */}
            {activeTab === 'experience' && (
              <div className="space-y-4 text-xs">
                {resume.experience.map((exp, expIdx) => {
                  const disabledBulletSet = new Set(exp.disabledBulletIndexes || []);
                  return (
                    <div
                      key={exp.id}
                      className={`rounded-2xl border border-line p-4 space-y-3 transition-opacity ${
                        exp.disabled ? 'opacity-55 bg-black/[0.02] dark:bg-white/[0.01]' : 'bg-white/65 dark:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-content">Role #{expIdx + 1}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setResume((p) => ({
                                ...p,
                                experience: p.experience.map((it) =>
                                  it.id === exp.id ? { ...it, disabled: !it.disabled } : it
                                ),
                              }))
                            }
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 ${
                              exp.disabled
                                ? 'bg-zinc-500/15 text-content-tertiary'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            }`}
                            title="Teal toggle: include or exclude role per tailored resume without deleting"
                          >
                            {exp.disabled ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            <span>{exp.disabled ? 'Hidden in this version' : 'Included'}</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={expIdx === 0}
                            aria-label="Move role up"
                            onClick={() =>
                              setResume((p) => ({ ...p, experience: swapItems(p.experience, expIdx, expIdx - 1) }))
                            }
                            className="p-1 rounded-md text-content-secondary hover:text-content disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={expIdx === resume.experience.length - 1}
                            aria-label="Move role down"
                            onClick={() =>
                              setResume((p) => ({ ...p, experience: swapItems(p.experience, expIdx, expIdx + 1) }))
                            }
                            className="p-1 rounded-md text-content-secondary hover:text-content disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setResume((p) => ({
                                ...p,
                                experience: p.experience.filter((item) => item.id !== exp.id),
                              }))
                            }
                            className="text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 ml-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Role title"
                          value={exp.role}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              experience: p.experience.map((it) => (it.id === exp.id ? { ...it, role: e.target.value } : it)),
                            }))
                          }
                          className="h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                        />
                        <input
                          type="text"
                          placeholder="Company"
                          value={exp.company}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              experience: p.experience.map((it) => (it.id === exp.id ? { ...it, company: e.target.value } : it)),
                            }))
                          }
                          className="h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                        />
                        <input
                          type="text"
                          placeholder="Start (e.g., Mar 2022)"
                          value={exp.startDate}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              experience: p.experience.map((it) => (it.id === exp.id ? { ...it, startDate: e.target.value } : it)),
                            }))
                          }
                          className="h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="End (Present)"
                            value={exp.endDate}
                            onChange={(e) =>
                              setResume((p) => ({
                                ...p,
                                experience: p.experience.map((it) => (it.id === exp.id ? { ...it, endDate: e.target.value } : it)),
                              }))
                            }
                            className="h-9 px-2.5 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                          />
                          <input
                            type="text"
                            placeholder="City / Remote"
                            value={exp.location}
                            onChange={(e) =>
                              setResume((p) => ({
                                ...p,
                                experience: p.experience.map((it) => (it.id === exp.id ? { ...it, location: e.target.value } : it)),
                              }))
                            }
                            className="h-9 px-2.5 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                          />
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-content-secondary">
                            Achievements (XYZ auto-scored &amp; toggleable)
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setResume((p) => ({
                                ...p,
                                experience: p.experience.map((it) =>
                                  it.id === exp.id ? { ...it, bullets: [...it.bullets, ''] } : it
                                ),
                              }))
                            }
                            className="text-brand font-semibold inline-flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Add bullet</span>
                          </button>
                        </div>

                        {exp.bullets.map((bullet, bIdx) => {
                          const isDisabled = disabledBulletSet.has(bIdx);
                          const audit = bullet.trim() ? auditBullet(bullet) : null;
                          return (
                            <div key={bIdx} className={`space-y-1 ${isDisabled ? 'opacity-50' : ''}`}>
                              <div className="flex items-start gap-1.5">
                                <button
                                  type="button"
                                  title={isDisabled ? 'Enable bullet in export' : 'Mute bullet for this job'}
                                  onClick={() =>
                                    setResume((p) => ({
                                      ...p,
                                      experience: p.experience.map((it) => {
                                        if (it.id !== exp.id) return it;
                                        const s = new Set(it.disabledBulletIndexes || []);
                                        if (s.has(bIdx)) s.delete(bIdx);
                                        else s.add(bIdx);
                                        return { ...it, disabledBulletIndexes: [...s] };
                                      }),
                                    }))
                                  }
                                  className="mt-2 p-1 text-content-secondary hover:text-brand"
                                >
                                  {isDisabled ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <textarea
                                  rows={2}
                                  value={bullet}
                                  placeholder="Engineered X using Y, cutting Z by 35%..."
                                  onChange={(e) =>
                                    setResume((p) => ({
                                      ...p,
                                      experience: p.experience.map((it) =>
                                        it.id === exp.id
                                          ? { ...it, bullets: it.bullets.map((b, i) => (i === bIdx ? e.target.value : b)) }
                                          : it
                                      ),
                                    }))
                                  }
                                  className="flex-1 p-2.5 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content leading-snug"
                                />
                                <button
                                  type="button"
                                  aria-label="Delete bullet"
                                  onClick={() =>
                                    setResume((p) => ({
                                      ...p,
                                      experience: p.experience.map((it) =>
                                        it.id === exp.id
                                          ? { ...it, bullets: it.bullets.filter((_, i) => i !== bIdx), disabledBulletIndexes: [] }
                                          : it
                                      ),
                                    }))
                                  }
                                  className="mt-2 p-1 text-content-tertiary hover:text-rose-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>

                              {audit && (
                                <div className="flex flex-wrap items-center justify-between gap-2 pl-6 text-[11px]">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={`font-mono font-semibold ${
                                        audit.score >= 85
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-amber-600 dark:text-amber-400'
                                      }`}
                                    >
                                      XYZ {audit.score}/100
                                    </span>
                                    {audit.suggestion && (
                                      <span className="text-content-secondary">{audit.suggestion}</span>
                                    )}
                                  </div>
                                  {audit.score < 90 && (
                                    <button
                                      type="button"
                                      disabled={aiBusyKey === `bul:${exp.id}:${bIdx}`}
                                      onClick={() =>
                                        void handleSmartPolishBullet(exp.id, bIdx, bullet, exp.role, exp.company)
                                      }
                                      className="text-brand font-semibold inline-flex items-center gap-1 hover:underline shrink-0 disabled:opacity-50"
                                    >
                                      <Wand2 className="w-3 h-3" aria-hidden="true" />
                                      <span>{aiBusyKey === `bul:${exp.id}:${bIdx}` ? 'Polishing…' : 'AI Polish XYZ'}</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() =>
                    setResume((p) => ({
                      ...p,
                      experience: [
                        ...p.experience,
                        {
                          id: `exp-${Date.now()}`,
                          company: '',
                          role: '',
                          location: '',
                          startDate: '',
                          endDate: 'Present',
                          bullets: [''],
                        },
                      ],
                    }))
                  }
                  className="ios-glass-pill w-full h-9 rounded-full font-semibold text-content inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4 text-brand" aria-hidden="true" />
                  <span>Add Experience Entry</span>
                </button>
              </div>
            )}

            {/* TAB 3: SKILLS, CERTIFICATIONS, AWARDS, PUBLICATIONS */}
            {activeTab === 'skills' && (
              <div className="space-y-4 text-xs">
                <div className="space-y-2.5">
                  <span className="font-bold text-content block">Skill Categories</span>
                  {resume.skills.map((grp) => (
                    <div key={grp.id} className="rounded-2xl border border-line bg-white/65 dark:bg-white/[0.03] p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={grp.group}
                          placeholder="Category (e.g., Languages & Frameworks)"
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              skills: p.skills.map((g) => (g.id === grp.id ? { ...g, group: e.target.value } : g)),
                            }))
                          }
                          className="flex-1 h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] font-semibold text-content"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setResume((p) => ({
                              ...p,
                              skills: p.skills.filter((g) => g.id !== grp.id),
                            }))
                          }
                          className="text-rose-600 p-1"
                          aria-label="Remove skill group"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={grp.items.join(', ')}
                        placeholder="Comma-separated skills: TypeScript, React, SQL..."
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            skills: p.skills.map((g) =>
                              g.id === grp.id
                                ? {
                                    ...g,
                                    items: e.target.value
                                      .split(',')
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  }
                                : g
                            ),
                          }))
                        }
                        className="w-full h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setResume((p) => ({
                        ...p,
                        skills: [...p.skills, { id: `sk-${Date.now()}`, group: 'Tools & Cloud', items: [] }],
                      }))
                    }
                    className="ios-glass-pill w-full h-9 rounded-full font-semibold text-content inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4 text-brand" aria-hidden="true" />
                    <span>Add Skill Group</span>
                  </button>
                </div>

                {/* Certifications */}
                <div className="space-y-2 pt-3 border-t border-line">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-content">Certifications</span>
                    <button
                      type="button"
                      onClick={() =>
                        setResume((p) => ({ ...p, certifications: [...p.certifications, ''] }))
                      }
                      className="text-brand font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add cert</span>
                    </button>
                  </div>
                  {resume.certifications.map((c, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={c}
                        placeholder="AWS Solutions Architect, PMP, CFA..."
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            certifications: p.certifications.map((it, i) => (i === idx ? e.target.value : it)),
                          }))
                        }
                        className="flex-1 h-8 px-3 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                      />
                      <button
                        type="button"
                        aria-label="Remove certification"
                        onClick={() =>
                          setResume((p) => ({
                            ...p,
                            certifications: p.certifications.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-content-tertiary hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Honors & Awards */}
                <div className="space-y-2 pt-3 border-t border-line">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-content">Honors &amp; Awards</span>
                    <button
                      type="button"
                      onClick={() =>
                        setResume((p) => ({
                          ...p,
                          awards: [...(p.awards || []), ''],
                          settings: {
                            ...p.settings,
                            hiddenSections: p.settings.hiddenSections.filter((s) => s !== 'awards'),
                          },
                        }))
                      }
                      className="text-brand font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add award</span>
                    </button>
                  </div>
                  {(resume.awards || []).map((a, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={a}
                        placeholder="President's Award / Hackathon Winner (2024)"
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            awards: (p.awards || []).map((it, i) => (i === idx ? e.target.value : it)),
                          }))
                        }
                        className="flex-1 h-8 px-3 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                      />
                      <button
                        type="button"
                        aria-label="Remove award"
                        onClick={() =>
                          setResume((p) => ({
                            ...p,
                            awards: (p.awards || []).filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-content-tertiary hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Publications (Academic CV) */}
                <div className="space-y-2 pt-3 border-t border-line">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-content">Publications (Academic / Research)</span>
                    <button
                      type="button"
                      onClick={() =>
                        setResume((p) => ({
                          ...p,
                          publications: [
                            ...(p.publications || []),
                            { id: `pub-${Date.now()}`, title: '', venue: '', date: '', url: '' },
                          ],
                          settings: {
                            ...p.settings,
                            hiddenSections: p.settings.hiddenSections.filter((s) => s !== 'publications'),
                          },
                        }))
                      }
                      className="text-brand font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add paper</span>
                    </button>
                  </div>
                  {(resume.publications || []).map((pub) => (
                    <div key={pub.id} className="rounded-xl border border-line p-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder="Paper title"
                        value={pub.title}
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            publications: (p.publications || []).map((x) =>
                              x.id === pub.id ? { ...x, title: e.target.value } : x
                            ),
                          }))
                        }
                        className="sm:col-span-2 h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                      />
                      <input
                        type="text"
                        placeholder="Venue / Year"
                        value={pub.venue}
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            publications: (p.publications || []).map((x) =>
                              x.id === pub.id ? { ...x, venue: e.target.value } : x
                            ),
                          }))
                        }
                        className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 4: EDUCATION & PROJECTS */}
            {activeTab === 'education' && (
              <div className="space-y-4 text-xs">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-content">Education</span>
                    <button
                      type="button"
                      onClick={() =>
                        setResume((p) => ({
                          ...p,
                          education: [
                            ...p.education,
                            { id: `edu-${Date.now()}`, school: '', degree: '', field: '', date: '', gpa: '' },
                          ],
                        }))
                      }
                      className="text-brand font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add degree</span>
                    </button>
                  </div>
                  {resume.education.map((ed) => (
                    <div key={ed.id} className="rounded-2xl border border-line bg-white/65 dark:bg-white/[0.03] p-3.5 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="University / Institute"
                          value={ed.school}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              education: p.education.map((x) => (x.id === ed.id ? { ...x, school: e.target.value } : x)),
                            }))
                          }
                          className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                        />
                        <input
                          type="text"
                          placeholder="Degree (e.g., B.Tech CS)"
                          value={ed.degree}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              education: p.education.map((x) => (x.id === ed.id ? { ...x, degree: e.target.value } : x)),
                            }))
                          }
                          className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                        />
                        <input
                          type="text"
                          placeholder="Graduation date (e.g., May 2021)"
                          value={ed.date}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              education: p.education.map((x) => (x.id === ed.id ? { ...x, date: e.target.value } : x)),
                            }))
                          }
                          className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                        />
                        <input
                          type="text"
                          placeholder="GPA / CGPA / Honours"
                          value={ed.gpa}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              education: p.education.map((x) => (x.id === ed.id ? { ...x, gpa: e.target.value } : x)),
                            }))
                          }
                          className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5 pt-3 border-t border-line">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-content">Projects</span>
                    <button
                      type="button"
                      onClick={() =>
                        setResume((p) => ({
                          ...p,
                          projects: [...p.projects, { id: `proj-${Date.now()}`, name: '', date: '', url: '', techStack: '', bullets: [''] }],
                        }))
                      }
                      className="text-brand font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add project</span>
                    </button>
                  </div>
                  {resume.projects.map((pr) => (
                    <div key={pr.id} className="rounded-2xl border border-line bg-white/65 dark:bg-white/[0.03] p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <input
                          type="text"
                          placeholder="Project name"
                          value={pr.name}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              projects: p.projects.map((x) => (x.id === pr.id ? { ...x, name: e.target.value } : x)),
                            }))
                          }
                          className="flex-1 h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content font-semibold mr-2"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setResume((p) => ({ ...p, projects: p.projects.filter((x) => x.id !== pr.id) }))
                          }
                          className="text-rose-600 p-1"
                          aria-label="Remove project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          placeholder="Tech stack"
                          value={pr.techStack || ''}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              projects: p.projects.map((x) => (x.id === pr.id ? { ...x, techStack: e.target.value } : x)),
                            }))
                          }
                          className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                        />
                        <input
                          type="text"
                          placeholder="Link / GitHub"
                          value={pr.url}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              projects: p.projects.map((x) => (x.id === pr.id ? { ...x, url: e.target.value } : x)),
                            }))
                          }
                          className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                        />
                        <input
                          type="text"
                          placeholder="Year (e.g., 2024)"
                          value={pr.date}
                          onChange={(e) =>
                            setResume((p) => ({
                              ...p,
                              projects: p.projects.map((x) => (x.id === pr.id ? { ...x, date: e.target.value } : x)),
                            }))
                          }
                          className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                        />
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Key outcome or adoption metrics..."
                        value={pr.bullets.join('\n')}
                        onChange={(e) =>
                          setResume((p) => ({
                            ...p,
                            projects: p.projects.map((x) =>
                              x.id === pr.id ? { ...x, bullets: e.target.value.split('\n') } : x
                            ),
                          }))
                        }
                        className="w-full p-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 5: JD TAILOR, SAVED JOB TRACKER & COVER LETTER / OUTREACH */}
            {activeTab === 'tailor' && (
              <div className="space-y-4 text-xs">
                {/* Match Sub-Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="rounded-xl border border-line bg-white/70 dark:bg-white/[0.04] p-2.5">
                    <div className="text-[10px] text-content-secondary">Hard Skills</div>
                    <div className="text-base font-bold font-mono text-content">{liveAts.hardMatchScore ?? '--'}%</div>
                  </div>
                  <div className="rounded-xl border border-line bg-white/70 dark:bg-white/[0.04] p-2.5">
                    <div className="text-[10px] text-content-secondary">Soft Skills</div>
                    <div className="text-base font-bold font-mono text-content">{liveAts.softMatchScore ?? '--'}%</div>
                  </div>
                  <div className="rounded-xl border border-line bg-white/70 dark:bg-white/[0.04] p-2.5">
                    <div className="text-[10px] text-content-secondary">Cosine Match</div>
                    <div className="text-base font-bold font-mono text-content">{liveAts.semanticSimilarityPct ?? '--'}%</div>
                  </div>
                  <div className="rounded-xl border border-line bg-white/70 dark:bg-white/[0.04] p-2.5">
                    <div className="text-[10px] text-content-secondary">Years Exp</div>
                    <div className="text-base font-bold font-mono text-content">
                      {liveAts.candidateYears}
                      {liveAts.requiredYears ? `/${liveAts.requiredYears}+` : 'y'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Target Role Title</span>
                    <input
                      type="text"
                      value={targetTitle}
                      onChange={(e) => setTargetTitle(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Company Name (for Tracker &amp; Cover Letter)</span>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_JOB_DESCRIPTIONS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setTargetTitle(s.title);
                          setCompanyName(s.company);
                          setJobDesc(s.jd);
                        }}
                        className="ios-glass-pill px-2.5 py-1 rounded-full text-[11px] font-medium text-content-secondary hover:text-content"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveJobToTracker}
                    className="ios-glass-pill px-3 py-1 rounded-full text-[11px] font-semibold text-brand inline-flex items-center gap-1"
                  >
                    <Briefcase className="w-3 h-3" />
                    <span>Save to Job Tracker</span>
                  </button>
                </div>

                {trackedJobs.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 items-center">
                    <span className="text-[11px] font-semibold text-content-secondary">Tracked ({trackedJobs.length}):</span>
                    {trackedJobs.slice(0, 6).map((j) => (
                      <button
                        key={j.id}
                        type="button"
                        onClick={() => {
                          setTargetTitle(j.title);
                          setCompanyName(j.company);
                          setJobDesc(j.jd);
                          setStatusMsg(`Loaded JD: ${j.title} @ ${j.company}`);
                        }}
                        className="px-2.5 py-1 rounded-full border border-line bg-white/60 dark:bg-white/[0.04] text-[11px] text-content hover:border-brand"
                      >
                        {j.company}: {j.title}
                      </button>
                    ))}
                  </div>
                )}

                <textarea
                  rows={5}
                  value={jobDesc}
                  onChange={(e) => setJobDesc(e.target.value)}
                  placeholder="Paste target job description here..."
                  className="w-full p-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content leading-relaxed"
                />

                {/* Ranked Missing Keywords */}
                {liveAts.keywordAnalysis.some((k) => !k.matched) && (
                  <div className="space-y-2 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3.5">
                    <div className="font-bold text-content flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                      <span>Click any missing JD skill (ranked by hiring priority) to insert:</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {liveAts.keywordAnalysis
                        .filter((k) => !k.matched)
                        .map((item) => (
                          <button
                            key={item.term}
                            type="button"
                            onClick={() => addMissingKeywordToSkills(item.term)}
                            className={`px-2.5 py-1 rounded-full border text-[11px] font-mono transition-colors ${
                              item.priority === 'must-have'
                                ? 'border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:border-brand'
                                : 'border-amber-500/40 bg-white dark:bg-zinc-900 text-content hover:border-brand'
                            }`}
                          >
                            + {item.term} ({item.priority === 'must-have' ? `Must ${item.jdCount}x` : `${item.jdCount}x`})
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                {/* Grounded Cover Letter & Recruiter Cold Outreach */}
                <div className="rounded-2xl border border-line bg-white/60 dark:bg-white/[0.03] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-content inline-flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-brand" />
                      <span>Grounded Cover Letter &amp; Outreach (zero invented facts)</span>
                    </span>
                    <div className="flex gap-1">
                      {(
                        [
                          { id: 'coverLetter', label: 'Cover Letter' },
                          { id: 'recruiterEmail', label: 'Cold Email' },
                          { id: 'linkedinNote', label: 'LinkedIn Note' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setOutreachMode(m.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            outreachMode === m.id
                              ? 'bg-brand text-white'
                              : 'ios-glass-pill text-content-secondary'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <pre className="p-3 rounded-xl bg-white/80 dark:bg-black/30 border border-line font-sans text-[12px] text-content whitespace-pre-wrap leading-relaxed max-h-[220px] overflow-y-auto">
                    {outreach[outreachMode]}
                  </pre>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(outreach[outreachMode]);
                        setStatusMsg('Copied tailored outreach text.');
                      }}
                      className="ios-glass-pill px-3 py-1 rounded-full text-[11px] font-semibold text-content inline-flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerBlobDownload(
                          outreach.coverLetter,
                          `${stemName}-cover-letter.txt`,
                          'text/plain'
                        )
                      }
                      className="ios-glass-pill px-3 py-1 rounded-full text-[11px] font-semibold text-content inline-flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>Save .TXT</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 6: TEMPLATES, GRANULAR TYPOGRAPHY & SECTION REORDER */}
            {activeTab === 'style' && (
              <div className="space-y-4 text-xs">
                <div className="space-y-2">
                  <span className="font-bold text-content block">6 Single-Column ATS-Safe Templates</span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {TEMPLATE_PRESETS.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() =>
                          setResume((p) => ({ ...p, settings: { ...p.settings, template: tpl.id } }))
                        }
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          resume.settings.template === tpl.id
                            ? 'border-brand bg-brand/10 ring-1 ring-brand/40'
                            : 'border-line bg-white/70 dark:bg-white/[0.04]'
                        }`}
                      >
                        <div className="font-bold text-content">{tpl.name}</div>
                        <div className="text-[11px] text-content-secondary mt-0.5">{tpl.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* FlowCV-style granular typography sliders */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Font Family</span>
                    <select
                      value={resume.settings.fontFamily}
                      onChange={(e) =>
                        setResume((p) => ({
                          ...p,
                          settings: { ...p.settings, fontFamily: e.target.value as 'sans' | 'serif' },
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-xl border border-line bg-white/80 dark:bg-zinc-900 text-content"
                    >
                      <option value="sans">Helvetica / Sans</option>
                      <option value="serif">Times / Serif</option>
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">
                      Font Size ({(resume.settings.fontSizePt ?? 10).toFixed(1)}pt)
                    </span>
                    <input
                      type="range"
                      min={9}
                      max={11.5}
                      step={0.25}
                      value={resume.settings.fontSizePt ?? 10}
                      onChange={(e) =>
                        setResume((p) => ({
                          ...p,
                          settings: { ...p.settings, fontSizePt: parseFloat(e.target.value) },
                        }))
                      }
                      className="w-full accent-brand mt-2"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">
                      Line Height ({(resume.settings.lineHeight ?? 1.38).toFixed(2)})
                    </span>
                    <input
                      type="range"
                      min={1.15}
                      max={1.55}
                      step={0.03}
                      value={resume.settings.lineHeight ?? 1.38}
                      onChange={(e) =>
                        setResume((p) => ({
                          ...p,
                          settings: { ...p.settings, lineHeight: parseFloat(e.target.value) },
                        }))
                      }
                      className="w-full accent-brand mt-2"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Margins</span>
                    <select
                      value={resume.settings.marginPreset || 'balanced'}
                      onChange={(e) =>
                        setResume((p) => ({
                          ...p,
                          settings: { ...p.settings, marginPreset: e.target.value as 'narrow' | 'balanced' | 'wide' },
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-xl border border-line bg-white/80 dark:bg-zinc-900 text-content"
                    >
                      <option value="narrow">Narrow (Compact)</option>
                      <option value="balanced">Balanced</option>
                      <option value="wide">Wide (Executive)</option>
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Paper Size</span>
                    <select
                      value={resume.settings.pageFormat}
                      onChange={(e) =>
                        setResume((p) => ({
                          ...p,
                          settings: { ...p.settings, pageFormat: e.target.value as 'a4' | 'letter' },
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-xl border border-line bg-white/80 dark:bg-zinc-900 text-content"
                    >
                      <option value="a4">A4 (Global / India / EU)</option>
                      <option value="letter">US Letter</option>
                    </select>
                  </label>
                  <div className="space-y-1">
                    <span className="font-semibold text-content-secondary block">Unify All Dates</span>
                    <div className="flex gap-1">
                      {(['Mon YYYY', 'YYYY-MM', 'MM/YYYY'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => {
                            setResume((p) => normalizeAllResumeDates(p, fmt));
                            setStatusMsg(`Normalized all dates to ${fmt}.`);
                          }}
                          className={`flex-1 h-9 rounded-xl border text-[10px] font-mono ${
                            (resume.settings.dateFormat || 'Mon YYYY') === fmt
                              ? 'border-brand bg-brand/10 text-brand font-bold'
                              : 'border-line text-content-secondary'
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="font-semibold text-content-secondary block">Accent tint &amp; custom hex</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Set accent color ${hex}`}
                        onClick={() =>
                          setResume((p) => ({ ...p, settings: { ...p.settings, accentColor: hex } }))
                        }
                        className={`w-7 h-7 rounded-full border-2 ${
                          resume.settings.accentColor === hex ? 'border-zinc-950 dark:border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <label className="inline-flex items-center gap-1.5 ml-2 text-[11px] font-mono text-content-secondary">
                      <input
                        type="color"
                        value={resume.settings.accentColor}
                        onChange={(e) =>
                          setResume((p) => ({ ...p, settings: { ...p.settings, accentColor: e.target.value } }))
                        }
                        className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                      />
                      <span>{resume.settings.accentColor}</span>
                    </label>
                  </div>
                </div>

                {/* Deep Layout, Bullet, Heading & Section Customizations */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-line">
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Header Align</span>
                    <select
                      value={resume.settings.headerAlign || 'auto'}
                      onChange={(e) =>
                        setResume((p) => ({
                          ...p,
                          settings: { ...p.settings, headerAlign: e.target.value as 'auto' | 'left' | 'center' },
                        }))
                      }
                      className="w-full h-8 px-2 rounded-lg border border-line bg-white/80 dark:bg-zinc-900 text-content"
                    >
                      <option value="auto">Template Auto</option>
                      <option value="left">Left Aligned</option>
                      <option value="center">Centered</option>
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Bullet Marker</span>
                    <select
                      value={resume.settings.bulletStyle || 'disc'}
                      onChange={(e) =>
                        setResume((p) => ({
                          ...p,
                          settings: { ...p.settings, bulletStyle: e.target.value as 'disc' | 'dash' | 'square' | 'arrow' },
                        }))
                      }
                      className="w-full h-8 px-2 rounded-lg border border-line bg-white/80 dark:bg-zinc-900 text-content"
                    >
                      <option value="disc">• Classic Dot</option>
                      <option value="dash">- Clean Hyphen</option>
                      <option value="square">* Star / Square</option>
                      <option value="arrow">&gt; Chevron Arrow</option>
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Heading Case</span>
                    <select
                      value={resume.settings.headingCase || 'uppercase'}
                      onChange={(e) =>
                        setResume((p) => ({
                          ...p,
                          settings: { ...p.settings, headingCase: e.target.value as 'uppercase' | 'title' },
                        }))
                      }
                      className="w-full h-8 px-2 rounded-lg border border-line bg-white/80 dark:bg-zinc-900 text-content"
                    >
                      <option value="uppercase">UPPERCASE</option>
                      <option value="title">Title Case</option>
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Skills Display</span>
                    <select
                      value={resume.settings.skillsLayout || 'grouped-lines'}
                      onChange={(e) =>
                        setResume((p) => ({
                          ...p,
                          settings: { ...p.settings, skillsLayout: e.target.value as 'grouped-lines' | 'two-column-grid' | 'inline-tags' },
                        }))
                      }
                      className="w-full h-8 px-2 rounded-lg border border-line bg-white/80 dark:bg-zinc-900 text-content"
                    >
                      <option value="grouped-lines">Category Lines</option>
                      <option value="two-column-grid">2-Col Balanced</option>
                      <option value="inline-tags">Compact Tag Row</option>
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Role Header</span>
                    <select
                      value={resume.settings.experienceLayout || 'standard'}
                      onChange={(e) =>
                        setResume((p) => ({
                          ...p,
                          settings: { ...p.settings, experienceLayout: e.target.value as 'standard' | 'stacked' },
                        }))
                      }
                      className="w-full h-8 px-2 rounded-lg border border-line bg-white/80 dark:bg-zinc-900 text-content"
                    >
                      <option value="standard">Single-Line Role</option>
                      <option value="stacked">Stacked 2-Line</option>
                    </select>
                  </label>
                  <div className="space-y-1.5 pt-1">
                    <label className="flex items-center gap-1.5 cursor-pointer text-content">
                      <input
                        type="checkbox"
                        checked={resume.settings.showSectionRules ?? currentTpl !== 'minimal'}
                        onChange={(e) =>
                          setResume((p) => ({ ...p, settings: { ...p.settings, showSectionRules: e.target.checked } }))
                        }
                        className="rounded accent-brand"
                      />
                      <span>Section Divider Lines</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer text-content">
                      <input
                        type="checkbox"
                        checked={Boolean(resume.settings.showPageNumbers)}
                        onChange={(e) =>
                          setResume((p) => ({ ...p, settings: { ...p.settings, showPageNumbers: e.target.checked } }))
                        }
                        className="rounded accent-brand"
                      />
                      <span>PDF Page Numbers</span>
                    </label>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-line">
                  <span className="font-semibold text-content-secondary block">
                    Section Visibility, Order &amp; Custom Headings
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(resume.settings.sectionOrder.length ? resume.settings.sectionOrder : ALL_SECTION_KEYS).map((sec, idx, arr) => {
                      const isHidden = resume.settings.hiddenSections.includes(sec);
                      return (
                        <div
                          key={sec}
                          className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 ${
                            isHidden ? 'border-line opacity-55' : 'border-brand/30 bg-white/75 dark:bg-white/[0.04]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleSectionVisibility(sec)}
                            className="flex items-center gap-2 font-medium text-content text-left shrink-0"
                            aria-label={`Toggle ${sec}`}
                          >
                            {isHidden ? (
                              <EyeOff className="w-3.5 h-3.5 text-content-tertiary" aria-hidden="true" />
                            ) : (
                              <Eye className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                            )}
                          </button>
                          <input
                            type="text"
                            value={resume.settings.sectionTitles?.[sec] ?? ''}
                            placeholder={SECTION_LABELS[sec]}
                            onChange={(e) =>
                              setResume((p) => ({
                                ...p,
                                settings: {
                                  ...p.settings,
                                  sectionTitles: { ...(p.settings.sectionTitles || {}), [sec]: e.target.value },
                                },
                              }))
                            }
                            className="flex-1 h-7 px-2 rounded-md border border-line/70 bg-white/70 dark:bg-black/20 text-[11px] font-medium text-content"
                          />
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              aria-label={`Move ${sec} up`}
                              onClick={() => moveSectionOrder(sec, -1)}
                              className="p-1 text-content-secondary hover:text-content disabled:opacity-30"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === arr.length - 1}
                              aria-label={`Move ${sec} down`}
                              onClick={() => moveSectionOrder(sec, 1)}
                              className="p-1 text-content-secondary hover:text-content disabled:opacity-30"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* RIGHT: Interactive Direct-Edit Paper Preview + Novoresume 1-Page Fit Meter */}
          <aside className="lg:col-span-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-content-secondary">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Layers className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                <span>
                  {TEMPLATE_PRESETS.find((t) => t.id === currentTpl)?.name} · {resume.settings.pageFormat.toUpperCase()} · {liveAts.wordCount} words
                </span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewEditMode((v) => !v);
                    setSelectedKeys([]);
                  }}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                    previewEditMode
                      ? 'border-brand/40 bg-brand/10 text-brand'
                      : 'border-line bg-white/70 dark:bg-white/[0.05] text-content-secondary'
                  }`}
                >
                  <Pencil className="w-3 h-3" />
                  <span>{previewEditMode ? 'Edit on Paper: ON' : 'Read-Only Preview'}</span>
                </button>
                <span
                  className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-semibold ${
                    pageBudget.overflowRisk === 'fits-1-page'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : pageBudget.overflowRisk === 'near-1-page-limit'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {pageBudget.fillPctOfOnePage}% of 1 page (~{pageBudget.estimatedPages} pg)
                </span>
                {pageBudget.estimatedPages > 1 && (
                  <button
                    type="button"
                    onClick={fitOnePageCompact}
                    className="text-brand font-semibold hover:underline text-[11px]"
                  >
                    Auto-Fit 1 Page
                  </button>
                )}
              </div>
            </div>

            {previewEditMode && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-brand/25 bg-brand/5 text-[11px]">
                <span className="text-content-secondary">
                  Click any text on the sheet to edit directly, check boxes to multi-select, or delete/reorder inline.
                </span>
                {selectedKeys.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedKeys([])}
                      className="text-content-secondary hover:text-content font-semibold"
                    >
                      Clear ({selectedKeys.length})
                    </button>
                    <button
                      type="button"
                      onClick={deleteSelectedOnPreview}
                      className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete Selected ({selectedKeys.length})</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <div
              className={`bg-white text-zinc-900 rounded-2xl border border-black/10 shadow-xl ${
                resume.settings.marginPreset === 'narrow' || currentTpl === 'compact'
                  ? 'p-5 sm:p-6'
                  : resume.settings.marginPreset === 'wide'
                    ? 'p-9 sm:p-11'
                    : 'p-7 sm:p-9'
              } ${previewUseSerif ? 'font-serif' : 'font-sans'}`}
              style={{
                fontSize: `${previewFontSizePx}px`,
                lineHeight: previewLineHeight,
              }}
            >
              {/* Header (Click-to-Edit Inline on Sheet) */}
              <div
                className={`pb-3 mb-3.5 ${currentTpl === 'minimal' ? '' : 'border-b'} ${centeredPreviewHeader ? 'text-center' : ''}`}
                style={{ borderColor: currentTpl === 'jake' ? '#0F172A' : '#E2E8F0' }}
              >
                {previewEditMode ? (
                  <>
                    <input
                      type="text"
                      value={resume.profile.name}
                      placeholder="Your Name"
                      onChange={(e) => setResume((p) => ({ ...p, profile: { ...p.profile, name: e.target.value } }))}
                      className={`w-full bg-transparent text-2xl font-bold tracking-tight text-zinc-950 focus:outline-none focus:bg-blue-50/70 rounded px-1 -mx-1 ${
                        centeredPreviewHeader ? 'text-center' : ''
                      }`}
                    />
                    <input
                      type="text"
                      value={resume.profile.headline}
                      placeholder="Target Role Headline"
                      onChange={(e) => setResume((p) => ({ ...p, profile: { ...p.profile, headline: e.target.value } }))}
                      style={{
                        color:
                          currentTpl === 'ivy' || currentTpl === 'jake' || currentTpl === 'academic'
                            ? '#334155'
                            : resume.settings.accentColor,
                      }}
                      className={`w-full bg-transparent text-sm font-semibold mt-0.5 focus:outline-none focus:bg-blue-50/70 rounded px-1 -mx-1 ${
                        centeredPreviewHeader ? 'text-center' : ''
                      }`}
                    />
                  </>
                ) : (
                  <>
                    <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                      {resume.profile.name || 'Your Name'}
                    </h2>
                    {resume.profile.headline && (
                      <p
                        className="text-sm font-semibold mt-0.5"
                        style={{
                          color:
                            currentTpl === 'ivy' || currentTpl === 'jake' || currentTpl === 'academic'
                              ? '#334155'
                              : resume.settings.accentColor,
                        }}
                      >
                        {resume.profile.headline}
                      </p>
                    )}
                  </>
                )}
                <p className={`text-[11.5px] text-zinc-600 mt-1 flex flex-wrap gap-x-3 gap-y-0.5 ${centeredPreviewHeader ? 'justify-center' : ''}`}>
                  {[
                    resume.profile.email,
                    resume.settings.hidePhone ? '' : resume.profile.phone,
                    resume.settings.hideLocation ? '' : resume.profile.location,
                    resume.profile.url,
                    ...(resume.profile.links || []).map((l) => l.url),
                  ]
                    .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
                    .map((val, idx) => (
                      <span key={idx}>{val}</span>
                    ))}
                </p>
              </div>

              {/* Dynamic Interactive Rendered Sections */}
              <div className="space-y-3.5">
                {resume.settings.sectionOrder.map((sec) => {
                  if (resume.settings.hiddenSections.includes(sec)) return null;
                  const headingColor =
                    currentTpl === 'ivy' || currentTpl === 'jake' || currentTpl === 'academic'
                      ? '#0F172A'
                      : resume.settings.accentColor;
                  const ruleClass = !showPreviewRules ? 'mb-1.5' : 'pb-0.5 border-b mb-1.5';
                  const caseClass = isUppercaseHeading ? 'uppercase tracking-wider' : '';
                  const ruleBorder =
                    currentTpl === 'modern'
                      ? resume.settings.accentColor
                      : currentTpl === 'jake'
                        ? '#0F172A'
                        : '#CBD5E1';

                  const renderSectionControls = (secKey: ResumeSectionKey, addHandler?: () => void) =>
                    previewEditMode ? (
                      <span className="inline-flex items-center gap-1 ml-2 opacity-65 group-hover/sec:opacity-100">
                        {addHandler && (
                          <button
                            type="button"
                            onClick={addHandler}
                            className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 font-sans text-[10px] normal-case tracking-normal font-semibold hover:bg-blue-100"
                          >
                            + Add
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => moveSectionOrder(secKey, -1)}
                          title="Move section up"
                          className="text-zinc-500 hover:text-zinc-900 font-sans text-[10px]"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSectionOrder(secKey, 1)}
                          title="Move section down"
                          className="text-zinc-500 hover:text-zinc-900 font-sans text-[10px]"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSectionVisibility(secKey)}
                          title="Hide section from preview"
                          className="text-rose-500 hover:text-rose-700 font-sans text-[10px] font-bold"
                        >
                          ✕
                        </button>
                      </span>
                    ) : null;

                  if (sec === 'summary' && (resume.profile.summary.trim() || previewEditMode)) {
                    return (
                      <section key={sec} className="group/sec">
                        <div className={`flex items-center justify-between ${ruleClass}`} style={{ borderColor: ruleBorder }}>
                          <h3 className={`text-[11px] font-bold ${caseClass}`} style={{ color: headingColor }}>
                            {getSectionTitle('summary', 'Summary')}
                          </h3>
                          {renderSectionControls('summary')}
                        </div>
                        {previewEditMode ? (
                          <textarea
                            rows={3}
                            value={resume.profile.summary}
                            placeholder="Write executive summary directly on the sheet..."
                            onChange={(e) => setResume((p) => ({ ...p, profile: { ...p.profile, summary: e.target.value } }))}
                            className="w-full bg-transparent text-zinc-800 resize-y focus:outline-none focus:bg-blue-50/70 rounded p-1 -m-1"
                          />
                        ) : (
                          <p className="text-zinc-800">{resume.profile.summary}</p>
                        )}
                      </section>
                    );
                  }

                  if (sec === 'experience' && (resume.experience.some((e) => !e.disabled) || previewEditMode)) {
                    const stacked = resume.settings.experienceLayout === 'stacked';
                    return (
                      <section key={sec} className="group/sec">
                        <div className={`flex items-center justify-between ${ruleClass}`} style={{ borderColor: ruleBorder }}>
                          <h3 className={`text-[11px] font-bold ${caseClass}`} style={{ color: headingColor }}>
                            {getSectionTitle('experience', 'Work Experience')}
                          </h3>
                          {renderSectionControls('experience', () =>
                            setResume((p) => ({
                              ...p,
                              experience: [
                                ...p.experience,
                                {
                                  id: `exp-${Date.now()}`,
                                  company: 'Company',
                                  role: 'New Role',
                                  location: '',
                                  startDate: 'Jan 2024',
                                  endDate: 'Present',
                                  bullets: ['Delivered measurable outcome improving key metric by X%.'],
                                },
                              ],
                            }))
                          )}
                        </div>
                        <div className="space-y-2.5">
                          {resume.experience
                            .filter((e) => !e.disabled)
                            .map((exp, visIdx) => {
                              const dis = new Set(exp.disabledBulletIndexes || []);
                              const selKey = `exp:${exp.id}`;
                              const isSel = selectedKeys.includes(selKey);
                              return (
                                <div
                                  key={exp.id}
                                  className={`group/item relative rounded-lg transition-colors ${
                                    isSel ? 'ring-1 ring-blue-500 bg-blue-50/40 p-1.5 -m-1.5' : previewEditMode ? 'hover:bg-zinc-50/80 p-1 -m-1' : ''
                                  }`}
                                >
                                  {previewEditMode && (
                                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1 text-[10px] font-sans text-zinc-500">
                                      <label className="inline-flex items-center gap-1 cursor-pointer font-semibold text-zinc-600">
                                        <input
                                          type="checkbox"
                                          checked={isSel}
                                          onChange={() => toggleSelectKey(selKey)}
                                          className="rounded accent-blue-600"
                                        />
                                        <span>Select role #{visIdx + 1}</span>
                                      </label>
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setResume((p) => ({
                                              ...p,
                                              experience: p.experience.map((it) =>
                                                it.id === exp.id ? { ...it, bullets: [...it.bullets, 'New achievement bullet...'] } : it
                                              ),
                                            }))
                                          }
                                          className="text-blue-600 font-semibold hover:underline"
                                        >
                                          + Bullet
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setResume((p) => ({
                                              ...p,
                                              experience: p.experience.map((it) =>
                                                it.id === exp.id ? { ...it, disabled: true } : it
                                              ),
                                            }))
                                          }
                                          className="hover:text-zinc-900"
                                        >
                                          Mute
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setResume((p) => ({
                                              ...p,
                                              experience: p.experience.filter((it) => it.id !== exp.id),
                                            }))
                                          }
                                          className="text-rose-600 font-semibold hover:underline"
                                        >
                                          Delete Role
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {previewEditMode ? (
                                    <div className="space-y-1">
                                      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                                        <AutoResizeTextarea
                                          value={exp.role}
                                          placeholder="Role Title"
                                          onChange={(val) =>
                                            setResume((p) => ({
                                              ...p,
                                              experience: p.experience.map((it) =>
                                                it.id === exp.id ? { ...it, role: val } : it
                                              ),
                                            }))
                                          }
                                          className="flex-1 min-w-[200px] bg-transparent font-bold text-zinc-950 leading-snug focus:outline-none focus:bg-blue-50/80 rounded px-1 -mx-1"
                                        />
                                        <div className="flex items-center gap-1 shrink-0 font-mono text-[11px] text-zinc-600">
                                          <input
                                            type="text"
                                            value={exp.startDate}
                                            placeholder="Start"
                                            onChange={(e) =>
                                              setResume((p) => ({
                                                ...p,
                                                experience: p.experience.map((it) =>
                                                  it.id === exp.id ? { ...it, startDate: e.target.value } : it
                                                ),
                                              }))
                                            }
                                            className="w-20 bg-transparent text-right focus:outline-none focus:bg-blue-50/80 rounded px-1"
                                          />
                                          <span>–</span>
                                          <input
                                            type="text"
                                            value={exp.endDate}
                                            placeholder="End"
                                            onChange={(e) =>
                                              setResume((p) => ({
                                                ...p,
                                                experience: p.experience.map((it) =>
                                                  it.id === exp.id ? { ...it, endDate: e.target.value } : it
                                                ),
                                              }))
                                            }
                                            className="w-20 bg-transparent text-right focus:outline-none focus:bg-blue-50/80 rounded px-1"
                                          />
                                        </div>
                                      </div>
                                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                                        <input
                                          type="text"
                                          value={exp.company}
                                          placeholder="Company / Organization"
                                          onChange={(e) =>
                                            setResume((p) => ({
                                              ...p,
                                              experience: p.experience.map((it) =>
                                                it.id === exp.id ? { ...it, company: e.target.value } : it
                                              ),
                                            }))
                                          }
                                          style={{ color: resume.settings.accentColor }}
                                          className="flex-1 min-w-[160px] bg-transparent font-semibold focus:outline-none focus:bg-blue-50/80 rounded px-1 -mx-1"
                                        />
                                        <input
                                          type="text"
                                          value={exp.location}
                                          placeholder="Location / Remote"
                                          onChange={(e) =>
                                            setResume((p) => ({
                                              ...p,
                                              experience: p.experience.map((it) =>
                                                it.id === exp.id ? { ...it, location: e.target.value } : it
                                              ),
                                            }))
                                          }
                                          className="w-48 sm:w-56 bg-transparent text-[11px] text-zinc-500 text-right focus:outline-none focus:bg-blue-50/80 rounded px-1"
                                        />
                                      </div>
                                      <ul className={`${previewBulletListClass} mt-1 space-y-1 text-zinc-800`}>
                                        {exp.bullets.map((b, idx) =>
                                          !dis.has(idx) ? (
                                            <li key={idx} className="group/bul">
                                              <div className="flex items-start gap-1.5">
                                                <AutoResizeTextarea
                                                  value={b}
                                                  placeholder="Write achievement bullet..."
                                                  onChange={(val) =>
                                                    setResume((p) => ({
                                                      ...p,
                                                      experience: p.experience.map((it) =>
                                                        it.id === exp.id
                                                          ? { ...it, bullets: it.bullets.map((old, bi) => (bi === idx ? val : old)) }
                                                          : it
                                                      ),
                                                    }))
                                                  }
                                                  className="flex-1 bg-transparent text-zinc-800 leading-snug focus:outline-none focus:bg-blue-50/80 rounded px-1 -mx-1"
                                                />
                                                <button
                                                  type="button"
                                                  disabled={aiBusyKey === `bul:${exp.id}:${idx}`}
                                                  title="AI Polish bullet with XYZ coach"
                                                  onClick={() => void handleSmartPolishBullet(exp.id, idx, b, exp.role, exp.company)}
                                                  className="text-[11px] font-sans text-blue-600 opacity-70 group-hover/bul:opacity-100 shrink-0 px-1 pt-0.5 disabled:opacity-30"
                                                >
                                                  {aiBusyKey === `bul:${exp.id}:${idx}` ? '…' : '✨'}
                                                </button>
                                                <button
                                                  type="button"
                                                  title="Delete bullet from preview"
                                                  onClick={() =>
                                                    setResume((p) => ({
                                                      ...p,
                                                      experience: p.experience.map((it) =>
                                                        it.id === exp.id
                                                          ? { ...it, bullets: it.bullets.filter((_, bi) => bi !== idx), disabledBulletIndexes: [] }
                                                          : it
                                                      ),
                                                    }))
                                                  }
                                                  className="text-[10px] font-sans text-rose-500 opacity-60 group-hover/bul:opacity-100 shrink-0 px-1 pt-0.5 font-bold"
                                                >
                                                  ✕
                                                </button>
                                              </div>
                                            </li>
                                          ) : null
                                        )}
                                      </ul>
                                    </div>
                                  ) : (
                                    <>
                                      {stacked ? (
                                        <div>
                                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                                            <span className="font-bold text-zinc-950">{exp.role || 'Role'}</span>
                                            <span className="text-[11px] text-zinc-600 font-mono">
                                              {[exp.startDate, exp.endDate].filter(Boolean).join(' – ')}
                                            </span>
                                          </div>
                                          <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11.5px]">
                                            <span style={{ color: resume.settings.accentColor }} className="font-medium">
                                              {exp.company}
                                            </span>
                                            {exp.location && <span className="text-zinc-500">{exp.location}</span>}
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                                          <span className="font-bold text-zinc-950">
                                            {exp.role || 'Role'}
                                            {exp.company ? ` — ${exp.company}` : ''}
                                          </span>
                                          <span className="text-[11px] text-zinc-600 font-mono">
                                            {[exp.startDate, exp.endDate].filter(Boolean).join(' – ')}
                                            {exp.location ? ` | ${exp.location}` : ''}
                                          </span>
                                        </div>
                                      )}
                                      <ul className={`${previewBulletListClass} mt-1 space-y-0.5 text-zinc-800`}>
                                        {exp.bullets.map((b, idx) =>
                                          !dis.has(idx) && b.trim() ? <li key={idx}>{b}</li> : null
                                        )}
                                      </ul>
                                    </>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      </section>
                    );
                  }

                  if (sec === 'projects' && (resume.projects.some((p) => !p.disabled) || previewEditMode)) {
                    return (
                      <section key={sec} className="group/sec">
                        <div className={`flex items-center justify-between ${ruleClass}`} style={{ borderColor: ruleBorder }}>
                          <h3 className={`text-[11px] font-bold ${caseClass}`} style={{ color: headingColor }}>
                            {getSectionTitle('projects', 'Projects')}
                          </h3>
                          {renderSectionControls('projects', () =>
                            setResume((p) => ({
                              ...p,
                              projects: [
                                ...p.projects,
                                { id: `proj-${Date.now()}`, name: 'New Project', date: '2025', url: '', techStack: '', bullets: ['Key achievement...'] },
                              ],
                            }))
                          )}
                        </div>
                        <div className="space-y-2.5">
                          {resume.projects
                            .filter((p) => !p.disabled)
                            .map((pr) => {
                              const selKey = `proj:${pr.id}`;
                              const isSel = selectedKeys.includes(selKey);
                              return (
                                <div key={pr.id} className={isSel ? 'ring-1 ring-blue-500 bg-blue-50/40 rounded p-1.5 -m-1.5' : ''}>
                                  {previewEditMode ? (
                                    <div className="space-y-1">
                                      <div className="flex items-start gap-1.5">
                                        <input
                                          type="checkbox"
                                          checked={isSel}
                                          onChange={() => toggleSelectKey(selKey)}
                                          className="rounded accent-blue-600 mt-1 shrink-0"
                                        />
                                        <AutoResizeTextarea
                                          value={pr.name}
                                          placeholder="Project Name — Subtitle"
                                          onChange={(val) =>
                                            setResume((p) => ({
                                              ...p,
                                              projects: p.projects.map((x) => (x.id === pr.id ? { ...x, name: val } : x)),
                                            }))
                                          }
                                          className="flex-1 bg-transparent font-bold text-zinc-950 leading-snug focus:outline-none focus:bg-blue-50/80 rounded px-1"
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setResume((p) => ({
                                              ...p,
                                              projects: p.projects.map((x) =>
                                                x.id === pr.id ? { ...x, bullets: [...x.bullets, 'New project outcome...'] } : x
                                              ),
                                            }))
                                          }
                                          className="text-[10px] font-sans text-blue-600 font-semibold px-1 pt-0.5 shrink-0"
                                        >
                                          + Bullet
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setResume((p) => ({
                                              ...p,
                                              projects: p.projects.filter((x) => x.id !== pr.id),
                                            }))
                                          }
                                          className="text-[10px] font-sans text-rose-500 font-bold px-1 pt-0.5 shrink-0"
                                        >
                                          Delete
                                        </button>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-2 pl-5 text-[11px] text-zinc-600">
                                        <input
                                          type="text"
                                          value={pr.techStack || ''}
                                          placeholder="Tech stack (comma-separated)"
                                          onChange={(e) =>
                                            setResume((p) => ({
                                              ...p,
                                              projects: p.projects.map((x) =>
                                                x.id === pr.id ? { ...x, techStack: e.target.value } : x
                                              ),
                                            }))
                                          }
                                          className="flex-1 min-w-[160px] bg-transparent text-zinc-600 focus:outline-none focus:bg-blue-50/80 rounded px-1"
                                        />
                                        <input
                                          type="text"
                                          value={pr.url}
                                          placeholder="URL / GitHub"
                                          onChange={(e) =>
                                            setResume((p) => ({
                                              ...p,
                                              projects: p.projects.map((x) =>
                                                x.id === pr.id ? { ...x, url: e.target.value } : x
                                              ),
                                            }))
                                          }
                                          className="w-44 bg-transparent font-mono text-zinc-600 text-right focus:outline-none focus:bg-blue-50/80 rounded px-1"
                                        />
                                      </div>
                                      <ul className={`${previewBulletListClass} space-y-0.5 text-zinc-800`}>
                                        {pr.bullets.map((b, idx) => (
                                          <li key={idx} className="group/pbul">
                                            <div className="flex items-start gap-1">
                                              <AutoResizeTextarea
                                                value={b}
                                                placeholder="Project deliverable or metric..."
                                                onChange={(val) =>
                                                  setResume((p) => ({
                                                    ...p,
                                                    projects: p.projects.map((x) =>
                                                      x.id === pr.id
                                                        ? { ...x, bullets: x.bullets.map((ob, bi) => (bi === idx ? val : ob)) }
                                                        : x
                                                    ),
                                                  }))
                                                }
                                                className="flex-1 bg-transparent text-zinc-800 leading-snug focus:outline-none focus:bg-blue-50/80 rounded px-1"
                                              />
                                              <button
                                                type="button"
                                                title="Delete project bullet"
                                                onClick={() =>
                                                  setResume((p) => ({
                                                    ...p,
                                                    projects: p.projects.map((x) =>
                                                      x.id === pr.id
                                                        ? { ...x, bullets: x.bullets.filter((_, bi) => bi !== idx) }
                                                        : x
                                                    ),
                                                  }))
                                                }
                                                className="text-[10px] font-sans text-rose-500 opacity-60 group-hover/pbul:opacity-100 shrink-0 px-1 pt-0.5 font-bold"
                                              >
                                                ✕
                                              </button>
                                            </div>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  ) : (
                                    <>
                                      <div className="flex items-baseline justify-between gap-2">
                                        <span className="font-bold text-zinc-950">
                                          {pr.name}
                                          {pr.techStack ? ` [${pr.techStack}]` : ''}
                                        </span>
                                        <span className="text-[11px] text-zinc-600 font-mono">
                                          {[pr.url, pr.date].filter(Boolean).join(' | ')}
                                        </span>
                                      </div>
                                      <ul className={`${previewBulletListClass} mt-0.5 text-zinc-800`}>
                                        {pr.bullets.filter(Boolean).map((b, idx) => (
                                          <li key={idx}>{b}</li>
                                        ))}
                                      </ul>
                                    </>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      </section>
                    );
                  }

                  if (sec === 'skills' && (resume.skills.some((s) => s.items.length > 0) || previewEditMode)) {
                    const sLayout = resume.settings.skillsLayout || 'grouped-lines';
                    return (
                      <section key={sec} className="group/sec">
                        <div className={`flex items-center justify-between ${ruleClass}`} style={{ borderColor: ruleBorder }}>
                          <h3 className={`text-[11px] font-bold ${caseClass}`} style={{ color: headingColor }}>
                            {getSectionTitle('skills', 'Technical Skills')}
                          </h3>
                          {renderSectionControls('skills', () =>
                            setResume((p) => ({
                              ...p,
                              skills: [...p.skills, { id: `sk-${Date.now()}`, group: 'Additional', items: ['Skill A', 'Skill B'] }],
                            }))
                          )}
                        </div>
                        {previewEditMode ? (
                          <div className="space-y-1.5 text-zinc-800">
                            {resume.skills.map((s) => {
                              const selKey = `sk:${s.id}`;
                              const isSel = selectedKeys.includes(selKey);
                              return (
                                <div key={s.id} className={`flex items-start gap-1.5 ${isSel ? 'ring-1 ring-blue-500 bg-blue-50/40 rounded px-1' : ''}`}>
                                  <input
                                    type="checkbox"
                                    checked={isSel}
                                    onChange={() => toggleSelectKey(selKey)}
                                    className="rounded accent-blue-600 mt-1 shrink-0"
                                  />
                                  <input
                                    type="text"
                                    value={s.group}
                                    onChange={(e) =>
                                      setResume((p) => ({
                                        ...p,
                                        skills: p.skills.map((g) => (g.id === s.id ? { ...g, group: e.target.value } : g)),
                                      }))
                                    }
                                    className="w-32 sm:w-36 bg-transparent font-semibold text-zinc-950 focus:outline-none focus:bg-blue-50/80 rounded px-1 shrink-0"
                                  />
                                  <AutoResizeTextarea
                                    value={s.items.join(', ')}
                                    onChange={(val) =>
                                      setResume((p) => ({
                                        ...p,
                                        skills: p.skills.map((g) =>
                                          g.id === s.id
                                            ? { ...g, items: val.split(',').map((t) => t.trim()).filter(Boolean) }
                                            : g
                                        ),
                                      }))
                                    }
                                    className="flex-1 bg-transparent text-zinc-800 leading-snug focus:outline-none focus:bg-blue-50/80 rounded px-1"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setResume((p) => ({ ...p, skills: p.skills.filter((g) => g.id !== s.id) }))
                                    }
                                    className="text-[10px] font-sans text-rose-500 font-bold px-1 pt-0.5 shrink-0"
                                  >
                                    ✕
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        ) : sLayout === 'inline-tags' ? (
                          <p className="text-zinc-800">{resume.skills.flatMap((s) => s.items).join('  •  ')}</p>
                        ) : (
                          <div
                            className={`text-zinc-800 ${
                              sLayout === 'two-column-grid' ? 'grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1' : 'space-y-1'
                            }`}
                          >
                            {resume.skills.map(
                              (s) =>
                                s.items.length > 0 && (
                                  <p key={s.id}>
                                    <strong className="font-semibold text-zinc-950">{s.group}:</strong> {s.items.join(', ')}
                                  </p>
                                )
                            )}
                          </div>
                        )}
                      </section>
                    );
                  }

                  if (sec === 'education' && (resume.education.length > 0 || previewEditMode)) {
                    return (
                      <section key={sec} className="group/sec">
                        <div className={`flex items-center justify-between ${ruleClass}`} style={{ borderColor: ruleBorder }}>
                          <h3 className={`text-[11px] font-bold ${caseClass}`} style={{ color: headingColor }}>
                            {getSectionTitle('education', 'Education')}
                          </h3>
                          {renderSectionControls('education', () =>
                            setResume((p) => ({
                              ...p,
                              education: [...p.education, { id: `edu-${Date.now()}`, school: 'University', degree: 'Degree', field: '', date: '2024', gpa: '' }],
                            }))
                          )}
                        </div>
                        <div className="space-y-1.5 text-zinc-800">
                          {resume.education.map((ed) => {
                            const selKey = `edu:${ed.id}`;
                            const isSel = selectedKeys.includes(selKey);
                            return previewEditMode ? (
                              <div key={ed.id} className={`flex items-start gap-1.5 ${isSel ? 'ring-1 ring-blue-500 bg-blue-50/40 rounded px-1' : ''}`}>
                                <input
                                  type="checkbox"
                                  checked={isSel}
                                  onChange={() => toggleSelectKey(selKey)}
                                  className="rounded accent-blue-600 mt-1 shrink-0"
                                />
                                <AutoResizeTextarea
                                  value={ed.degree}
                                  placeholder="Degree"
                                  onChange={(val) =>
                                    setResume((p) => ({
                                      ...p,
                                      education: p.education.map((x) => (x.id === ed.id ? { ...x, degree: val } : x)),
                                    }))
                                  }
                                  className="flex-1 min-w-[140px] bg-transparent font-semibold text-zinc-950 leading-snug focus:outline-none focus:bg-blue-50/80 rounded px-1"
                                />
                                <AutoResizeTextarea
                                  value={ed.school}
                                  placeholder="School"
                                  onChange={(val) =>
                                    setResume((p) => ({
                                      ...p,
                                      education: p.education.map((x) => (x.id === ed.id ? { ...x, school: val } : x)),
                                    }))
                                  }
                                  className="flex-1 min-w-[120px] bg-transparent text-zinc-800 leading-snug focus:outline-none focus:bg-blue-50/80 rounded px-1"
                                />
                                <input
                                  type="text"
                                  value={ed.date}
                                  placeholder="Date"
                                  onChange={(e) =>
                                    setResume((p) => ({
                                      ...p,
                                      education: p.education.map((x) => (x.id === ed.id ? { ...x, date: e.target.value } : x)),
                                    }))
                                  }
                                  className="w-20 bg-transparent text-[11px] font-mono text-zinc-600 text-right focus:outline-none focus:bg-blue-50/80 rounded px-1 shrink-0"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setResume((p) => ({ ...p, education: p.education.filter((x) => x.id !== ed.id) }))
                                  }
                                  className="text-[10px] font-sans text-rose-500 font-bold px-1 pt-0.5 shrink-0"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <div key={ed.id} className="flex flex-wrap items-baseline justify-between gap-2">
                                <span>
                                  <strong className="font-semibold text-zinc-950">{ed.degree}</strong>
                                  {ed.school ? ` — ${ed.school}` : ''}
                                  {ed.gpa ? ` (${ed.gpa})` : ''}
                                </span>
                                <span className="text-[11px] text-zinc-600 font-mono">{ed.date}</span>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  }

                  if (sec === 'certifications' && resume.certifications.filter(Boolean).length > 0) {
                    return (
                      <section key={sec} className="group/sec">
                        <div className={`flex items-center justify-between ${ruleClass}`} style={{ borderColor: ruleBorder }}>
                          <h3 className={`text-[11px] font-bold ${caseClass}`} style={{ color: headingColor }}>
                            {getSectionTitle('certifications', 'Certifications')}
                          </h3>
                          {renderSectionControls('certifications', () =>
                            setResume((p) => ({ ...p, certifications: [...p.certifications, 'New Certification'] }))
                          )}
                        </div>
                        <ul className={`${previewBulletListClass} space-y-1 text-zinc-800`}>
                          {resume.certifications.map((c, idx) =>
                            c.trim() || previewEditMode ? (
                              <li key={idx}>
                                {previewEditMode ? (
                                  <div className="flex items-start gap-1.5">
                                    <input
                                      type="checkbox"
                                      checked={selectedKeys.includes(`cert:${idx}`)}
                                      onChange={() => toggleSelectKey(`cert:${idx}`)}
                                      className="rounded accent-blue-600 mt-1 shrink-0"
                                    />
                                    <AutoResizeTextarea
                                      value={c}
                                      onChange={(val) =>
                                        setResume((p) => ({
                                          ...p,
                                          certifications: p.certifications.map((it, i) => (i === idx ? val : it)),
                                        }))
                                      }
                                      className="flex-1 bg-transparent text-zinc-800 leading-snug focus:outline-none focus:bg-blue-50/80 rounded px-1"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setResume((p) => ({
                                          ...p,
                                          certifications: p.certifications.filter((_, i) => i !== idx),
                                        }))
                                      }
                                      className="text-[10px] font-sans text-rose-500 font-bold px-1 pt-0.5 shrink-0"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                ) : (
                                  c
                                )}
                              </li>
                            ) : null
                          )}
                        </ul>
                      </section>
                    );
                  }

                  if (sec === 'awards' && (resume.awards || []).filter(Boolean).length > 0) {
                    return (
                      <section key={sec} className="group/sec">
                        <div className={`flex items-center justify-between ${ruleClass}`} style={{ borderColor: ruleBorder }}>
                          <h3 className={`text-[11px] font-bold ${caseClass}`} style={{ color: headingColor }}>
                            {getSectionTitle('awards', 'Honors & Awards')}
                          </h3>
                          {renderSectionControls('awards')}
                        </div>
                        <ul className={`${previewBulletListClass} space-y-1 text-zinc-800`}>
                          {(resume.awards || []).map((a, idx) => (
                            <li key={idx}>
                              {previewEditMode ? (
                                <div className="flex items-start gap-1.5">
                                  <input
                                    type="checkbox"
                                    checked={selectedKeys.includes(`award:${idx}`)}
                                    onChange={() => toggleSelectKey(`award:${idx}`)}
                                    className="rounded accent-blue-600 mt-1 shrink-0"
                                  />
                                  <AutoResizeTextarea
                                    value={a}
                                    onChange={(val) =>
                                      setResume((p) => ({
                                        ...p,
                                        awards: (p.awards || []).map((it, i) => (i === idx ? val : it)),
                                      }))
                                    }
                                    className="flex-1 bg-transparent text-zinc-800 leading-snug focus:outline-none focus:bg-blue-50/80 rounded px-1"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setResume((p) => ({
                                        ...p,
                                        awards: (p.awards || []).filter((_, i) => i !== idx),
                                      }))
                                    }
                                    className="text-[10px] font-sans text-rose-500 font-bold px-1 pt-0.5 shrink-0"
                                  >
                                    ✕
                                  </button>
                                </div>
                              ) : (
                                a
                              )}
                            </li>
                          ))}
                        </ul>
                      </section>
                    );
                  }

                  if (sec === 'publications' && (resume.publications || []).length > 0) {
                    return (
                      <section key={sec} className="group/sec">
                        <div className={`flex items-center justify-between ${ruleClass}`} style={{ borderColor: ruleBorder }}>
                          <h3 className={`text-[11px] font-bold ${caseClass}`} style={{ color: headingColor }}>
                            {getSectionTitle('publications', 'Publications')}
                          </h3>
                          {renderSectionControls('publications')}
                        </div>
                        <ul className={`${previewBulletListClass} space-y-1 text-zinc-800`}>
                          {(resume.publications || []).map((pub) => (
                            <li key={pub.id}>
                              {previewEditMode ? (
                                <div className="flex items-start gap-1.5">
                                  <input
                                    type="checkbox"
                                    checked={selectedKeys.includes(`pub:${pub.id}`)}
                                    onChange={() => toggleSelectKey(`pub:${pub.id}`)}
                                    className="rounded accent-blue-600 mt-1 shrink-0"
                                  />
                                  <AutoResizeTextarea
                                    value={pub.title}
                                    onChange={(val) =>
                                      setResume((p) => ({
                                        ...p,
                                        publications: (p.publications || []).map((x) =>
                                          x.id === pub.id ? { ...x, title: val } : x
                                        ),
                                      }))
                                    }
                                    className="flex-1 bg-transparent font-semibold text-zinc-800 leading-snug focus:outline-none focus:bg-blue-50/80 rounded px-1"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setResume((p) => ({
                                        ...p,
                                        publications: (p.publications || []).filter((x) => x.id !== pub.id),
                                      }))
                                    }
                                    className="text-[10px] font-sans text-rose-500 font-bold px-1 pt-0.5 shrink-0"
                                  >
                                    ✕
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <strong>{pub.title}</strong>
                                  {pub.venue ? ` — ${pub.venue}` : ''}
                                  {pub.date ? ` (${pub.date})` : ''}
                                </>
                              )}
                            </li>
                          ))}
                        </ul>
                      </section>
                    );
                  }

                  return null;
                })}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
