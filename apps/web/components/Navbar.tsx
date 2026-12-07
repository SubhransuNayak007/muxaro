'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  AudioLines,
  BookOpen,
  Briefcase,
  Calculator,
  ChevronDown,
  Code2,
  Database,
  Download,
  FileText,
  Film,
  Grid2x2,
  Home,
  Image as ImageIcon,
  Info,
  MoreVertical,
  Palette,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Type,
  Wrench,
  X,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { EcoModeToggle } from '@/components/EcoModeToggle';
import { useLocale } from '@/components/LocaleContext';
import { DooSearchIcon } from '@/components/icons/DooIcons';
import {
  AdaptiveGlassButton,
  AdaptiveGlassTabs,
} from '@/components/glass/AdaptiveGlass';
import { MuxaroLogo } from '@/components/brand/MuxaroLogo';
import {
  ALL_STUDIO_TOOLS,
  AUDIO_SIGNALS_CATALOG,
  AUDIO_TOOLS_CATALOG,
  CALC_TOOLS_CATALOG,
  CREATOR_TOOLS_CATALOG,
  DATA_TOOLS_CATALOG,
  DESIGN_TOOLS_CATALOG,
  DEV_TOOLS_CATALOG,
  IMAGE_EXTRA_CATALOG,
  IMAGE_TOOLS_CATALOG,
  PDF_EXTRA_CATALOG,
  PDF_TOOLS_CATALOG,
  SOCIAL_TOOLS_CATALOG,
  TEXT_TOOLS_CATALOG,
  UTILITIES_TOOLS_CATALOG,
  UTILITY_EXTRA_CATALOG,
} from '@/lib/tools-catalog';

interface MobileCategoryEntry {
  id: string;
  label: string;
  href: string;
  count: number;
  icon: React.ComponentType<{ className?: string }>;
}

const MOBILE_TOOL_CATEGORIES: ReadonlyArray<MobileCategoryEntry> = [
  {
    id: 'video',
    label: 'Video',
    href: '/tools?section=video',
    count: CREATOR_TOOLS_CATALOG.length,
    icon: Film,
  },
  {
    id: 'pdf',
    label: 'PDF',
    href: '/tools/pdf',
    count: PDF_TOOLS_CATALOG.length + PDF_EXTRA_CATALOG.length,
    icon: FileText,
  },
  {
    id: 'audio',
    label: 'Audio',
    href: '/tools?section=audio',
    count: AUDIO_TOOLS_CATALOG.length + AUDIO_SIGNALS_CATALOG.length,
    icon: AudioLines,
  },
  {
    id: 'image',
    label: 'Images',
    href: '/tools/image',
    count: IMAGE_TOOLS_CATALOG.length + IMAGE_EXTRA_CATALOG.length,
    icon: ImageIcon,
  },
  {
    id: 'resume',
    label: 'Resume & ATS',
    href: '/tools/ats-checker',
    count: 2,
    icon: Briefcase,
  },
  {
    id: 'dev',
    label: 'Developer',
    href: '/tools/dev/http-client',
    count: DEV_TOOLS_CATALOG.length,
    icon: Code2,
  },
  {
    id: 'data',
    label: 'Data & JSON',
    href: '/tools/data/json-studio',
    count: DATA_TOOLS_CATALOG.length,
    icon: Database,
  },
  {
    id: 'design',
    label: 'Design & Color',
    href: '/tools/design/color-tools',
    count: DESIGN_TOOLS_CATALOG.length,
    icon: Palette,
  },
  {
    id: 'text',
    label: 'Writing & Text',
    href: '/tools/text/markdown-editor',
    count: TEXT_TOOLS_CATALOG.length,
    icon: Type,
  },
  {
    id: 'calc',
    label: 'Calculators',
    href: '/tools/calculators/compound-interest',
    count: CALC_TOOLS_CATALOG.length,
    icon: Calculator,
  },
  {
    id: 'social',
    label: 'Social & Bio',
    href: '/tools/one-link',
    count: SOCIAL_TOOLS_CATALOG.length,
    icon: Share2,
  },
  {
    id: 'utilities',
    label: 'Utilities',
    href: '/tools/utilities',
    count: Math.max(
      1,
      UTILITIES_TOOLS_CATALOG.length + UTILITY_EXTRA_CATALOG.length - 2
    ),
    icon: Wrench,
  },
];

export default function Navbar() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { t } = useLocale();

  const headerRef = useRef<HTMLElement>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);
  const [mobileAllToolsExpanded, setMobileAllToolsExpanded] = useState<boolean>(false);
  const [portalMounted, setPortalMounted] = useState<boolean>(false);

  useEffect(() => {
    setPortalMounted(true);
  }, []);

  const navLinks = React.useMemo(
    () => [
      { href: '/', label: t.navStudio },
      { href: '/ai', label: t.navAi },
      { href: '/tools', label: t.navTools },
      { href: '/tools/pdf', label: t.navPdf },
      { href: '/downloads', label: t.navDownloads },
      { href: '/settings', label: t.navSettings },
    ],
    [t]
  );

  // Clean, non-repetitive secondary pages
  const mobileWorkspaceLinks = React.useMemo(
    () => [
      { href: '/downloads', label: t.navDownloads, icon: Download },
      { href: '/settings', label: t.navSettings, icon: Settings },
      { href: '/docs', label: t.navDocs, icon: BookOpen },
      { href: '/about', label: 'About', icon: Info },
    ],
    [t]
  );

  const isLinkActive = useCallback(
    (href: string) => {
      if (href === '/') return pathname === '/';
      if (href === '/tools') {
        return (
          pathname === '/tools' ||
          (pathname.startsWith('/tools/') && !pathname.startsWith('/tools/pdf'))
        );
      }
      return pathname === href || pathname.startsWith(`${href}/`);
    },
    [pathname]
  );

  const derivedNavHref =
    navLinks.find((link) => isLinkActive(link.href))?.href ?? '';
  const [activeNavHref, setActiveNavHref] = useState<string>(derivedNavHref);

  useEffect(() => {
    setMobileSheetOpen(false);
    setActiveNavHref(derivedNavHref);
  }, [pathname, derivedNavHref]);

  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;

    const prefetchRoutes = () => {
      for (const link of navLinks) {
        router.prefetch(link.href);
      }
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(prefetchRoutes, { timeout: 2200 });
      return () => win.cancelIdleCallback?.(idleId);
    }

    const timer = setTimeout(prefetchRoutes, 1200);
    return () => clearTimeout(timer);
  }, [navLinks, router]);

  // Allow mobile hero "All Tools ⌄" pill to open full-page sheet directly to categories
  useEffect(() => {
    const handleOpenCategories = () => {
      setMobileAllToolsExpanded(true);
      setMobileSheetOpen(true);
    };
    window.addEventListener('muxaro:open-mobile-categories', handleOpenCategories);
    return () => {
      window.removeEventListener('muxaro:open-mobile-categories', handleOpenCategories);
    };
  }, []);

  // Lock body scroll and listen for Escape while full-page mobile menu is open
  useEffect(() => {
    if (!mobileSheetOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSheetOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileSheetOpen]);

  const mobileFullPageOverlay = (
    <div
      id="mobile-fullpage-menu"
      role="dialog"
      aria-modal="true"
      aria-label="MUXARO Mobile Navigation"
      aria-hidden={!mobileSheetOpen}
      className={`fixed inset-0 z-50 lg:hidden overflow-hidden transition-[visibility] duration-[380ms] motion-reduce:transition-none ${
        mobileSheetOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
      }`}
    >
      {/* Backdrop Scrim */}
      <div
        aria-hidden="true"
        onClick={() => setMobileSheetOpen(false)}
        className={`absolute inset-0 bg-black/25 dark:bg-black/55 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          mobileSheetOpen ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Top-Down Full-Page Solid Sheet (100% opaque across Glass Off, Frost & Liquid Glass) */}
      <div
        className={`relative w-full h-[100dvh] flex flex-col bg-main text-content shadow-2xl will-change-transform transition-transform duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          mobileSheetOpen ? 'translate-y-0' : '-translate-y-full'
        }`}
        style={{
          backgroundColor: 'var(--muxaro-bg-base)',
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {/* Top Bar */}
        <div
          className="h-14 px-4 border-b border-line bg-surface flex items-center justify-between gap-3 shrink-0"
          style={{ backgroundColor: 'var(--muxaro-bg-surface)' }}
        >
          <Link
            href="/"
            onClick={() => setMobileSheetOpen(false)}
            className="inline-flex items-center gap-2 text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-lg"
          >
            <MuxaroLogo size={22} />
            <span className="font-display font-semibold text-[17px] tracking-[-0.04em]">
              MUXARO
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileSheetOpen(false)}
            aria-label="Close navigation menu"
            className="w-9 h-9 rounded-full border border-line bg-main hover:bg-surface-elevated text-content inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Clean Navigation */}
        <div className="flex-1 overflow-y-auto px-4 pt-5 pb-8">
          <div className="max-w-lg mx-auto space-y-6">
            {/* Primary Destinations — Zero Duplicate Links, No Standalone PDF / Video / Search Clutter */}
            <nav aria-label="Primary destinations" className="space-y-2.5">
              <div
                className={`transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  mobileSheetOpen
                    ? 'opacity-100 translate-y-0 delay-[60ms]'
                    : 'opacity-0 -translate-y-3'
                }`}
              >
                <Link
                  href="/"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-current={pathname === '/' ? 'page' : undefined}
                  className={`flex items-center justify-between px-4 py-3.5 rounded-2xl border text-[15px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    pathname === '/'
                      ? 'bg-surface border-brand/40 text-content font-semibold shadow-sm'
                      : 'bg-surface border-line text-content hover:border-line-hover'
                  }`}
                >
                  <span className="inline-flex items-center gap-3">
                    <Home className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                    <span>{t.navStudio}</span>
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-content-tertiary" aria-hidden="true" />
                </Link>
              </div>

              <div
                className={`transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  mobileSheetOpen
                    ? 'opacity-100 translate-y-0 delay-[110ms]'
                    : 'opacity-0 -translate-y-3'
                }`}
              >
                <Link
                  href="/ai"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-current={pathname.startsWith('/ai') ? 'page' : undefined}
                  className={`flex items-center justify-between px-4 py-3.5 rounded-2xl border text-[15px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    pathname.startsWith('/ai')
                      ? 'bg-surface border-brand/40 text-content font-semibold shadow-sm'
                      : 'bg-surface border-line text-content hover:border-line-hover'
                  }`}
                >
                  <span className="inline-flex items-center gap-3">
                    <Sparkles className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                    <span>{t.navAi}</span>
                  </span>
                  <span className="font-mono text-[11px] text-content-tertiary">Local AI</span>
                </Link>
              </div>

              {/* All Tools Split Row + Side Down-Arrow Category Drawer */}
              <div
                className={`rounded-2xl border bg-surface overflow-hidden transition-[opacity,transform,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  mobileAllToolsExpanded || isLinkActive('/tools')
                    ? 'border-brand/40 shadow-sm'
                    : 'border-line'
                } ${
                  mobileSheetOpen
                    ? 'opacity-100 translate-y-0 delay-[160ms]'
                    : 'opacity-0 -translate-y-3'
                }`}
              >
                <div className="flex items-stretch">
                  <Link
                    href="/tools"
                    onClick={() => setMobileSheetOpen(false)}
                    className="flex-1 min-w-0 px-4 py-3.5 flex items-center gap-3 hover:bg-surface-elevated/45 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <Grid2x2 className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold text-content leading-tight">
                        All Tools
                      </span>
                      <span className="block text-[11px] text-content-tertiary mt-0.5">
                        {ALL_STUDIO_TOOLS.length} browser utilities · tap arrow for categories
                      </span>
                    </span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => setMobileAllToolsExpanded((prev) => !prev)}
                    aria-expanded={mobileAllToolsExpanded}
                    aria-controls="mobile-tool-categories-accordion"
                    aria-label={
                      mobileAllToolsExpanded
                        ? 'Hide tool categories'
                        : 'Show tool categories'
                    }
                    className="w-14 border-l border-line bg-surface-elevated flex items-center justify-center text-content-secondary hover:text-content transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus shrink-0"
                  >
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                        mobileAllToolsExpanded ? 'rotate-180 text-brand' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {/* Smooth Category Grid Accordion */}
                <div
                  id="mobile-tool-categories-accordion"
                  aria-hidden={!mobileAllToolsExpanded}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    mobileAllToolsExpanded
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="p-3 border-t border-line bg-main grid grid-cols-2 gap-2">
                      {MOBILE_TOOL_CATEGORIES.map((cat) => {
                        const CatIcon = cat.icon;
                        return (
                          <Link
                            key={cat.id}
                            href={cat.href}
                            tabIndex={mobileAllToolsExpanded ? undefined : -1}
                            onClick={() => setMobileSheetOpen(false)}
                            className="rounded-xl border border-line bg-surface hover:border-brand/40 px-2.5 py-2.5 flex items-center justify-between gap-2 transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <span className="w-7 h-7 rounded-lg bg-surface-elevated border border-line flex items-center justify-center shrink-0">
                                <CatIcon className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                              </span>
                              <span className="text-xs font-medium text-content truncate">
                                {cat.label}
                              </span>
                            </span>
                            <span className="font-mono text-[10px] text-content-tertiary tabular-nums shrink-0">
                              {cat.count}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </nav>

            {/* Compact Workspace Grid */}
            <div
              className={`space-y-2 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                mobileSheetOpen
                  ? 'opacity-100 translate-y-0 delay-[210ms]'
                  : 'opacity-0 -translate-y-3'
              }`}
            >
              <p className="px-1 text-[11px] font-medium text-content-tertiary">Workspace</p>
              <div className="grid grid-cols-2 gap-2">
                {mobileWorkspaceLinks.map((item) => {
                  const Icon = item.icon;
                  const active = isLinkActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileSheetOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={`px-3.5 py-3 rounded-2xl border text-xs font-medium inline-flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        active
                          ? 'bg-surface border-brand/40 text-content font-semibold'
                          : 'bg-surface border-line text-content-secondary hover:text-content hover:border-line-hover'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-content-tertiary shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Controls Strip (Solid Surface) */}
        <div
          className="px-4 py-3.5 border-t border-line bg-surface shrink-0"
          style={{ backgroundColor: 'var(--muxaro-bg-surface)' }}
        >
          <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ThemeToggle showLabel minimal />
              <EcoModeToggle showLabel />
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>0 Uploads</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <header
      ref={headerRef}
      className="muxaro-refraction-band ios-glass-bar w-full border-b border-black/[0.08] dark:border-white/[0.10] transition-colors"
    >
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
        {/* Left: Monolithic Prism Monogram & Architectural Wordmark */}
        <Link
          href="/"
          className="flex items-center gap-2 rounded-xl whitespace-nowrap shrink-0 text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus group"
          aria-label="MUXARO Home"
        >
          <MuxaroLogo
            size={24}
            className="text-content transition-transform duration-150 group-hover:scale-105"
          />
          <span className="font-display font-semibold text-[17px] sm:text-[18px] tracking-[-0.04em] text-content">
            MUXARO
          </span>
        </Link>

        {/* Center (Desktop lg+): WebGL2 Liquid Glass Lens Navigation Pill */}
        <div className="hidden lg:flex items-center gap-2 min-w-0">
          <nav
            aria-label="Main navigation"
            className="max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-full"
          >
            <AdaptiveGlassTabs<string>
              aria-label="Main navigation"
              size="md"
              value={activeNavHref || '/'}
              onValueChange={(nextHref) => {
                setActiveNavHref(nextHref);
                if (nextHref && nextHref !== pathname) {
                  router.push(nextHref);
                }
              }}
              options={navLinks.map((link) => ({
                value: link.href,
                label: link.label,
              }))}
              className="bg-black/[0.045] dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.09]"
              highlightClassName="bg-white dark:bg-zinc-800 shadow-sm ring-1 ring-black/[0.06] dark:ring-white/[0.12]"
            />
          </nav>

          <AdaptiveGlassButton
            size="md"
            material="clear"
            onClick={() => window.dispatchEvent(new CustomEvent('muxaro:open-command'))}
            aria-label="Search tools or open command palette"
            icon={<DooSearchIcon aria-hidden="true" />}
            iconPosition="start"
            className="!px-3.5 text-xs font-medium text-content-secondary hover:text-content"
          >
            <span>{t.searchPlaceholder}</span>
            <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.1] ml-0.5">
              ⌘K
            </kbd>
          </AdaptiveGlassButton>
        </div>

        {/* Right Controls: Desktop keeps Eco + Theme; Mobile Web (< lg) keeps Theme + clean 3-Dots trigger (zero Search button) */}
        <div className="flex items-center gap-2 shrink-0 relative">
          <EcoModeToggle showLabel className="hidden lg:inline-flex" />
          <ThemeToggle />

          <span className="inline-flex lg:hidden">
            <AdaptiveGlassButton
              size="md"
              material="clear"
              onClick={() => setMobileSheetOpen(true)}
              aria-label="Open studio navigation menu"
              aria-expanded={mobileSheetOpen}
              aria-controls="mobile-fullpage-menu"
              className="w-10 !px-0"
            >
              <MoreVertical className="w-5 h-5" aria-hidden="true" />
            </AdaptiveGlassButton>
          </span>
        </div>
      </div>

      {/* Full-Page Smooth Mobile Web Menu Portal (< lg) */}
      {portalMounted && createPortal(mobileFullPageOverlay, document.body)}
    </header>
  );
}
