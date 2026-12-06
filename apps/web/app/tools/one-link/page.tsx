'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Columns2,
  Contact,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  LayoutGrid,
  Link2,
  Mail,
  Music,
  Palette,
  Pencil,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Video,
} from 'lucide-react';
import {
  ONE_LINK_STORAGE_KEY,
  RESUME_DRAFT_STORAGE_KEY,
  SAMPLE_RESUME_SWE,
  normalizeResume,
  type MuxaroResume,
  type OneLinkBlock,
  type OneLinkBlockType,
  type OneLinkConfig,
  type OneLinkLayoutMode,
  type OneLinkSocialItem,
  type OneLinkThemeId,
} from '@/lib/resume/types';
import {
  ONE_LINK_THEME_PALETTES,
  appendUtmParams,
  buildOneLinkFromResume,
  buildVCardString,
  encodeOneLinkPayload,
  exportOneLinkHtml,
  extractSpotifyEmbedPath,
  extractYouTubeId,
  generateQrDataUrl,
  normalizeUrlHref,
  renderBusinessCardPngBlob,
  renderBusinessCardSvg,
} from '@/lib/resume/onelink';

type StudioTab = 'blocks' | 'design' | 'public' | 'card';
type PreviewMode = 'mobile' | 'bento' | 'card';

function downloadTextOrBlob(data: string | Blob, filename: string, mime: string) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function OneLinkPage() {
  const [resume, setResume] = useState<MuxaroResume>(SAMPLE_RESUME_SWE);
  const [cfg, setCfg] = useState<OneLinkConfig>(() => buildOneLinkFromResume(SAMPLE_RESUME_SWE));
  const [studioTab, setStudioTab] = useState<StudioTab>('blocks');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('bento');
  const [previewEdit, setPreviewEdit] = useState<boolean>(true);
  const [selectedBlockIds, setSelectedBlockIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [originBase, setOriginBase] = useState('https://muxaro.vercel.app');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [utmSource, setUtmSource] = useState('instagram');
  const [utmMedium, setUtmMedium] = useState('bio');
  const [utmCampaign, setUtmCampaign] = useState('2026-launch');
  const [hydrated, setHydrated] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    setOriginBase(window.location.origin);
    try {
      const draftRaw = window.localStorage.getItem(RESUME_DRAFT_STORAGE_KEY);
      const parsedResume = draftRaw ? normalizeResume(JSON.parse(draftRaw) as Partial<MuxaroResume>) : SAMPLE_RESUME_SWE;
      setResume(parsedResume);

      const savedOneLink = window.localStorage.getItem(ONE_LINK_STORAGE_KEY);
      if (savedOneLink) {
        const parsedCfg = JSON.parse(savedOneLink) as OneLinkConfig;
        setCfg({
          ...buildOneLinkFromResume(parsedResume),
          ...parsedCfg,
          blocks: parsedCfg.blocks?.length ? parsedCfg.blocks : buildOneLinkFromResume(parsedResume).blocks,
        });
      } else {
        setCfg(buildOneLinkFromResume(parsedResume));
      }
    } catch {
      setCfg(buildOneLinkFromResume(SAMPLE_RESUME_SWE));
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(ONE_LINK_STORAGE_KEY, JSON.stringify(cfg));
    } catch {}
  }, [cfg, hydrated]);

  // Real live public URL generated deterministically from encoded config
  const publicShareUrl = useMemo(() => {
    const encoded = encodeOneLinkPayload({
      ...cfg,
      email: cfg.email || resume.profile.email,
      phone: cfg.phone || resume.profile.phone,
      location: cfg.location || resume.profile.location,
      skillsList: resume.skills.flatMap((s) => s.items).slice(0, 12),
      highlightsList: resume.experience
        .filter((e) => !e.disabled)
        .flatMap((e) => e.bullets.slice(0, 2))
        .filter(Boolean)
        .slice(0, 4),
    });
    return `${originBase}/tools/one-link/view#p=${encoded}`;
  }, [cfg, resume, originBase]);

  const utmTaggedUrl = useMemo(
    () => appendUtmParams(cfg.publicSiteUrl || publicShareUrl, { source: utmSource, medium: utmMedium, campaign: utmCampaign }),
    [cfg.publicSiteUrl, publicShareUrl, utmSource, utmMedium, utmCampaign]
  );

  useEffect(() => {
    let active = true;
    const qrTarget = cfg.publicSiteUrl && cfg.publicSiteUrl !== 'https://muxaro.vercel.app/tools/one-link'
      ? cfg.publicSiteUrl
      : publicShareUrl;
    void generateQrDataUrl(qrTarget)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [cfg.publicSiteUrl, publicShareUrl]);

  const handleSyncFromResume = () => {
    try {
      const draftRaw = window.localStorage.getItem(RESUME_DRAFT_STORAGE_KEY);
      const parsed = draftRaw ? normalizeResume(JSON.parse(draftRaw) as Partial<MuxaroResume>) : SAMPLE_RESUME_SWE;
      setResume(parsed);
      setCfg((prev) => ({
        ...buildOneLinkFromResume(parsed),
        theme: prev.theme,
        layoutMode: prev.layoutMode,
        accentColor: parsed.settings.accentColor || prev.accentColor,
      }));
      setStatusMsg('Synced profile, links, skills & verified metrics from Resume Builder.');
    } catch {
      setStatusMsg('Could not load saved Resume Builder draft.');
    }
  };

  const blocks = cfg.blocks || [];

  const addBlock = (type: OneLinkBlockType) => {
    const templateMap: Record<OneLinkBlockType, Omit<OneLinkBlock, 'id'>> = {
      link: { type: 'link', title: 'Featured Link', subtitle: 'Tap to explore', url: 'https://', badge: 'New', span: 'half' },
      header: { type: 'header', title: 'Featured Section', span: 'full' },
      product: {
        type: 'product',
        title: '1:1 Portfolio Review / Digital Kit',
        subtitle: 'Instant booking & checklist download',
        price: '$29',
        ctaLabel: 'Get Access ->',
        url: 'https://',
        span: 'half',
      },
      metric: { type: 'metric', title: 'Monthly Reach', metricValue: '125K+', subtitle: 'Verified across platforms', span: 'half' },
      youtube: { type: 'youtube', title: 'Featured Video', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', span: 'full' },
      spotify: { type: 'spotify', title: 'Podcast / Track', url: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT', span: 'full' },
      'lead-form': {
        type: 'lead-form',
        title: 'Join My Dispatch / Collaboration List',
        subtitle: 'Weekly templates & project updates (0 spam).',
        ctaLabel: 'Subscribe',
        url: '',
        span: 'full',
      },
      note: { type: 'note', title: 'Quick Bio Note', subtitle: 'Available for Q2 advisory, speaking & full-stack sprints.', span: 'full' },
    };
    const next: OneLinkBlock = { id: `blk-${Date.now()}`, ...templateMap[type] };
    setCfg((p) => ({ ...p, blocks: [...(p.blocks || []), next] }));
    setStatusMsg(`Added "${type}" block.`);
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    const next = idx + dir;
    if (next < 0 || next >= blocks.length) return;
    setCfg((p) => {
      const arr = [...(p.blocks || [])];
      const tmp = arr[idx];
      arr[idx] = arr[next];
      arr[next] = tmp;
      return { ...p, blocks: arr };
    });
  };

  const deleteSelectedBlocks = () => {
    if (!selectedBlockIds.length) return;
    const set = new Set(selectedBlockIds);
    setCfg((p) => ({ ...p, blocks: (p.blocks || []).filter((b) => !set.has(b.id)) }));
    setStatusMsg(`Deleted ${selectedBlockIds.length} block(s) from preview.`);
    setSelectedBlockIds([]);
  };

  const toggleBlockSelect = (id: string) => {
    setSelectedBlockIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const stem = (cfg.displayName || 'profile')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const pal = ONE_LINK_THEME_PALETTES[cfg.theme] || ONE_LINK_THEME_PALETTES.obsidian;
  const accent = /^#[0-9a-fA-F]{6}$/.test(cfg.accentColor) ? cfg.accentColor : '#1E4ED8';
  const topSkills = resume.skills.flatMap((s) => s.items).slice(0, 10);
  const activeHighlights = resume.experience
    .filter((e) => !e.disabled)
    .flatMap((e) => e.bullets.slice(0, 2))
    .filter(Boolean)
    .slice(0, 3);

  const initials = (cfg.displayName || 'M')
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const isBentoLayout = (cfg.layoutMode || 'bento') === 'bento';
  const radiusClass =
    cfg.buttonShape === 'pill' ? 'rounded-full' : cfg.buttonShape === 'sharp' ? 'rounded-md' : 'rounded-2xl';
  const fontClass =
    cfg.fontStyle === 'serif' ? 'font-serif' : cfg.fontStyle === 'mono' ? 'font-mono' : 'font-sans';

  const cardSvg = useMemo(
    () =>
      renderBusinessCardSvg(cfg, qrDataUrl, {
        email: cfg.email || resume.profile.email,
        phone: cfg.phone || resume.profile.phone,
        location: cfg.location || resume.profile.location,
      }),
    [cfg, qrDataUrl, resume.profile.email, resume.profile.phone, resume.profile.location]
  );

  const visiblePreviewBlocks = searchQuery.trim()
    ? blocks.filter(
        (b) =>
          b.type === 'header' ||
          `${b.title} ${b.subtitle || ''} ${b.badge || ''}`.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : blocks;

  return (
    <div className="min-h-screen bg-base py-6 sm:py-8">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 space-y-5">
        {/* Top Bar */}
        <header className="ios-glass-card rounded-[22px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/tools/resume-builder"
              className="ios-glass-pill w-9 h-9 rounded-full inline-flex items-center justify-center text-content-secondary hover:text-content shrink-0"
              aria-label="Back to Resume Builder"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-display font-bold text-content tracking-[-0.02em]">
                  Muxaro One-Link &amp; Creator Bio Studio
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">
                  <ShieldCheck className="w-3 h-3" />
                  <span>0% Storefront Fee · Live Public Link · Bento + Card</span>
                </span>
              </div>
              <p className="text-xs text-content-secondary">
                Beacons storefront, Bento grid widgets, Media Kit metrics, Live Public URL, Visiting Card PNG &amp; Zero-Tracker HTML
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSyncFromResume}
              className="ios-glass-pill h-9 px-3.5 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-brand" />
              <span>Sync Resume</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(publicShareUrl);
                setStatusMsg('Copied live shareable public URL to clipboard!');
              }}
              className="ios-glass-pill h-9 px-3.5 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5 text-brand" />
              <span>Copy Public URL</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const blob = await renderBusinessCardPngBlob(cfg, qrDataUrl, {
                  email: cfg.email || resume.profile.email,
                  phone: cfg.phone || resume.profile.phone,
                  location: cfg.location || resume.profile.location,
                });
                downloadTextOrBlob(blob, `${stem}-visiting-card.png`, 'image/png');
                setStatusMsg('Downloaded 2100x1200 Digital Visiting Card PNG.');
              }}
              className="ios-glass-pill h-9 px-3.5 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5"
            >
              <CreditCard className="w-3.5 h-3.5 text-brand" />
              <span>Card PNG</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const html = exportOneLinkHtml(resume, cfg, qrDataUrl);
                downloadTextOrBlob(html, `${stem}-index.html`, 'text/html');
                setStatusMsg('Exported LittleLink/Beacons single-file HTML (host free anywhere!).');
              }}
              className="h-9 px-4 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export HTML Site</span>
            </button>
          </div>
        </header>

        {statusMsg && (
          <div className="text-xs text-emerald-700 dark:text-emerald-300 font-medium inline-flex items-center gap-1.5 px-2">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{statusMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: 4-Tab Studio Editor */}
          <section className="lg:col-span-6 ios-glass-card rounded-[24px] p-5 space-y-5 text-xs">
            <div className="flex flex-wrap gap-1.5 border-b border-line pb-3">
              {(
                [
                  { id: 'blocks', label: `Blocks & Store (${blocks.length})`, icon: LayoutGrid },
                  { id: 'design', label: 'Design & Bento', icon: Palette },
                  { id: 'public', label: 'Public Link & UTM', icon: Link2 },
                  { id: 'card', label: 'Visiting Card', icon: CreditCard },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setStudioTab(t.id);
                      if (t.id === 'card') setPreviewMode('card');
                    }}
                    className={`px-3 py-1.5 rounded-full font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      studioTab === t.id
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-sm'
                        : 'ios-glass-pill text-content-secondary hover:text-content'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: MODULAR BLOCKS, BEACONS STORE & SOCIALS */}
            {studioTab === 'blocks' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Display Name</span>
                    <input
                      type="text"
                      value={cfg.displayName}
                      onChange={(e) => setCfg((p) => ({ ...p, displayName: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Handle (@slug)</span>
                    <input
                      type="text"
                      value={cfg.handle}
                      onChange={(e) => setCfg((p) => ({ ...p, handle: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content font-mono"
                    />
                  </label>
                  <label className="sm:col-span-2 space-y-1 block">
                    <span className="font-semibold text-content-secondary">Creator / Role Bio</span>
                    <textarea
                      rows={2}
                      value={cfg.bio}
                      onChange={(e) => setCfg((p) => ({ ...p, bio: e.target.value }))}
                      className="w-full p-2.5 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                    />
                  </label>
                </div>

                {/* Add Block Palette */}
                <div className="rounded-2xl border border-line bg-white/50 dark:bg-white/[0.02] p-3 space-y-2">
                  <span className="font-bold text-content block">Add Bento / Beacons Block</span>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { type: 'link', label: '+ Link', icon: Link2 },
                        { type: 'product', label: '+ Product / Service ($)', icon: ShoppingBag },
                        { type: 'metric', label: '+ Media Kit Stat', icon: BarChart3 },
                        { type: 'youtube', label: '+ YouTube Embed', icon: Video },
                        { type: 'spotify', label: '+ Spotify', icon: Music },
                        { type: 'lead-form', label: '+ Email Form', icon: Mail },
                        { type: 'header', label: '+ Divider', icon: Columns2 },
                        { type: 'note', label: '+ Bio Note', icon: Plus },
                      ] as const
                    ).map((btn) => {
                      const Ico = btn.icon;
                      return (
                        <button
                          key={btn.type}
                          type="button"
                          onClick={() => addBlock(btn.type)}
                          className="ios-glass-pill px-2.5 py-1 rounded-full font-semibold text-content hover:text-brand inline-flex items-center gap-1"
                        >
                          <Ico className="w-3 h-3 text-brand" />
                          <span>{btn.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Block Cards List */}
                <div className="space-y-2.5">
                  {blocks.map((blk, idx) => (
                    <div key={blk.id} className="rounded-xl border border-line bg-white/65 dark:bg-white/[0.03] p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-full bg-brand/10 text-brand font-mono text-[10px] font-bold uppercase">
                          {blk.type}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {blk.type !== 'header' && blk.type !== 'youtube' && blk.type !== 'spotify' && blk.type !== 'lead-form' && (
                            <button
                              type="button"
                              onClick={() =>
                                setCfg((p) => ({
                                  ...p,
                                  blocks: (p.blocks || []).map((x) =>
                                    x.id === blk.id ? { ...x, span: x.span === 'half' ? 'full' : 'half' } : x
                                  ),
                                }))
                              }
                              className="px-2 py-0.5 rounded-full border border-line text-[10px] font-mono text-content-secondary"
                              title="Toggle Bento Grid width (1x1 Half vs 2x1 Full)"
                            >
                              {blk.span === 'half' ? '1x1 Half' : '2x1 Full'}
                            </button>
                          )}
                          {blk.type === 'link' && (
                            <button
                              type="button"
                              onClick={() =>
                                setCfg((p) => ({
                                  ...p,
                                  blocks: (p.blocks || []).map((x) =>
                                    x.id === blk.id ? { ...x, highlighted: !x.highlighted } : x
                                  ),
                                }))
                              }
                              className={`p-1 ${blk.highlighted ? 'text-amber-500' : 'text-content-tertiary'}`}
                              title="Highlight CTA button"
                            >
                              <Star className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveBlock(idx, -1)}
                            className="p-1 text-content-secondary disabled:opacity-30"
                            aria-label="Move block up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === blocks.length - 1}
                            onClick={() => moveBlock(idx, 1)}
                            className="p-1 text-content-secondary disabled:opacity-30"
                            aria-label="Move block down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setCfg((p) => ({ ...p, blocks: (p.blocks || []).filter((x) => x.id !== blk.id) }))
                            }
                            className="p-1 text-rose-500"
                            aria-label="Delete block"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Title"
                          value={blk.title}
                          onChange={(e) =>
                            setCfg((p) => ({
                              ...p,
                              blocks: (p.blocks || []).map((x) => (x.id === blk.id ? { ...x, title: e.target.value } : x)),
                            }))
                          }
                          className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content font-semibold"
                        />
                        {blk.type === 'metric' ? (
                          <input
                            type="text"
                            placeholder="Metric value (e.g., 125K+)"
                            value={blk.metricValue || ''}
                            onChange={(e) =>
                              setCfg((p) => ({
                                ...p,
                                blocks: (p.blocks || []).map((x) =>
                                  x.id === blk.id ? { ...x, metricValue: e.target.value } : x
                                ),
                              }))
                            }
                            className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content font-mono font-bold"
                          />
                        ) : blk.type !== 'header' && blk.type !== 'note' ? (
                          <input
                            type="text"
                            placeholder={blk.type === 'lead-form' ? 'Formspree / mailto URL (optional)' : 'https://...'}
                            value={blk.url || ''}
                            onChange={(e) =>
                              setCfg((p) => ({
                                ...p,
                                blocks: (p.blocks || []).map((x) => (x.id === blk.id ? { ...x, url: e.target.value } : x)),
                              }))
                            }
                            className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content font-mono text-[11px]"
                          />
                        ) : null}

                        {blk.type !== 'header' && (
                          <input
                            type="text"
                            placeholder="Subtitle / Caption"
                            value={blk.subtitle || ''}
                            onChange={(e) =>
                              setCfg((p) => ({
                                ...p,
                                blocks: (p.blocks || []).map((x) =>
                                  x.id === blk.id ? { ...x, subtitle: e.target.value } : x
                                ),
                              }))
                            }
                            className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                          />
                        )}
                        {blk.type === 'product' && (
                          <input
                            type="text"
                            placeholder="Price ($29 / ₹999 / Free)"
                            value={blk.price || ''}
                            onChange={(e) =>
                              setCfg((p) => ({
                                ...p,
                                blocks: (p.blocks || []).map((x) => (x.id === blk.id ? { ...x, price: e.target.value } : x)),
                              }))
                            }
                            className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content font-mono font-bold"
                          />
                        )}
                        {blk.type === 'link' && (
                          <input
                            type="text"
                            placeholder="Badge pill (optional)"
                            value={blk.badge || ''}
                            onChange={(e) =>
                              setCfg((p) => ({
                                ...p,
                                blocks: (p.blocks || []).map((x) => (x.id === blk.id ? { ...x, badge: e.target.value } : x)),
                              }))
                            }
                            className="h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Social Bar Strip */}
                <div className="pt-3 border-t border-line space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-content">Social Icon Row</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCfg((p) => ({
                          ...p,
                          socials: [
                            ...(p.socials || []),
                            { id: `soc-${Date.now()}`, network: 'x', url: 'https://x.com/' },
                          ],
                        }))
                      }
                      className="text-brand font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Social</span>
                    </button>
                  </div>
                  {(cfg.socials || []).map((soc) => (
                    <div key={soc.id} className="grid grid-cols-12 gap-2 items-center">
                      <select
                        value={soc.network}
                        onChange={(e) =>
                          setCfg((p) => ({
                            ...p,
                            socials: (p.socials || []).map((x) =>
                              x.id === soc.id
                                ? { ...x, network: e.target.value as OneLinkSocialItem['network'] }
                                : x
                            ),
                          }))
                        }
                        className="col-span-4 h-8 px-2 rounded-lg border border-line bg-white/80 dark:bg-zinc-900 text-content"
                      >
                        {(['linkedin', 'github', 'x', 'youtube', 'instagram', 'website', 'email'] as const).map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={soc.url}
                        onChange={(e) =>
                          setCfg((p) => ({
                            ...p,
                            socials: (p.socials || []).map((x) => (x.id === soc.id ? { ...x, url: e.target.value } : x)),
                          }))
                        }
                        className="col-span-7 h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setCfg((p) => ({ ...p, socials: (p.socials || []).filter((x) => x.id !== soc.id) }))
                        }
                        className="col-span-1 text-rose-500 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 2: DESIGN, LAYOUT MODE & CARRD CONTROLS */}
            {studioTab === 'design' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <span className="font-bold text-content block">Page Architecture</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'bento', name: 'Bento Grid', desc: '2-col widget cards (Bento.me)' },
                        { id: 'stack', name: 'Classic Stack', desc: 'Centered buttons (Beacons/Linktree)' },
                        { id: 'editorial', name: 'Carrd Page', desc: 'Wide personal landing layout' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setCfg((p) => ({ ...p, layoutMode: m.id as OneLinkLayoutMode }));
                          setPreviewMode(m.id === 'stack' ? 'mobile' : 'bento');
                        }}
                        className={`p-3 rounded-xl border text-left ${
                          (cfg.layoutMode || 'bento') === m.id
                            ? 'border-brand bg-brand/10 ring-1 ring-brand/40'
                            : 'border-line bg-white/70 dark:bg-white/[0.04]'
                        }`}
                      >
                        <div className="font-bold text-content">{m.name}</div>
                        <div className="text-[11px] text-content-secondary mt-0.5">{m.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-content">Theme &amp; Custom Accent</span>
                    <label className="inline-flex items-center gap-2 font-mono text-content-secondary">
                      <input
                        type="color"
                        value={cfg.accentColor}
                        onChange={(e) => setCfg((p) => ({ ...p, accentColor: e.target.value }))}
                        className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                      />
                      <span>{cfg.accentColor}</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(Object.entries(ONE_LINK_THEME_PALETTES) as Array<[OneLinkThemeId, typeof ONE_LINK_THEME_PALETTES['obsidian']]>).map(([id, t]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setCfg((p) => ({ ...p, theme: id }))}
                        className={`p-2.5 rounded-xl border text-left ${
                          cfg.theme === id ? 'ring-2 ring-brand border-brand' : 'border-line'
                        }`}
                        style={{ backgroundColor: t.bg, color: t.text }}
                      >
                        <div className="font-bold text-[11px]">{t.name}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Font</span>
                    <select
                      value={cfg.fontStyle || 'sans'}
                      onChange={(e) => setCfg((p) => ({ ...p, fontStyle: e.target.value as 'sans' | 'serif' | 'mono' }))}
                      className="w-full h-8 px-2 rounded-lg border border-line bg-white/80 dark:bg-zinc-900 text-content"
                    >
                      <option value="sans">Inter Sans</option>
                      <option value="serif">Editorial Serif</option>
                      <option value="mono">Dev Mono</option>
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Card Corners</span>
                    <select
                      value={cfg.buttonShape || 'rounded'}
                      onChange={(e) => setCfg((p) => ({ ...p, buttonShape: e.target.value as 'pill' | 'rounded' | 'sharp' }))}
                      className="w-full h-8 px-2 rounded-lg border border-line bg-white/80 dark:bg-zinc-900 text-content"
                    >
                      <option value="rounded">Rounded Bento</option>
                      <option value="pill">Pill Full</option>
                      <option value="sharp">Swiss Sharp</option>
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Surface Fill</span>
                    <select
                      value={cfg.buttonFill || 'glass'}
                      onChange={(e) => setCfg((p) => ({ ...p, buttonFill: e.target.value as 'glass' | 'solid' | 'outline' | 'brutal' }))}
                      className="w-full h-8 px-2 rounded-lg border border-line bg-white/80 dark:bg-zinc-900 text-content"
                    >
                      <option value="glass">Card Fill</option>
                      <option value="outline">Outline Minimal</option>
                      <option value="brutal">Neo-Brutal Shadow</option>
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">BG Texture</span>
                    <select
                      value={cfg.bgPattern || 'dots'}
                      onChange={(e) => setCfg((p) => ({ ...p, bgPattern: e.target.value as 'clean' | 'dots' | 'grid' }))}
                      className="w-full h-8 px-2 rounded-lg border border-line bg-white/80 dark:bg-zinc-900 text-content"
                    >
                      <option value="dots">Subtle Dots</option>
                      <option value="grid">Blueprint Grid</option>
                      <option value="clean">Solid Clean</option>
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap gap-3 pt-2 border-t border-line">
                  {[
                    { key: 'enableSearchBar', label: 'Hopp Search Bar' },
                    { key: 'showAvailabilityBadge', label: 'Status Badge' },
                    { key: 'showVcardButton', label: 'Save Contact (.vcf)' },
                    { key: 'showTopSkills', label: 'Core Skills' },
                    { key: 'showHighlights', label: 'Impact Highlights' },
                  ].map((opt) => (
                    <label key={opt.key} className="inline-flex items-center gap-1.5 cursor-pointer text-content">
                      <input
                        type="checkbox"
                        checked={Boolean(cfg[opt.key as keyof OneLinkConfig])}
                        onChange={(e) => setCfg((p) => ({ ...p, [opt.key]: e.target.checked }))}
                        className="rounded accent-brand"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: SERVERLESS PUBLIC LINK & DUB.CO STYLE UTM BUILDER */}
            {studioTab === 'public' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-brand/30 bg-brand/5 p-4 space-y-2.5">
                  <div className="font-bold text-content flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-brand" />
                    <span>Live Serverless Public Bio URL (Zero Signup · Never Expires)</span>
                  </div>
                  <p className="text-content-secondary">
                    Your entire customized Beacons/Bento page is encoded inside this shareable URL so anyone can open it live anywhere—no server database needed.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={publicShareUrl}
                      className="flex-1 h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-black/30 font-mono text-[11px] text-content"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(publicShareUrl);
                        setStatusMsg('Copied live shareable URL.');
                      }}
                      className="px-3.5 h-9 rounded-xl bg-brand text-white font-semibold inline-flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>
                    <a
                      href={publicShareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 h-9 rounded-xl ios-glass-pill font-semibold text-content inline-flex items-center gap-1"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                {/* Dub.co UTM Link Builder */}
                <div className="rounded-2xl border border-line bg-white/60 dark:bg-white/[0.03] p-4 space-y-3">
                  <span className="font-bold text-content block">Campaign UTM Tracking Generator (Dub.co workflow)</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <label className="space-y-1 block">
                      <span className="text-content-secondary font-semibold">utm_source</span>
                      <input
                        type="text"
                        value={utmSource}
                        onChange={(e) => setUtmSource(e.target.value)}
                        className="w-full h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content font-mono"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-content-secondary font-semibold">utm_medium</span>
                      <input
                        type="text"
                        value={utmMedium}
                        onChange={(e) => setUtmMedium(e.target.value)}
                        className="w-full h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content font-mono"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-content-secondary font-semibold">utm_campaign</span>
                      <input
                        type="text"
                        value={utmCampaign}
                        onChange={(e) => setUtmCampaign(e.target.value)}
                        className="w-full h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content font-mono"
                      />
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={utmTaggedUrl}
                      className="flex-1 h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-black/20 font-mono text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(utmTaggedUrl);
                        setStatusMsg('Copied UTM-tagged campaign link.');
                      }}
                      className="ios-glass-pill px-3 h-8 rounded-lg font-semibold text-content"
                    >
                      Copy UTM
                    </button>
                  </div>
                </div>

                <label className="space-y-1 block">
                  <span className="font-semibold text-content-secondary">Custom Public URL for QR Code (leave blank for serverless URL)</span>
                  <input
                    type="text"
                    value={cfg.publicSiteUrl}
                    onChange={(e) => setCfg((p) => ({ ...p, publicSiteUrl: e.target.value }))}
                    placeholder={publicShareUrl}
                    className="w-full h-9 px-3 rounded-xl border border-line bg-white/80 dark:bg-white/[0.05] font-mono text-[11px]"
                  />
                </label>
              </div>
            )}

            {/* TAB 4: DIGITAL VISITING / BUSINESS CARD GENERATOR */}
            {studioTab === 'card' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'dark-glass', name: 'Dark Glass' },
                      { id: 'swiss-light', name: 'Swiss White' },
                      { id: 'blueprint', name: 'Blueprint Navy' },
                      { id: 'emerald', name: 'Emerald Ink' },
                    ] as const
                  ).map((ct) => (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() => {
                        setCfg((p) => ({ ...p, cardTheme: ct.id }));
                        setPreviewMode('card');
                      }}
                      className={`p-2.5 rounded-xl border font-bold ${
                        (cfg.cardTheme || 'dark-glass') === ct.id
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-line text-content'
                      }`}
                    >
                      {ct.name}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Card Email</span>
                    <input
                      type="text"
                      value={cfg.email ?? resume.profile.email}
                      onChange={(e) => setCfg((p) => ({ ...p, email: e.target.value }))}
                      className="w-full h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">Card Phone</span>
                    <input
                      type="text"
                      value={cfg.phone ?? resume.profile.phone}
                      onChange={(e) => setCfg((p) => ({ ...p, phone: e.target.value }))}
                      className="w-full h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-semibold text-content-secondary">City / Location</span>
                    <input
                      type="text"
                      value={cfg.location ?? resume.profile.location}
                      onChange={(e) => setCfg((p) => ({ ...p, location: e.target.value }))}
                      className="w-full h-8 px-2.5 rounded-lg border border-line bg-white/80 dark:bg-white/[0.05] text-content"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const blob = await renderBusinessCardPngBlob(cfg, qrDataUrl, {
                        email: cfg.email || resume.profile.email,
                        phone: cfg.phone || resume.profile.phone,
                        location: cfg.location || resume.profile.location,
                      });
                      downloadTextOrBlob(blob, `${stem}-visiting-card.png`, 'image/png');
                      setStatusMsg('Downloaded crisp 2100x1200 Digital Visiting Card PNG.');
                    }}
                    className="h-9 px-4 rounded-full bg-brand text-white font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Card PNG (2100x1200)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadTextOrBlob(cardSvg, `${stem}-visiting-card.svg`, 'image/svg+xml');
                      setStatusMsg('Downloaded vector Business Card SVG.');
                    }}
                    className="h-9 px-4 rounded-full ios-glass-pill font-semibold text-content inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-brand" />
                    <span>Download Vector SVG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadTextOrBlob(buildVCardString(resume, cfg), `${stem}.vcf`, 'text/vcard');
                      setStatusMsg('Downloaded RFC 3.0 .vcf contact card.');
                    }}
                    className="h-9 px-4 rounded-full ios-glass-pill font-semibold text-content inline-flex items-center gap-1.5"
                  >
                    <Contact className="w-3.5 h-3.5 text-brand" />
                    <span>Download .VCF</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* RIGHT: Interactive Live Preview Switcher (Bento / Mobile / Visiting Card) */}
          <aside className="lg:col-span-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'bento', label: 'Bento Desktop', icon: LayoutGrid },
                    { id: 'mobile', label: 'Mobile Linktree', icon: Smartphone },
                    { id: 'card', label: 'Visiting Card', icon: CreditCard },
                  ] as const
                ).map((pm) => {
                  const Ico = pm.icon;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPreviewMode(pm.id)}
                      className={`px-3 py-1 rounded-full font-semibold inline-flex items-center gap-1.5 ${
                        previewMode === pm.id
                          ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                          : 'ios-glass-pill text-content-secondary'
                      }`}
                    >
                      <Ico className="w-3.5 h-3.5" />
                      <span>{pm.label}</span>
                    </button>
                  );
                })}
                {previewMode !== 'card' && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewEdit((v) => !v);
                      setSelectedBlockIds([]);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 border ${
                      previewEdit ? 'border-brand/40 bg-brand/10 text-brand' : 'border-line text-content-secondary'
                    }`}
                  >
                    <Pencil className="w-3 h-3" />
                    <span>{previewEdit ? 'Edit Preview: ON' : 'Live View'}</span>
                  </button>
                )}
              </div>
              {qrDataUrl && (
                <a
                  href={qrDataUrl}
                  download={`${stem}-qr.png`}
                  className="text-brand font-semibold inline-flex items-center gap-1 hover:underline"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Save QR</span>
                </a>
              )}
            </div>

            {previewEdit && previewMode !== 'card' && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-brand/25 bg-brand/5 text-[11px]">
                <span className="text-content-secondary">
                  Click text or cards below to edit inline, reorder, resize, select, or delete anything.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => addBlock('link')}
                    className="text-brand font-semibold hover:underline"
                  >
                    + Add Link
                  </button>
                  {selectedBlockIds.length > 0 && (
                    <button
                      type="button"
                      onClick={deleteSelectedBlocks}
                      className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete ({selectedBlockIds.length})</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {previewMode === 'card' ? (
              <div className="rounded-2xl border border-line bg-black/5 dark:bg-white/[0.02] p-4 flex flex-col items-center gap-3">
                <div
                  className="w-full max-w-[600px] shadow-2xl rounded-[20px] overflow-hidden"
                  dangerouslySetInnerHTML={{ __html: cardSvg }}
                />
                <span className="text-[11px] text-content-secondary">
                  Vector 1050x600 preview — exports cleanly as 2100x1200 Retina PNG or Vector SVG.
                </span>
              </div>
            ) : (
              <div
                className={`mx-auto rounded-[28px] border-2 border-zinc-800/70 shadow-2xl p-6 space-y-4 ${fontClass} ${
                  previewMode === 'mobile' ? 'max-w-[400px]' : 'w-full'
                }`}
                style={{
                  backgroundColor: pal.bg,
                  color: pal.text,
                  backgroundImage:
                    cfg.bgPattern === 'dots'
                      ? `radial-gradient(${pal.border} 1px, transparent 1px)`
                      : cfg.bgPattern === 'grid'
                        ? `linear-gradient(to right, ${pal.border}35 1px, transparent 1px), linear-gradient(to bottom, ${pal.border}35 1px, transparent 1px)`
                        : undefined,
                  backgroundSize: cfg.bgPattern === 'dots' ? '22px 22px' : cfg.bgPattern === 'grid' ? '34px 34px' : undefined,
                }}
              >
                <div className="text-center space-y-2">
                  <div
                    className="w-16 h-16 rounded-full mx-auto flex items-center justify-center text-white font-bold text-xl shadow-md"
                    style={{ backgroundColor: accent }}
                  >
                    {initials}
                  </div>
                  {previewEdit ? (
                    <div className="space-y-1">
                      <input
                        type="text"
                        value={cfg.displayName}
                        placeholder="Your Name"
                        onChange={(e) => setCfg((p) => ({ ...p, displayName: e.target.value }))}
                        className="w-full bg-transparent text-center text-xl font-extrabold tracking-tight focus:outline-none focus:bg-white/10 rounded px-2"
                      />
                      <input
                        type="text"
                        value={cfg.handle}
                        placeholder="@handle"
                        onChange={(e) => setCfg((p) => ({ ...p, handle: e.target.value }))}
                        className="w-full bg-transparent text-center text-[11px] font-mono opacity-75 focus:outline-none focus:bg-white/10 rounded px-2"
                      />
                      {cfg.showAvailabilityBadge && (
                        <input
                          type="text"
                          value={cfg.availabilityText}
                          placeholder="Status pill..."
                          onChange={(e) => setCfg((p) => ({ ...p, availabilityText: e.target.value }))}
                          className="inline-block text-center px-3 py-0.5 rounded-full text-[11px] font-semibold border focus:outline-none"
                          style={{ backgroundColor: pal.card, borderColor: pal.border }}
                        />
                      )}
                      <textarea
                        rows={2}
                        value={cfg.bio}
                        placeholder="Write bio directly here..."
                        onChange={(e) => setCfg((p) => ({ ...p, bio: e.target.value }))}
                        className="w-full bg-transparent text-center text-xs opacity-80 max-w-[46ch] mx-auto block focus:outline-none focus:bg-white/10 rounded p-1"
                      />
                    </div>
                  ) : (
                    <>
                      <h2 className="text-xl font-extrabold tracking-tight">{cfg.displayName || 'Your Name'}</h2>
                      <p className="text-[11px] font-mono opacity-70">
                        {cfg.handle}
                        {resume.profile.location ? ` · ${resume.profile.location}` : ''}
                      </p>
                      {cfg.showAvailabilityBadge && cfg.availabilityText && (
                        <span
                          className="inline-block px-3 py-0.5 rounded-full text-[11px] font-semibold border"
                          style={{ backgroundColor: pal.card, borderColor: pal.border }}
                        >
                          {cfg.availabilityText}
                        </span>
                      )}
                      {cfg.bio && <p className="text-xs opacity-80 max-w-[46ch] mx-auto">{cfg.bio}</p>}
                    </>
                  )}
                  {(cfg.socials || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 justify-center pt-1">
                      {(cfg.socials || [])
                        .filter((s) => s.url.trim())
                        .map((s) => (
                          <span
                            key={s.id}
                            className="px-2.5 py-0.5 rounded-full border text-[10px] uppercase font-bold"
                            style={{ backgroundColor: pal.card, borderColor: pal.border, color: pal.muted }}
                          >
                            {s.network}
                          </span>
                        ))}
                    </div>
                  )}
                </div>

                {cfg.enableSearchBar && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 opacity-60" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search links, products..."
                      className="w-full h-8 pl-8 pr-3 rounded-full border text-xs"
                      style={{ backgroundColor: pal.card, borderColor: pal.border, color: pal.text }}
                    />
                  </div>
                )}

                <div className={`grid gap-2.5 ${isBentoLayout && previewMode === 'bento' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {visiblePreviewBlocks.map((b, bIdx) => {
                    const spanCls = isBentoLayout && previewMode === 'bento' && b.span === 'half' ? 'col-span-1' : isBentoLayout && previewMode === 'bento' ? 'col-span-2' : 'col-span-1';
                    const isSel = selectedBlockIds.includes(b.id);
                    const boxStyle: React.CSSProperties = {
                      backgroundColor: b.highlighted && b.type === 'link' ? accent : cfg.buttonFill === 'outline' ? 'transparent' : pal.card,
                      borderColor: isSel ? '#F59E0B' : b.highlighted ? accent : pal.border,
                      color: b.highlighted && b.type === 'link' ? '#fff' : pal.text,
                      boxShadow: cfg.buttonFill === 'brutal' ? `3px 3px 0 ${accent}` : undefined,
                    };

                    const renderBlockControls = () =>
                      previewEdit ? (
                        <div className="flex items-center justify-between gap-1 mb-1.5 text-[10px] opacity-75">
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isSel}
                              onChange={() => toggleBlockSelect(b.id)}
                              className="rounded accent-amber-500"
                            />
                            <span className="font-mono uppercase">{b.type}</span>
                          </label>
                          <div className="flex items-center gap-1 font-mono">
                            {isBentoLayout && previewMode === 'bento' && b.type !== 'header' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCfg((p) => ({
                                    ...p,
                                    blocks: (p.blocks || []).map((x) =>
                                      x.id === b.id ? { ...x, span: x.span === 'half' ? 'full' : 'half' } : x
                                    ),
                                  }))
                                }
                                className="px-1 rounded border border-current/25"
                                title="Toggle width"
                              >
                                {b.span === 'half' ? '1/2' : '2/2'}
                              </button>
                            )}
                            <button type="button" onClick={() => moveBlock(bIdx, -1)} title="Up">↑</button>
                            <button type="button" onClick={() => moveBlock(bIdx, 1)} title="Down">↓</button>
                            <button
                              type="button"
                              onClick={() =>
                                setCfg((p) => ({ ...p, blocks: (p.blocks || []).filter((x) => x.id !== b.id) }))
                              }
                              className="text-rose-400 font-bold pl-0.5"
                              title="Delete block"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ) : null;

                    if (b.type === 'header') {
                      return (
                        <div key={b.id} className="col-span-full pt-1">
                          {renderBlockControls()}
                          {previewEdit ? (
                            <input
                              type="text"
                              value={b.title}
                              onChange={(e) =>
                                setCfg((p) => ({
                                  ...p,
                                  blocks: (p.blocks || []).map((x) => (x.id === b.id ? { ...x, title: e.target.value } : x)),
                                }))
                              }
                              className="w-full bg-transparent text-[10px] font-bold uppercase tracking-widest opacity-80 focus:outline-none focus:bg-white/10 rounded px-1"
                            />
                          ) : (
                            <div className="text-[10px] font-bold uppercase tracking-widest opacity-65">{b.title}</div>
                          )}
                        </div>
                      );
                    }
                    if (b.type === 'metric') {
                      return (
                        <div key={b.id} className={`p-3.5 border ${radiusClass} ${spanCls}`} style={boxStyle}>
                          {renderBlockControls()}
                          {previewEdit ? (
                            <div className="space-y-1">
                              <input
                                type="text"
                                value={b.metricValue || ''}
                                onChange={(e) =>
                                  setCfg((p) => ({
                                    ...p,
                                    blocks: (p.blocks || []).map((x) =>
                                      x.id === b.id ? { ...x, metricValue: e.target.value } : x
                                    ),
                                  }))
                                }
                                className="w-full bg-transparent text-xl font-extrabold focus:outline-none focus:bg-white/10 rounded px-1"
                                style={{ color: accent }}
                              />
                              <input
                                type="text"
                                value={b.title}
                                onChange={(e) =>
                                  setCfg((p) => ({
                                    ...p,
                                    blocks: (p.blocks || []).map((x) => (x.id === b.id ? { ...x, title: e.target.value } : x)),
                                  }))
                                }
                                className="w-full bg-transparent text-xs font-bold focus:outline-none focus:bg-white/10 rounded px-1"
                              />
                              <input
                                type="text"
                                value={b.subtitle || ''}
                                placeholder="Subtitle..."
                                onChange={(e) =>
                                  setCfg((p) => ({
                                    ...p,
                                    blocks: (p.blocks || []).map((x) => (x.id === b.id ? { ...x, subtitle: e.target.value } : x)),
                                  }))
                                }
                                className="w-full bg-transparent text-[10.5px] opacity-75 focus:outline-none focus:bg-white/10 rounded px-1"
                              />
                            </div>
                          ) : (
                            <>
                              <div className="text-xl font-extrabold" style={{ color: accent }}>
                                {b.metricValue || '0'}
                              </div>
                              <div className="text-xs font-bold">{b.title}</div>
                              {b.subtitle && <div className="text-[10.5px] opacity-70">{b.subtitle}</div>}
                            </>
                          )}
                        </div>
                      );
                    }
                    if (b.type === 'product') {
                      return (
                        <div key={b.id} className={`p-3.5 border ${radiusClass} ${spanCls} space-y-1.5`} style={boxStyle}>
                          {renderBlockControls()}
                          <div className="flex items-start justify-between gap-2">
                            {previewEdit ? (
                              <>
                                <input
                                  type="text"
                                  value={b.title}
                                  onChange={(e) =>
                                    setCfg((p) => ({
                                      ...p,
                                      blocks: (p.blocks || []).map((x) => (x.id === b.id ? { ...x, title: e.target.value } : x)),
                                    }))
                                  }
                                  className="flex-1 bg-transparent font-bold text-xs focus:outline-none focus:bg-white/10 rounded px-1"
                                />
                                <input
                                  type="text"
                                  value={b.price || ''}
                                  placeholder="$29"
                                  onChange={(e) =>
                                    setCfg((p) => ({
                                      ...p,
                                      blocks: (p.blocks || []).map((x) => (x.id === b.id ? { ...x, price: e.target.value } : x)),
                                    }))
                                  }
                                  className="w-16 text-center px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                                  style={{ backgroundColor: accent }}
                                />
                              </>
                            ) : (
                              <>
                                <span className="font-bold text-xs">{b.title}</span>
                                {b.price && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white shrink-0" style={{ backgroundColor: accent }}>
                                    {b.price}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                          {previewEdit ? (
                            <input
                              type="text"
                              value={b.subtitle || ''}
                              placeholder="Product description..."
                              onChange={(e) =>
                                setCfg((p) => ({
                                  ...p,
                                  blocks: (p.blocks || []).map((x) => (x.id === b.id ? { ...x, subtitle: e.target.value } : x)),
                                }))
                              }
                              className="w-full bg-transparent text-[11px] opacity-75 focus:outline-none focus:bg-white/10 rounded px-1"
                            />
                          ) : (
                            b.subtitle && <p className="text-[11px] opacity-75">{b.subtitle}</p>
                          )}
                          <span className="text-[11px] font-bold inline-block" style={{ color: accent }}>
                            {b.ctaLabel || 'Get Access ->'}
                          </span>
                        </div>
                      );
                    }
                    if (b.type === 'youtube') {
                      const vid = extractYouTubeId(b.url || '');
                      return (
                        <div key={b.id} className={`p-3 border ${radiusClass} col-span-full space-y-2`} style={boxStyle}>
                          {renderBlockControls()}
                          <div className="font-bold text-xs">{b.title}</div>
                          {vid && (
                            <div className="aspect-video w-full rounded-lg overflow-hidden bg-black">
                              <img
                                src={`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`}
                                alt={b.title}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                        </div>
                      );
                    }
                    if (b.type === 'spotify') {
                      const sp = extractSpotifyEmbedPath(b.url || '');
                      return (
                        <div key={b.id} className={`p-3 border ${radiusClass} col-span-full text-xs font-semibold`} style={boxStyle}>
                          {renderBlockControls()}
                          Spotify Audio Embed · {sp || b.title}
                        </div>
                      );
                    }
                    if (b.type === 'lead-form') {
                      return (
                        <div key={b.id} className={`p-3.5 border ${radiusClass} col-span-full space-y-2`} style={boxStyle}>
                          {renderBlockControls()}
                          <div className="font-bold text-xs">{b.title}</div>
                          <div className="flex gap-2">
                            <div className="flex-1 h-8 px-2.5 rounded-lg border text-[11px] flex items-center opacity-60" style={{ borderColor: pal.border }}>
                              you@example.com
                            </div>
                            <span className="h-8 px-3 rounded-lg text-[11px] font-bold text-white flex items-center" style={{ backgroundColor: accent }}>
                              {b.ctaLabel || 'Join'}
                            </span>
                          </div>
                        </div>
                      );
                    }
                    if (b.type === 'note') {
                      return (
                        <div key={b.id} className={`p-3 border ${radiusClass} ${spanCls}`} style={boxStyle}>
                          {renderBlockControls()}
                          {previewEdit ? (
                            <div className="space-y-1">
                              <input
                                type="text"
                                value={b.title}
                                onChange={(e) =>
                                  setCfg((p) => ({
                                    ...p,
                                    blocks: (p.blocks || []).map((x) => (x.id === b.id ? { ...x, title: e.target.value } : x)),
                                  }))
                                }
                                className="w-full bg-transparent font-bold text-xs focus:outline-none focus:bg-white/10 rounded px-1"
                              />
                              <input
                                type="text"
                                value={b.subtitle || ''}
                                onChange={(e) =>
                                  setCfg((p) => ({
                                    ...p,
                                    blocks: (p.blocks || []).map((x) => (x.id === b.id ? { ...x, subtitle: e.target.value } : x)),
                                  }))
                                }
                                className="w-full bg-transparent text-[11px] opacity-80 focus:outline-none focus:bg-white/10 rounded px-1"
                              />
                            </div>
                          ) : (
                            <>
                              <div className="font-bold text-xs">{b.title}</div>
                              {b.subtitle && <div className="text-[11px] opacity-75 mt-0.5">{b.subtitle}</div>}
                            </>
                          )}
                        </div>
                      );
                    }

                    return previewEdit ? (
                      <div key={b.id} className={`p-3 border ${radiusClass} ${spanCls} space-y-1`} style={boxStyle}>
                        {renderBlockControls()}
                        <input
                          type="text"
                          value={b.title}
                          placeholder="Link title"
                          onChange={(e) =>
                            setCfg((p) => ({
                              ...p,
                              blocks: (p.blocks || []).map((x) => (x.id === b.id ? { ...x, title: e.target.value } : x)),
                            }))
                          }
                          className="w-full bg-transparent text-xs font-semibold focus:outline-none focus:bg-white/10 rounded px-1"
                        />
                        <input
                          type="text"
                          value={b.subtitle || ''}
                          placeholder="Subtitle..."
                          onChange={(e) =>
                            setCfg((p) => ({
                              ...p,
                              blocks: (p.blocks || []).map((x) => (x.id === b.id ? { ...x, subtitle: e.target.value } : x)),
                            }))
                          }
                          className="w-full bg-transparent text-[10.5px] opacity-75 focus:outline-none focus:bg-white/10 rounded px-1"
                        />
                      </div>
                    ) : (
                      <a
                        key={b.id}
                        href={normalizeUrlHref(b.url || '#')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`p-3 border ${radiusClass} ${spanCls} flex items-center justify-between gap-2 text-xs font-semibold`}
                        style={boxStyle}
                      >
                        <div className="min-w-0">
                          <div className="truncate">{b.title || b.url}</div>
                          {b.subtitle && <div className="text-[10.5px] opacity-70 truncate font-normal">{b.subtitle}</div>}
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      </a>
                    );
                  })}
                </div>

                {cfg.showTopSkills && topSkills.length > 0 && (
                  <div className={`p-3 border ${radiusClass}`} style={{ backgroundColor: pal.card, borderColor: pal.border }}>
                    <div className="text-[10px] uppercase tracking-wider opacity-65 mb-1.5 font-semibold">Core Stack</div>
                    <div className="flex flex-wrap gap-1">
                      {topSkills.map((sk) => (
                        <span key={sk} className="px-2 py-0.5 rounded-full text-[10px] border" style={{ borderColor: pal.border }}>
                          {sk}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {cfg.showHighlights && activeHighlights.length > 0 && (
                  <div className={`p-3 border ${radiusClass} space-y-1`} style={{ backgroundColor: pal.card, borderColor: pal.border }}>
                    <div className="text-[10px] uppercase tracking-wider opacity-65 font-semibold">Verified Impact</div>
                    <ul className="list-disc pl-4 space-y-1 text-[11px] opacity-80">
                      {activeHighlights.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
