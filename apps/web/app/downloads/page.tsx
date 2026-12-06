'use client';

/**
 * Project MUXARO - My Downloads (60-Minute Ephemeral Cloud Storage & Session History)
 * Features:
 * - 60-minute ephemeral session history synced with local storage & API
 * - Live per-second countdown timers with color-coded urgency and tabular-nums
 * - Copy Resumable Link with instant clipboard feedback
 * - Direct download streaming trigger
 * - Instant "Delete Now" cloud purge
 * - Filter by All, Video, Audio, Archives + instant search
 * - Hallmark compliant tokenized layout, no blanket all-property transitions
 *
 * Bug fixes (Wave 2):
 * - BUG 1: Expired rows now show disabled buttons + 'Expired' badge + 'Re-analyze' action
 * - BUG 2: Real MIME type (from Content-Type) and actual byte size stored and displayed
 * - BUG 3: HEAD-request sync verifies R2 presigned URL liveness on page load
 * - BUG 4: Single-file downloads are NEVER wrapped in .zip
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Download,
  Clock,
  Trash2,
  Copy,
  Check,
  Film,
  Music,
  Archive,
  RefreshCw,
  Search,
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { api } from '@/lib/api-client';

// ---------------------------------------------------------------------------
// Data model
// ---------------------------------------------------------------------------

export interface DownloadItem {
  id: string;
  jobId: string;
  title: string;
  /** Real file extension derived from Content-Type (e.g. 'mp4', 'm4a', 'webm'). */
  format: string;
  /** Real byte size from the media backend or R2 metadata. 0 when unknown. */
  fileSize: number;
  createdAt: string;
  /** ISO date string — 60 minutes from job creation for R2 presigned URLs. */
  expiresAt: string;
  downloadUrl: string;
  type: 'video' | 'audio' | 'archive';
  /** Original source URL — used by Re-analyze to prefill homepage. */
  sourceUrl?: string;
  /** True when a HEAD check confirmed the presigned URL is no longer alive. */
  urlExpired?: boolean;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'muxaro_downloads_history_v1';

// MIME type → file extension map (Content-Type prefix to extension)
const MIME_EXT_MAP: Record<string, string> = {
  'video/mp4':  'mp4',
  'video/webm': 'webm',
  'video/x-matroska': 'mkv',
  'video/quicktime': 'mov',
  'video/x-msvideo': 'avi',
  'video/3gpp': '3gp',
  'audio/mpeg': 'mp3',
  'audio/mp4':  'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac':  'aac',
  'audio/ogg':  'ogg',
  'audio/opus': 'opus',
  'audio/flac': 'flac',
  'audio/wav':  'wav',
  'audio/x-wav': 'wav',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
};

/** Derive a clean file extension from a MIME type string. */
function mimeToExt(mime: string | null | undefined, fallback = 'mp4'): string {
  if (!mime) return fallback;
  const base = mime.split(';')[0].trim().toLowerCase();
  if (MIME_EXT_MAP[base]) return MIME_EXT_MAP[base];
  // Last resort: take the subtype part (e.g. video/mp4 → mp4)
  const sub = base.split('/')[1];
  return sub && sub.length <= 5 ? sub : fallback;
}

/** Derive 'video' | 'audio' | 'archive' from MIME or format string. */
function deriveType(
  mime: string | null | undefined,
  format: string,
  operation: string
): 'video' | 'audio' | 'archive' {
  const mimeBase = (mime || '').split(';')[0].trim().toLowerCase();
  if (mimeBase.startsWith('audio/')) return 'audio';
  if (mimeBase === 'application/zip' || mimeBase === 'application/x-zip-compressed') return 'archive';

  const fmt = format.toLowerCase();
  if (['mp3', 'wav', 'flac', 'aac', 'm4a', 'opus', 'ogg'].includes(fmt)) return 'audio';

  const op = operation.toUpperCase();
  if (op === 'EXTRACT_AUDIO') return 'audio';
  if (op === 'BATCH') return 'archive';

  // Single-file downloads are NEVER 'archive' (BUG 4)
  return 'video';
}

// ---------------------------------------------------------------------------
// Page component
// ---------------------------------------------------------------------------

function getRemainingTimeSnapshot(item: DownloadItem, nowMs: number) {
  if (item.urlExpired || new Date(item.expiresAt).getTime() <= nowMs) {
    return { text: 'Expired', expired: true, urgency: 'expired' as const };
  }
  const expiry = new Date(item.expiresAt).getTime();
  const diffMs = expiry - nowMs;
  const totalMinutes = Math.floor(diffMs / (1000 * 60));
  const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const text = `${totalMinutes}m ${pad(seconds)}s remaining`;

  let urgency: 'normal' | 'warning' | 'danger' = 'normal';
  if (totalMinutes < 10) urgency = 'danger';
  else if (totalMinutes < 25) urgency = 'warning';

  return { text, expired: false, urgency };
}

function formatFileSizeBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const DownloadItemRow = React.memo(function DownloadItemRow({
  item,
  isCopied,
  onCopyLink,
  onDownloadClick,
  onReanalyze,
  onDeleteNow,
}: {
  item: DownloadItem;
  isCopied: boolean;
  onCopyLink: (item: DownloadItem) => void;
  onDownloadClick: (jobId: string) => void;
  onReanalyze: (item: DownloadItem) => void;
  onDeleteNow: (jobId: string) => void;
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const expiryMs = new Date(item.expiresAt).getTime();
  const shouldTick = !item.urlExpired && expiryMs > nowMs;

  useEffect(() => {
    if (!shouldTick) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [shouldTick]);

  const countdown = getRemainingTimeSnapshot(item, nowMs);
  const expired = countdown.expired;

  return (
    <div
      className={`p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors duration-150 ${
        expired ? 'bg-[var(--muxaro-bg-base)] opacity-75' : 'hover:bg-[var(--muxaro-bg-base)]'
      }`}
    >
      {/* Media Icon & Info */}
      <div className="flex items-start gap-3.5 min-w-0">
        <span
          className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
            expired
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400'
              : 'bg-[var(--muxaro-tag-pill-bg)] text-[var(--muxaro-indigo)]'
          }`}
        >
          {item.type === 'video' ? (
            <Film className="w-5 h-5" />
          ) : item.type === 'audio' ? (
            <Music className="w-5 h-5" />
          ) : (
            <Archive className="w-5 h-5" />
          )}
        </span>
        <div className="space-y-1 min-w-0">
          <h3 className="text-sm font-bold text-[var(--muxaro-text-primary)] truncate">
            {item.title}
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muxaro-text-secondary)]">
            <span className="font-mono font-semibold px-1.5 py-0.5 rounded bg-surface-elevated border border-line text-[11px]">
              {item.format.toUpperCase()}
            </span>
            <span>•</span>
            <span>{formatFileSizeBytes(item.fileSize)}</span>
            <span>•</span>
            <span className="font-mono text-slate-400 text-[11px]">{item.jobId}</span>
          </div>
        </div>
      </div>

      {/* Expiry Countdown & Actions */}
      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold tabular-nums ${
            expired
              ? 'bg-red-500/10 text-red-600'
              : countdown.urgency === 'danger'
              ? 'bg-red-500/15 text-red-600 animate-pulse'
              : countdown.urgency === 'warning'
              ? 'bg-amber-500/15 text-amber-600'
              : 'bg-emerald-500/15 text-emerald-600'
          }`}
          title="Time remaining before temporary file is securely erased"
        >
          <Clock className="w-3.5 h-3.5" />
          <span className="tabular-nums">{countdown.text}</span>
        </div>

        {expired ? (
          <>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-500/30 bg-red-500/8 text-xs font-semibold text-red-600 dark:text-red-400 select-none">
              <AlertCircle className="w-3.5 h-3.5" />
              Expired
            </span>

            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--muxaro-border)] bg-[var(--muxaro-bg-surface)] text-xs font-semibold text-[var(--muxaro-text-tertiary)] opacity-40 cursor-not-allowed"
              style={{ pointerEvents: 'none' }}
              title="Link has expired"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Link</span>
            </button>

            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-400 dark:text-slate-500 text-xs font-bold opacity-50 cursor-not-allowed"
              style={{ pointerEvents: 'none' }}
              title="File has expired"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>

            <button
              type="button"
              onClick={() => onReanalyze(item)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--muxaro-indigo)]/40 text-xs font-semibold text-[var(--muxaro-indigo)] hover:bg-[var(--muxaro-indigo)]/8 transition-colors duration-150"
              title="Re-analyze the original source URL"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Re-analyze</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onCopyLink(item)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--muxaro-border)] bg-[var(--muxaro-bg-surface)] text-xs font-semibold text-[var(--muxaro-text-secondary)] hover:bg-[var(--muxaro-bg-elevated)] transition-colors duration-150"
              title="Copy direct resumable download link"
            >
              {isCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-emerald-600">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Link</span>
                </>
              )}
            </button>

            <a
              href={item.downloadUrl}
              download
              onClick={() => onDownloadClick(item.jobId)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--muxaro-indigo)] text-white text-xs font-bold hover:opacity-95 transition-opacity"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </a>
          </>
        )}

        <button
          type="button"
          onClick={() => onDeleteNow(item.jobId)}
          className="p-2 rounded-xl border border-red-500/20 text-red-500 hover:bg-red-500/10 transition-colors duration-150"
          title="Instant Delete Now (Purges cloud storage immediately)"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
});

export default function DownloadsPage() {
  const router = useRouter();
  const [items, setItems] = useState<DownloadItem[]>([]);
  const [filterType, setFilterType] = useState<'all' | 'video' | 'audio' | 'archive'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  /** Tracks which job IDs have had their URL HEAD-checked. */
  const headCheckedRef = useRef<Set<string>>(new Set());

  // -------------------------------------------------------------------------
  // Sync: on page load, HEAD-check every non-expired R2 presigned URL
  // -------------------------------------------------------------------------

  const syncUrlLiveness = useCallback(async (list: DownloadItem[]) => {
    const toCheck = list.filter((item) => {
      if (headCheckedRef.current.has(item.jobId)) return false;
      const expiry = new Date(item.expiresAt).getTime();
      if (Date.now() >= expiry) return false; // already locally expired
      return item.downloadUrl?.startsWith('http');
    });

    if (toCheck.length === 0) return;

    const results = await Promise.allSettled(
      toCheck.map(async (item) => {
        headCheckedRef.current.add(item.jobId);
        try {
          const res = await fetch(item.downloadUrl, { method: 'HEAD', cache: 'no-store' });
          return { jobId: item.jobId, alive: res.ok };
        } catch {
          // Network error — assume still alive rather than false-positive expire
          return { jobId: item.jobId, alive: true };
        }
      })
    );

    const deadIds = new Set<string>();
    for (const result of results) {
      if (result.status === 'fulfilled' && !result.value.alive) {
        deadIds.add(result.value.jobId);
      }
    }

    if (deadIds.size === 0) return;

    setItems((prev) => {
      const updated = prev.map((item) =>
        deadIds.has(item.jobId) ? { ...item, urlExpired: true } : item
      );
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, []);

  // -------------------------------------------------------------------------
  // Load history
  // -------------------------------------------------------------------------

  const loadHistory = useCallback(async () => {
    setIsLoading(true);
    let localList: DownloadItem[] = [];

    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          localList = JSON.parse(raw);
        }
      } catch {}
    }

    // Locally mark entries that have passed their expiresAt timestamp (BUG 3)
    const now = Date.now();
    localList = localList.map((item) => {
      const expiry = new Date(item.expiresAt).getTime();
      if (now >= expiry && !item.urlExpired) {
        return { ...item, urlExpired: true };
      }
      return item;
    });

    // Attempt to merge server history
    try {
      const serverJobs = await api.listJobs().catch(() => []);
      if (Array.isArray(serverJobs)) {
        const mappedServer: DownloadItem[] = serverJobs
          .filter((j: any) => j.status === 'READY' && j.downloadUrl)
          .map((j: any) => {
            const operation = String(j.operation || '').toUpperCase();
            const isBatch = operation === 'BATCH' || j.jobType === 'batch' || j.jobType === 'playlist';

            // BUG 4: Single-file downloads are NEVER 'archive' / .zip
            // Only 2+ file batch operations produce a zip
            const isTrueArchive = isBatch && Boolean(j.batchId);

            // BUG 2: Use real MIME from artifact or Content-Type, not guesses
            const realMime: string | undefined =
              j.artifact?.mimeType ||
              j.directMimeType ||
              j.mimeType ||
              undefined;

            const isAudio =
              operation === 'EXTRACT_AUDIO' ||
              j.jobType === 'extract_audio' ||
              (realMime && realMime.startsWith('audio/')) ||
              ['mp3', 'wav', 'flac', 'aac', 'm4a', 'opus'].includes(
                String(j.targetFormat || '').toLowerCase()
              );

            const derivedType = isTrueArchive
              ? 'archive'
              : deriveType(realMime, String(j.targetFormat || 'mp4'), operation);

            // Real file extension from MIME (BUG 2)
            const realFormat = isTrueArchive
              ? 'zip'
              : realMime
              ? mimeToExt(realMime, String(j.targetFormat || isAudio ? 'mp3' : 'mp4').toLowerCase())
              : String(j.targetFormat || (isAudio ? 'mp3' : 'mp4')).toLowerCase();

            // Real byte size (BUG 2) — prefer artifact.size/sizeBytes, then outputSizeBytes
            const realSize: number =
              j.artifact?.size ??
              j.artifact?.sizeBytes ??
              j.outputSizeBytes ??
              0;

            const created = new Date(j.createdAt || Date.now());
            const expires = j.expiresAt
              ? new Date(j.expiresAt).toISOString()
              : new Date(created.getTime() + 60 * 60 * 1000).toISOString();

            const jId = (j.id || j.jobId || `job_${Math.random().toString(36).slice(2, 8)}`) as string;

            const expiredByTime = now >= new Date(expires).getTime();

            return {
              id: jId,
              jobId: jId,
              title: j.inputTitle || j.outputFilename || j.artifact?.filename || `Media Export (${jId.slice(0, 8)})`,
              format: realFormat,
              fileSize: realSize,
              createdAt: created.toISOString(),
              expiresAt: expires,
              downloadUrl: j.downloadUrl,
              type: derivedType,
              sourceUrl: j.sourceUrl || undefined,
              urlExpired: expiredByTime,
            } satisfies DownloadItem;
          });

        // Merge without duplicates (server data wins for existing IDs)
        const map = new Map<string, DownloadItem>();
        for (const it of localList) {
          map.set(it.jobId, it);
        }
        for (const it of mappedServer) {
          map.set(it.jobId, it);
        }
        localList = Array.from(map.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }
    } catch {}

    setItems(localList);
    setIsLoading(false);

    // Fire-and-forget HEAD checks after state is set
    void syncUrlLiveness(localList);
  }, [syncUrlLiveness]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // Persist local changes
  const saveItems = (updated: DownloadItem[]) => {
    setItems(updated);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {}
    }
  };

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  // Instant Delete Now
  const handleDeleteNow = useCallback(async (jobId: string) => {
    setItems((prev) => {
      const updated = prev.filter((i) => i.jobId !== jobId);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        } catch {}
      }
      return updated;
    });

    try {
      await fetch(`/api/v1/jobs/${encodeURIComponent(jobId)}`, {
        method: 'DELETE',
      }).catch(() => {});
    } catch {}
  }, []);

  // Copy Resumable Link (disabled when expired — guard in JSX too)
  const handleCopyLink = useCallback(async (item: DownloadItem) => {
    if (item.urlExpired || new Date(item.expiresAt).getTime() <= Date.now()) return;
    const fullUrl = item.downloadUrl.startsWith('http')
      ? item.downloadUrl
      : `${window.location.origin}${item.downloadUrl}`;

    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {}
  }, []);

  // Re-analyze: navigate home with source URL prefilled (BUG 1)
  const handleReanalyze = useCallback(
    (item: DownloadItem) => {
      if (item.sourceUrl) {
        router.push(`/?url=${encodeURIComponent(item.sourceUrl)}`);
      } else {
        router.push('/');
      }
    },
    [router]
  );

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  /** An entry is considered expired if its timestamp has passed OR the HEAD check failed. */
  function isItemExpired(item: DownloadItem): boolean {
    if (item.urlExpired) return true;
    return new Date(item.expiresAt).getTime() <= Date.now();
  }

  /** Human-readable file size (e.g. '24.3 MB'). Returns '—' when size is 0 or unknown. */
  function formatFileSize(bytes: number): string {
    if (!bytes || bytes <= 0) return '—';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterType !== 'all' && item.type !== filterType) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        return (
          item.title.toLowerCase().includes(query) ||
          item.format.toLowerCase().includes(query) ||
          item.jobId.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [items, filterType, searchQuery]);

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const [verifiedHash, setVerifiedHash] = useState<{ name: string; sha256: string; bytes: number } | null>(null);
  const [hashingFile, setHashingFile] = useState(false);

  const handleComputeLocalSha256 = async (file: File) => {
    setHashingFile(true);
    try {
      const buf = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buf);
      const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
      setVerifiedHash({ name: file.name, sha256: hex, bytes: file.size });
    } catch {
      setVerifiedHash(null);
    } finally {
      setHashingFile(false);
    }
  };

  return (
    <div className="w-full max-w-[1240px] mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Desktop & Android Release Verification Section */}
      <section
        aria-labelledby="companion-releases-heading"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="companion-releases-heading"
              className="text-lg sm:text-xl font-display font-semibold text-content tracking-[-0.02em]"
            >
              Desktop &amp; Android Companion Apps
            </h2>
            <p className="text-xs sm:text-sm text-content-secondary max-w-2xl">
              Process files over 500 MB without browser 2 GB RAM caps. All public binaries, release tags, and checksums are distributed strictly through GitHub Releases so builds remain inspectable.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="https://github.com/SubhransuNayak007/muxaro/releases"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand text-brand-fg text-xs font-semibold hover:bg-brand-hover transition-colors"
            >
              <span>GitHub Releases</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            <Link
              href="/docs/security"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-line bg-surface-elevated text-xs font-semibold text-content hover:border-line-hover transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>Security &amp; CSP</span>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl border border-line bg-surface-elevated space-y-1.5">
            <div className="flex items-center justify-between font-semibold text-content">
              <span>Windows x64 &amp; Android Builds</span>
              <span className="font-mono text-[11px] text-content-secondary">GitHub Source &amp; Releases</span>
            </div>
            <p className="text-content-secondary leading-relaxed">
              Release artifacts ship with per-build <code className="font-mono">SHA256SUMS.txt</code> in the release notes. Windows &amp; Android packages are self-signed/unsigned unless otherwise noted in the release tag.
            </p>
            <div className="font-mono text-[11px] text-content-secondary pt-1">
              Verify locally: <code className="text-content">certutil -hashfile muxaro-setup.exe SHA256</code>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-line bg-surface-elevated space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-content">Offline Binary SHA-256 Verifier</span>
              <label className="px-2.5 py-1 rounded-lg border border-line bg-surface hover:border-brand text-[11px] font-semibold text-content cursor-pointer">
                <input
                  type="file"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleComputeLocalSha256(f);
                    e.target.value = '';
                  }}
                />
                {hashingFile ? 'Hashing…' : 'Check Local File'}
              </label>
            </div>
            {verifiedHash ? (
              <div className="font-mono text-[11px] space-y-0.5 break-all">
                <div className="text-content font-medium">{verifiedHash.name} ({formatFileSize(verifiedHash.bytes)})</div>
                <div className="text-success select-all">{verifiedHash.sha256}</div>
              </div>
            ) : (
              <p className="text-content-secondary leading-relaxed">
                Drop or select a downloaded <code className="font-mono">.exe</code> or <code className="font-mono">.apk</code> to compute its real SHA-256 digest in browser memory before installing.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Header & 60m Retention Notice */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-line pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-display font-semibold tracking-[-0.03em] text-content">
            Downloads &amp; Session History
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary">
            60-minute temporary retention. Files purge automatically on expiry.
          </p>
        </div>

        <button
          type="button"
          onClick={loadHistory}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-line bg-surface text-xs font-semibold text-content hover:border-line-hover transition-colors self-start md:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
          <span>Sync session</span>
        </button>
      </div>

      {/* Retention Guarantee Card */}
      <div className="p-4 rounded-2xl border border-line bg-surface flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs text-content-secondary">
          <ShieldCheck className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-content">Temporary encrypted retention:</strong> Converted outputs clear automatically after 60 minutes.
          </span>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline shrink-0"
        >
          <span>Open studio</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Type Tabs (Fast iOS Segmented Pill) */}
        <div
          role="tablist"
          aria-label="Filter downloads by type"
          className="inline-flex items-center gap-1 p-1 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.05] dark:border-white/[0.08]"
        >
          {(
            [
              { id: 'all', label: 'All Files' },
              { id: 'video', label: 'Videos' },
              { id: 'audio', label: 'Audio' },
              { id: 'archive', label: 'ZIP Archives' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={filterType === t.id}
              onClick={() => setFilterType(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors duration-150 ${
                filterType === t.id
                  ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-sm'
                  : 'text-content-secondary hover:text-content'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-[var(--muxaro-text-tertiary)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search filenames or IDs…"
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-[var(--muxaro-border)] bg-[var(--muxaro-bg-surface)] text-xs text-[var(--muxaro-text-primary)] focus:border-[var(--muxaro-border-focus)] focus-visible:outline-none"
          />
        </div>
      </div>

      {/* Downloads List */}
      {filteredItems.length === 0 ? (
        <div className="muxaro-card p-12 text-center rounded-2xl border border-[var(--muxaro-border)] bg-[var(--muxaro-bg-surface)] space-y-4">
          <Clock className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
          <div className="space-y-1">
            <h3 className="text-[1rem] leading-6 font-bold text-[var(--muxaro-text-primary)]">
              No recent downloads found
            </h3>
            <p className="text-xs text-[var(--muxaro-text-secondary)]">
              Files you convert or extract will appear here with live 60-minute expiration timers.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--muxaro-indigo)] text-white text-xs font-semibold hover:opacity-95"
          >
            Start a Conversion
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-[var(--muxaro-border-subtle)] border border-[var(--muxaro-border)] rounded-2xl overflow-hidden bg-[var(--muxaro-bg-surface)] shadow-[var(--muxaro-shadow-card)]">
          {filteredItems.map((item) => (
            <DownloadItemRow
              key={item.id}
              item={item}
              isCopied={copiedId === item.id}
              onCopyLink={handleCopyLink}
              onDownloadClick={() => {}}
              onReanalyze={handleReanalyze}
              onDeleteNow={handleDeleteNow}
            />
          ))}
        </div>
      )}
    </div>
  );
}
