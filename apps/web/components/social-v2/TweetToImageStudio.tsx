'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Copy,
  Download,
  ImagePlus,
  Layers,
  Link2,
  Loader2,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import {
  createDefaultPostData,
  DEFAULT_STYLE_CONFIG,
  SOCIAL_ASPECT_PRESETS,
  SOCIAL_BACKDROP_PRESETS,
  type SocialAspectPresetId,
  type SocialCardStyleConfig,
  type SocialCardTheme,
  type SocialPostData,
  type SocialPostPlatform,
  type SocialVerifiedKind,
} from '@/lib/social/post-types';
import { exportSocialPostBlob, renderSocialPostCardToCanvas } from '@/lib/social/tweet-card-renderer';

type EditorTab = 'content' | 'design' | 'layout';
type ExportFormat = 'png' | 'jpg' | 'webp';

function triggerDownloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

const SAMPLE_POSTS: Record<'x' | 'threads' | 'substack', Partial<SocialPostData>> = {
  x: {
    platform: 'x',
    authorName: 'MUXARO Studio',
    authorHandle: '@muxaro',
    verified: 'blue',
    subtitle: '',
    body: 'Stop screenshotting browser tabs and fighting watermarks.\n\nPaste any X, Threads, Substack, or Bluesky link (or batch up to 6 posts), edit copy live, add 3D perspective + custom backgrounds, and export crisp Retina PNG, JPG, or WebP in one click.',
    timestamp: '10:42 PM · Dec 7, 2026',
    metrics: { replies: 42, reposts: 318, likes: 2840, bookmarks: 694, views: 148200 },
    fetchSource: 'manual',
    fetchWarning: undefined,
  },
  threads: {
    platform: 'threads',
    authorName: 'Design Systems Daily',
    authorHandle: '@designcraft',
    verified: 'blue',
    subtitle: '',
    body: 'Great developer tools respect your attention:\n\n1. Zero mandatory sign-ups\n2. Keyboard-first editing\n3. Honest client-side processing with instant PNG/WebP export #UXCraft',
    timestamp: '9:15 AM · Dec 7, 2026',
    metrics: { replies: 19, reposts: 84, likes: 912, bookmarks: 215, views: 0 },
    fetchSource: 'manual',
    fetchWarning: undefined,
  },
  substack: {
    platform: 'substack',
    authorName: 'Elena Vance',
    authorHandle: 'engineeringnotes.substack.com',
    verified: 'gold',
    subtitle: 'Why Local-First Software Beats Cloud Subscriptions',
    body: 'When media processing runs directly inside your browser via WebGPU and Canvas, latency drops to zero and user privacy stops being a marketing promise—it becomes architecture.',
    timestamp: 'Dec 7, 2026',
    metrics: { replies: 27, reposts: 63, likes: 540, bookmarks: 190, views: 0 },
    fetchSource: 'manual',
    fetchWarning: undefined,
  },
};

export function TweetToImageStudio() {
  const [posts, setPosts] = useState<SocialPostData[]>([createDefaultPostData(SAMPLE_POSTS.x)]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [styleConfig, setStyleConfig] = useState<SocialCardStyleConfig>(DEFAULT_STYLE_CONFIG);

  const [importMode, setImportMode] = useState<'single' | 'batch'>('single');
  const [singleUrlInput, setSingleUrlInput] = useState('');
  const [batchUrlsInput, setBatchUrlsInput] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<EditorTab>('content');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');
  const [jpgQuality, setJpgQuality] = useState(0.94);
  const [exporting, setExporting] = useState(false);
  const [copiedImg, setCopiedImg] = useState(false);
  const [renderingPreview, setRenderingPreview] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastFetchedUrlRef = useRef<string>('');

  const activePost = posts[activeIndex] || posts[0];

  const updateActivePost = (patch: Partial<SocialPostData>) => {
    setPosts((prev) =>
      prev.map((item, idx) => (idx === activeIndex ? { ...item, ...patch } : item))
    );
  };

  const updateActiveMetrics = (key: keyof SocialPostData['metrics'], value: number) => {
    setPosts((prev) =>
      prev.map((item, idx) =>
        idx === activeIndex
          ? { ...item, metrics: { ...item.metrics, [key]: Math.max(0, Number.isFinite(value) ? value : 0) } }
          : item
      )
    );
  };

  const updateStyle = (patch: Partial<SocialCardStyleConfig>) => {
    setStyleConfig((prev) => ({ ...prev, ...patch }));
  };

  const fetchSingleUrl = async (rawUrl: string) => {
    const cleaned = rawUrl.trim();
    if (!/^https?:\/\/\S+/i.test(cleaned)) {
      setImportError('Paste a public X, Threads, Substack, or Bluesky post URL first.');
      return;
    }
    lastFetchedUrlRef.current = cleaned;
    setImporting(true);
    setImportError(null);
    try {
      const res = await fetch('/api/v1/social/post-fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cleaned }),
      });
      const data = await res.json().catch(() => null);
      const first = data?.results?.[0];
      if (!res.ok || !first?.ok || !first?.post) {
        throw new Error(first?.error || data?.error || 'Could not import this post URL.');
      }
      updateActivePost({
        ...first.post,
        id: activePost.id,
      });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to fetch social post.');
    } finally {
      setImporting(false);
    }
  };

  // Load ?url=... automatically on mount & allow Ctrl+V anywhere on the studio to import & render
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialUrl = params.get('url')?.trim();
    if (initialUrl && /^https?:\/\//i.test(initialUrl) && lastFetchedUrlRef.current !== initialUrl) {
      setSingleUrlInput(initialUrl);
      void fetchSingleUrl(initialUrl);
    }

    const onWindowPaste = (ev: ClipboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      const clip = ev.clipboardData?.getData('text')?.trim() || '';
      if (!clip) return;
      const lines = clip.split(/\r?\n/).map((s) => s.trim()).filter((s) => /^https?:\/\//i.test(s));
      if (lines.length === 1) {
        ev.preventDefault();
        setImportMode('single');
        setSingleUrlInput(lines[0]);
        void fetchSingleUrl(lines[0]);
      } else if (lines.length > 1) {
        ev.preventDefault();
        setImportMode('batch');
        setBatchUrlsInput(lines.slice(0, 6).join('\n'));
        void fetchBatchUrls(lines.slice(0, 6));
      }
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live debounced canvas render
  useEffect(() => {
    if (!activePost || !previewCanvasRef.current) return;
    let cancelled = false;
    setRenderingPreview(true);
    const timer = setTimeout(async () => {
      try {
        if (cancelled || !previewCanvasRef.current) return;
        await renderSocialPostCardToCanvas(activePost, styleConfig, {
          targetCanvas: previewCanvasRef.current,
          formatForOpaque: exportFormat === 'jpg',
        });
      } catch {
        /* ignore cancelled mid-render */
      } finally {
        if (!cancelled) setRenderingPreview(false);
      }
    }, 35);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activePost, styleConfig, exportFormat]);

  const handleImportSingle = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await fetchSingleUrl(singleUrlInput);
  };

  const fetchBatchUrls = async (explicitUrls?: string[]) => {
    const urls = (
      explicitUrls ||
      batchUrlsInput
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
    ).slice(0, 6);
    if (urls.length === 0) {
      setImportError('Paste 1 to 6 social post URLs (one per line).');
      return;
    }
    setImporting(true);
    setImportError(null);
    try {
      const res = await fetch('/api/v1/social/post-fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data?.results)) {
        throw new Error(data?.error || 'Batch import failed.');
      }
      const imported: SocialPostData[] = [];
      const errors: string[] = [];
      for (const r of data.results) {
        if (r.ok && r.post) {
          imported.push(r.post);
        } else if (r.error) {
          errors.push(`${r.url}: ${r.error}`);
        }
      }
      if (imported.length > 0) {
        setPosts(imported);
        setActiveIndex(0);
      }
      if (errors.length > 0) {
        setImportError(errors.join(' · '));
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to batch import URLs.');
    } finally {
      setImporting(false);
    }
  };

  const handleImportBatch = async () => {
    await fetchBatchUrls();
  };

  const handleAddBlankCard = () => {
    if (posts.length >= 6) return;
    const next = createDefaultPostData({
      platform: activePost.platform,
      authorName: activePost.authorName,
      authorHandle: activePost.authorHandle,
      body: 'Write the next post in your batch here…',
    });
    setPosts((prev) => [...prev, next]);
    setActiveIndex(posts.length);
  };

  const handleRemoveCard = (idx: number) => {
    if (posts.length <= 1) return;
    setPosts((prev) => prev.filter((_, i) => i !== idx));
    setActiveIndex((prevIdx) => Math.max(0, Math.min(prevIdx, posts.length - 2)));
  };

  const handleExportSingle = async () => {
    if (!activePost) return;
    setExporting(true);
    try {
      const blob = await exportSocialPostBlob(activePost, styleConfig, exportFormat, jpgQuality);
      const slugHandle = (activePost.authorHandle || 'post').replace(/[^a-zA-Z0-9_-]+/g, '').slice(0, 24) || 'post';
      triggerDownloadBlob(blob, `${slugHandle}-${activePost.platform}.${exportFormat}`);
    } finally {
      setExporting(false);
    }
  };

  const handleExportBatchZip = async () => {
    if (posts.length === 0) return;
    setExporting(true);
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      for (let i = 0; i < posts.length; i++) {
        const item = posts[i];
        const blob = await exportSocialPostBlob(item, styleConfig, exportFormat, jpgQuality);
        const safeHandle = (item.authorHandle || 'post').replace(/[^a-zA-Z0-9_-]+/g, '').slice(0, 20) || 'post';
        zip.file(`${String(i + 1).padStart(2, '0')}-${safeHandle}-${item.platform}.${exportFormat}`, blob);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerDownloadBlob(zipBlob, `muxaro-social-cards-${posts.length}.zip`);
    } finally {
      setExporting(false);
    }
  };

  const handleCopyPng = async () => {
    if (!activePost || typeof ClipboardItem === 'undefined') return;
    try {
      const blob = await exportSocialPostBlob(activePost, styleConfig, 'png');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedImg(true);
      setTimeout(() => setCopiedImg(false), 1800);
    } catch {
      setImportError('Clipboard image copy is blocked in this browser context. Use Download PNG instead.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Import & Multi-Post Batch Queue */}
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-line bg-base p-1 text-xs">
            <button
              type="button"
              onClick={() => setImportMode('single')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                importMode === 'single' ? 'bg-brand text-white' : 'text-content-secondary hover:text-content'
              }`}
            >
              Single Link
            </button>
            <button
              type="button"
              onClick={() => setImportMode('batch')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                importMode === 'batch' ? 'bg-brand text-white' : 'text-content-secondary hover:text-content'
              }`}
            >
              Batch up to 6 Links
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-content-tertiary mr-1">Samples:</span>
            {(['x', 'threads', 'substack'] as const).map((plat) => (
              <button
                key={plat}
                type="button"
                onClick={() => updateActivePost(SAMPLE_POSTS[plat])}
                className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated text-content-secondary hover:text-content capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {plat === 'x' ? 'X Post' : plat}
              </button>
            ))}
          </div>
        </div>

        {importMode === 'single' ? (
          <form onSubmit={handleImportSingle} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-content-tertiary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="url"
                value={singleUrlInput}
                onChange={(e) => setSingleUrlInput(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData?.getData('text')?.trim() || '';
                  if (/^https?:\/\/\S+/i.test(pasted)) {
                    e.preventDefault();
                    setSingleUrlInput(pasted);
                    void fetchSingleUrl(pasted);
                  }
                }}
                placeholder="Paste any X, Threads, Substack, or Bluesky URL — auto-imports instantly…"
                aria-label="Social post URL"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-line bg-base text-xs sm:text-sm text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              />
            </div>
            <button
              type="submit"
              disabled={importing}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white text-xs sm:text-sm font-semibold hover:opacity-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Import Post
            </button>
          </form>
        ) : (
          <div className="space-y-2">
            <textarea
              rows={4}
              value={batchUrlsInput}
              onChange={(e) => setBatchUrlsInput(e.target.value)}
              onPaste={(e) => {
                const pasted = e.clipboardData?.getData('text')?.trim() || '';
                const lines = pasted.split(/\r?\n/).map((s) => s.trim()).filter((s) => /^https?:\/\//i.test(s));
                if (lines.length >= 2) {
                  e.preventDefault();
                  const nextText = lines.slice(0, 6).join('\n');
                  setBatchUrlsInput(nextText);
                  void fetchBatchUrls(lines.slice(0, 6));
                }
              }}
              placeholder={'Paste up to 6 post URLs (one per line) — multi-link pastes auto-fetch:\nhttps://x.com/user/status/123456\nhttps://bsky.app/profile/handle/post/abc\nhttps://newsletter.substack.com/p/article'}
              className="w-full rounded-xl border border-line bg-base p-3 text-xs font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-content-tertiary">
                {batchUrlsInput.split(/\r?\n/).filter((s) => s.trim()).length} / 6 URLs queued
              </span>
              <button
                type="button"
                onClick={handleImportBatch}
                disabled={importing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white font-semibold disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
                Fetch Batch (Up to 6)
              </button>
            </div>
          </div>
        )}

        {/* Batch Card Switcher Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-line/60">
          {posts.map((p, idx) => (
            <div
              key={p.id}
              className={`inline-flex items-center rounded-lg border text-xs ${
                idx === activeIndex
                  ? 'border-brand bg-brand/10 text-content font-semibold'
                  : 'border-line bg-surface-elevated text-content-secondary'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveIndex(idx)}
                className="px-2.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-l-lg"
              >
                #{idx + 1} · {p.authorHandle || p.platform}
              </button>
              {posts.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveCard(idx)}
                  aria-label={`Remove card ${idx + 1}`}
                  className="pr-2 pl-1 py-1 text-content-tertiary hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-r-lg"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
          {posts.length < 6 && (
            <button
              type="button"
              onClick={handleAddBlankCard}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-line text-xs text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Card ({posts.length}/6)
            </button>
          )}
        </div>

        {(importError || activePost?.fetchWarning) && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            {importError || activePost?.fetchWarning}
          </p>
        )}
      </div>

      {/* Main Two-Column Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Live Pixel-Exact Canvas Preview + Multi-Format Export */}
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-2xl border border-line bg-surface p-4 flex flex-col items-center gap-3">
            <div className="w-full flex items-center justify-between text-xs text-content-secondary">
              <span className="font-mono">
                {SOCIAL_ASPECT_PRESETS.find((p) => p.id === styleConfig.aspect)?.label} · Zero Watermark · 2× Retina
              </span>
              {renderingPreview && <span className="text-brand">Updating…</span>}
            </div>

            <div className="w-full rounded-xl overflow-hidden border border-line/70 bg-base flex items-center justify-center p-2">
              <canvas
                ref={previewCanvasRef}
                aria-label="Rendered social post preview canvas"
                className="max-w-full max-h-[540px] w-auto h-auto rounded-lg"
              />
            </div>

            {/* Export Controls */}
            <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 text-xs">
                <div className="inline-flex rounded-lg border border-line bg-base p-0.5">
                  {(['png', 'jpg', 'webp'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setExportFormat(fmt)}
                      className={`px-2.5 py-1 rounded-md uppercase font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        exportFormat === fmt ? 'bg-brand text-white' : 'text-content-secondary hover:text-content'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>

                {exportFormat !== 'png' && (
                  <label className="flex items-center gap-1.5 text-content-secondary">
                    Q {Math.round(jpgQuality * 100)}%
                    <input
                      type="range"
                      min={0.6}
                      max={1}
                      step={0.02}
                      value={jpgQuality}
                      onChange={(e) => setJpgQuality(Number(e.target.value))}
                      className="w-16"
                    />
                  </label>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyPng}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-medium text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  {copiedImg ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedImg ? 'Copied' : 'Copy PNG'}
                </button>

                <button
                  type="button"
                  onClick={handleExportSingle}
                  disabled={exporting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export {exportFormat.toUpperCase()}
                </button>

                {posts.length > 1 && (
                  <button
                    type="button"
                    onClick={handleExportBatchZip}
                    disabled={exporting}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-brand/40 bg-brand/10 text-brand text-xs font-semibold hover:bg-brand/15 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    Export All ({posts.length}) ZIP
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Studio Controls */}
        <div className="lg:col-span-5 rounded-2xl border border-line bg-surface p-4 space-y-4">
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-base p-1 text-xs">
            {[
              { id: 'content', label: 'Edit Post', icon: Type },
              { id: 'design', label: 'Design & 3D', icon: Sparkles },
              { id: 'layout', label: 'Layout', icon: Sliders },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as EditorTab)}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    activeTab === tab.id ? 'bg-brand text-white' : 'text-content-secondary hover:text-content'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'content' && activePost && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-content-secondary">Platform Skin</span>
                  <select
                    value={activePost.platform}
                    onChange={(e) => updateActivePost({ platform: e.target.value as SocialPostPlatform })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <option value="x">X / Twitter</option>
                    <option value="threads">Threads</option>
                    <option value="substack">Substack</option>
                    <option value="bluesky">Bluesky</option>
                    <option value="mastodon">Mastodon</option>
                    <option value="web">Clean Card</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-content-secondary">Verified Badge</span>
                  <select
                    value={activePost.verified}
                    onChange={(e) => updateActivePost({ verified: e.target.value as SocialVerifiedKind })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <option value="blue">Blue Check</option>
                    <option value="gold">Gold Business</option>
                    <option value="gray">Gray Org</option>
                    <option value="none">None</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-content-secondary">Author Name</span>
                  <input
                    value={activePost.authorName}
                    onChange={(e) => updateActivePost({ authorName: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-content-secondary">Handle / Domain</span>
                  <input
                    value={activePost.authorHandle}
                    onChange={(e) => updateActivePost({ authorHandle: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-content-secondary">Replying To (Optional)</span>
                  <input
                    value={activePost.replyingTo || ''}
                    onChange={(e) => updateActivePost({ replyingTo: e.target.value })}
                    placeholder="@handle"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-content-secondary">Optional Headline (Substack)</span>
                  <input
                    value={activePost.subtitle || ''}
                    onChange={(e) => updateActivePost({ subtitle: e.target.value })}
                    placeholder="Bold article headline…"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-content-secondary">Post Text (@mentions and #tags auto-accent)</span>
                <textarea
                  rows={5}
                  value={activePost.body}
                  onChange={(e) => updateActivePost({ body: e.target.value })}
                  className="w-full rounded-xl border border-line bg-base p-2.5 text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-content-secondary">Timestamp</span>
                <input
                  value={activePost.timestamp}
                  onChange={(e) => updateActivePost({ timestamp: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                />
              </label>

              {activePost.quotedPost && (
                <div className="p-2.5 rounded-xl border border-line bg-base space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-content-secondary">Quoted Post</span>
                    <button
                      type="button"
                      onClick={() => updateActivePost({ quotedPost: undefined })}
                      className="text-[11px] text-rose-500 hover:underline"
                    >
                      Remove quote
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={activePost.quotedPost.authorName}
                      onChange={(e) =>
                        updateActivePost({
                          quotedPost: { ...activePost.quotedPost!, authorName: e.target.value },
                        })
                      }
                      placeholder="Quoted author"
                      className="px-2 py-1 rounded-md border border-line bg-surface text-content"
                    />
                    <input
                      value={activePost.quotedPost.authorHandle}
                      onChange={(e) =>
                        updateActivePost({
                          quotedPost: { ...activePost.quotedPost!, authorHandle: e.target.value },
                        })
                      }
                      placeholder="@quotedhandle"
                      className="px-2 py-1 rounded-md border border-line bg-surface text-content"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={activePost.quotedPost.body}
                    onChange={(e) =>
                      updateActivePost({
                        quotedPost: { ...activePost.quotedPost!, body: e.target.value },
                      })
                    }
                    className="w-full px-2 py-1 rounded-md border border-line bg-surface text-content"
                  />
                </div>
              )}

              {/* Avatar & Attached Photo Uploads */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="inline-flex w-full items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated cursor-pointer hover:border-line-hover">
                    <ImagePlus className="w-3.5 h-3.5" />
                    Avatar Image
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const dataUrl = await fileToDataUrl(f);
                        updateActivePost({ avatarUrl: dataUrl });
                      }}
                    />
                  </label>
                  {activePost.avatarUrl && (
                    <button
                      type="button"
                      onClick={() => updateActivePost({ avatarUrl: undefined })}
                      className="text-[11px] text-rose-500 hover:underline"
                    >
                      Use monogram initials
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="inline-flex w-full items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated cursor-pointer hover:border-line-hover">
                    <ImagePlus className="w-3.5 h-3.5" />
                    Attach Image
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const dataUrl = await fileToDataUrl(f);
                        updateActivePost({ mediaUrl: dataUrl });
                      }}
                    />
                  </label>
                  {activePost.mediaUrl && (
                    <button
                      type="button"
                      onClick={() => updateActivePost({ mediaUrl: undefined })}
                      className="text-[11px] text-rose-500 hover:underline"
                    >
                      Remove image
                    </button>
                  )}
                </div>
              </div>

              {/* Editable Engagement Metrics */}
              <div className="pt-2 border-t border-line/60 space-y-1.5">
                <span className="text-content-secondary font-medium">Engagement Metrics</span>
                <div className="grid grid-cols-5 gap-1.5">
                  {(['replies', 'reposts', 'likes', 'bookmarks', 'views'] as const).map((key) => (
                    <label key={key} className="space-y-0.5">
                      <span className="block text-[10px] capitalize text-content-tertiary">{key}</span>
                      <input
                        type="number"
                        min={0}
                        value={activePost.metrics[key]}
                        onChange={(e) => updateActiveMetrics(key, Number(e.target.value))}
                        className="w-full px-1.5 py-1 rounded-md border border-line bg-base font-mono text-[11px] text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'design' && (
            <div className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <span className="text-content-secondary font-medium">Card Theme</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['light', 'dim', 'dark', 'paper'] as SocialCardTheme[]).map((theme) => (
                    <button
                      key={theme}
                      type="button"
                      onClick={() => updateStyle({ theme })}
                      className={`py-1.5 rounded-lg border capitalize font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        styleConfig.theme === theme
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-line bg-base text-content-secondary'
                      }`}
                    >
                      {theme}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-content-secondary font-medium">Export Dimensions (Instagram / LinkedIn / X)</span>
                <select
                  value={styleConfig.aspect}
                  onChange={(e) => updateStyle({ aspect: e.target.value as SocialAspectPresetId })}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  {SOCIAL_ASPECT_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1.5">
                <span className="text-content-secondary font-medium">Studio Backdrop</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {SOCIAL_BACKDROP_PRESETS.map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => updateStyle({ backdropId: bg.id })}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        styleConfig.backdropId === bg.id
                          ? 'border-brand bg-brand/10 text-content font-semibold'
                          : 'border-line bg-base text-content-secondary'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-line shrink-0"
                        style={{
                          background:
                            bg.id === 'transparent'
                              ? 'repeating-conic-gradient(#cbd5e1 0% 25%, #fff 0% 50%) 50% / 8px 8px'
                              : `linear-gradient(135deg, ${bg.from}, ${bg.to})`,
                        }}
                      />
                      <span className="truncate">{bg.label}</span>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => updateStyle({ backdropId: 'custom' })}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                      styleConfig.backdropId === 'custom' ? 'border-brand text-brand' : 'border-line text-content-secondary'
                    }`}
                  >
                    Custom Gradient
                  </button>
                  <input
                    type="color"
                    aria-label="Custom gradient start color"
                    value={styleConfig.customFrom}
                    onChange={(e) => updateStyle({ backdropId: 'custom', customFrom: e.target.value })}
                  />
                  <input
                    type="color"
                    aria-label="Custom gradient end color"
                    value={styleConfig.customTo}
                    onChange={(e) => updateStyle({ backdropId: 'custom', customTo: e.target.value })}
                  />
                  <label className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line bg-surface-elevated cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    Photo Bg
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const dataUrl = await fileToDataUrl(f);
                        updateStyle({ backdropId: 'photo', photoUrl: dataUrl });
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* 3D Perspective Tilt */}
              <div className="pt-2 border-t border-line/60 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-content-secondary font-medium">3D Perspective Tilt (Baked in Export)</span>
                  <button
                    type="button"
                    onClick={() => updateStyle({ tiltXDeg: 0, tiltYDeg: 0 })}
                    className="inline-flex items-center gap-1 text-[11px] text-content-tertiary hover:text-content"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                </div>

                <label className="flex items-center justify-between gap-2">
                  <span className="text-content-secondary w-24">Horizontal ({styleConfig.tiltYDeg}°)</span>
                  <input
                    type="range"
                    min={-16}
                    max={16}
                    step={1}
                    value={styleConfig.tiltYDeg}
                    onChange={(e) => updateStyle({ tiltYDeg: Number(e.target.value) })}
                    className="flex-1"
                  />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="text-content-secondary w-24">Skew Tilt ({styleConfig.tiltXDeg}°)</span>
                  <input
                    type="range"
                    min={-16}
                    max={16}
                    step={1}
                    value={styleConfig.tiltXDeg}
                    onChange={(e) => updateStyle({ tiltXDeg: Number(e.target.value) })}
                    className="flex-1"
                  />
                </label>

                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {(['none', 'soft', 'floating'] as const).map((depth) => (
                    <button
                      key={depth}
                      type="button"
                      onClick={() => updateStyle({ shadowDepth: depth })}
                      className={`py-1 rounded-lg border capitalize ${
                        styleConfig.shadowDepth === depth
                          ? 'border-brand bg-brand/10 text-brand font-medium'
                          : 'border-line bg-base text-content-secondary'
                      }`}
                    >
                      {depth} Shadow
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'layout' && (
            <div className="space-y-3 text-xs">
              <label className="flex items-center justify-between gap-2">
                <span className="text-content-secondary w-32">Outer Padding ({styleConfig.paddingPx}px)</span>
                <input
                  type="range"
                  min={24}
                  max={140}
                  step={4}
                  value={styleConfig.paddingPx}
                  onChange={(e) => updateStyle({ paddingPx: Number(e.target.value) })}
                  className="flex-1"
                />
              </label>

              <label className="flex items-center justify-between gap-2">
                <span className="text-content-secondary w-32">Card Radius ({styleConfig.cardRadiusPx}px)</span>
                <input
                  type="range"
                  min={0}
                  max={36}
                  step={2}
                  value={styleConfig.cardRadiusPx}
                  onChange={(e) => updateStyle({ cardRadiusPx: Number(e.target.value) })}
                  className="flex-1"
                />
              </label>

              <label className="flex items-center justify-between gap-2">
                <span className="text-content-secondary w-32">Card Opacity ({Math.round(styleConfig.cardOpacity * 100)}%)</span>
                <input
                  type="range"
                  min={0.72}
                  max={1}
                  step={0.02}
                  value={styleConfig.cardOpacity}
                  onChange={(e) => updateStyle({ cardOpacity: Number(e.target.value) })}
                  className="flex-1"
                />
              </label>

              <label className="flex items-center justify-between gap-2">
                <span className="text-content-secondary w-32">Card Scale ({Math.round(styleConfig.cardScale * 100)}%)</span>
                <input
                  type="range"
                  min={0.72}
                  max={1}
                  step={0.02}
                  value={styleConfig.cardScale}
                  onChange={(e) => updateStyle({ cardScale: Number(e.target.value) })}
                  className="flex-1"
                />
              </label>

              <div className="pt-2 border-t border-line/60 grid grid-cols-2 gap-2">
                {[
                  { key: 'showPlatformIcon', label: 'Platform Logo' },
                  { key: 'showVerified', label: 'Verified Badge' },
                  { key: 'showTimestamp', label: 'Timestamp' },
                  { key: 'showMetrics', label: 'Engagement Stats' },
                  { key: 'showMedia', label: 'Attached Media' },
                ].map((toggle) => {
                  const k = toggle.key as keyof Pick<
                    SocialCardStyleConfig,
                    'showPlatformIcon' | 'showVerified' | 'showTimestamp' | 'showMetrics' | 'showMedia'
                  >;
                  return (
                    <label key={k} className="flex items-center gap-2 p-2 rounded-lg border border-line bg-base cursor-pointer">
                      <input
                        type="checkbox"
                        checked={styleConfig[k]}
                        onChange={(e) => updateStyle({ [k]: e.target.checked })}
                      />
                      <span>{toggle.label}</span>
                    </label>
                  );
                })}
              </div>

              <label className="block space-y-1 pt-1">
                <span className="text-content-secondary">Optional Own Signature (Blank = Zero Watermark)</span>
                <input
                  value={styleConfig.customFooter}
                  onChange={(e) => updateStyle({ customFooter: e.target.value })}
                  placeholder="Leave blank for zero watermark…"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                />
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
