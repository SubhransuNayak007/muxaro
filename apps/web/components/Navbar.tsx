'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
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
  Menu,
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
import { useLocale } from '@/components/LocaleContext';
import { DooSearchIcon } from '@/components/icons/DooIcons';
import { MuxaroLogo } from '@/components/brand/MuxaroLogo';
import { RollText } from '@/components/motion/RollText';
interface MobileCategoryEntry {
  id: string;
  label: string;
  href: string;
  defaultCount: number;
  icon: React.ComponentType<{ className?: string }>;
}

const MOBILE_TOOL_CATEGORIES: ReadonlyArray<MobileCategoryEntry> = [
  { id: 'video', label: 'Video', href: '/tools?section=video', defaultCount: 38, icon: Film },
  { id: 'pdf', label: 'PDF', href: '/tools/pdf', defaultCount: 80, icon: FileText },
  { id: 'audio', label: 'Audio', href: '/tools?section=audio', defaultCount: 18, icon: AudioLines },
  { id: 'image', label: 'Images', href: '/tools/image', defaultCount: 86, icon: ImageIcon },
  { id: 'resume', label: 'Resume & ATS', href: '/tools/ats-checker', defaultCount: 2, icon: Briefcase },
  { id: 'dev', label: 'Developer', href: '/tools/dev/http-client', defaultCount: 95, icon: Code2 },
  { id: 'data', label: 'Data & JSON', href: '/tools/data/json-studio', defaultCount: 54, icon: Database },
  { id: 'design', label: 'Design & Color', href: '/tools/design/color-tools', defaultCount: 24, icon: Palette },
  { id: 'text', label: 'Writing & Text', href: '/tools/text/markdown-editor', defaultCount: 28, icon: Type },
  { id: 'calc', label: 'Calculators', href: '/tools/calculators/compound-interest', defaultCount: 63, icon: Calculator },
  { id: 'social', label: 'Social & Bio', href: '/tools/one-link', defaultCount: 12, icon: Share2 },
  { id: 'utilities', label: 'Utilities', href: '/tools/utilities', defaultCount: 60, icon: Wrench },
];

export default function Navbar({
  toolCount = 634,
  categoryCounts,
}: {
  toolCount?: number;
  categoryCounts?: Record<string, number>;
} = {}) {
  const pathname = usePathname() || '/';
  const { t } = useLocale();

  const headerRef = useRef<HTMLElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const isHome = pathname === '/';
  const [homeScrolled, setHomeScrolled] = useState<boolean>(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);
  const [mobileAllToolsExpanded, setMobileAllToolsExpanded] = useState<boolean>(false);
  const [portalMounted, setPortalMounted] = useState<boolean>(false);

  useEffect(() => {
    if (!isHome || typeof window === 'undefined') {
      setHomeScrolled(false);
      return;
    }
    const onScroll = () => {
      const scrolled = window.scrollY > 24;
      setHomeScrolled((prev) => (prev === scrolled ? prev : scrolled));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isHome]);

  useEffect(() => {
    if (typeof window === 'undefined' || window.innerWidth >= 1024) return;
    setPortalMounted(true);
  }, []);

  const openMobileSheet = useCallback(() => {
    if (!portalMounted) setPortalMounted(true);
    setMobileSheetOpen(true);
  }, [portalMounted]);

  const closeMobileSheet = useCallback((restoreFocus = true) => {
    if (typeof document !== 'undefined') {
      const overlay = document.getElementById('mobile-fullpage-menu');
      const active = document.activeElement as HTMLElement | null;
      if (overlay && active && overlay.contains(active)) {
        active.blur();
      }
    }
    setMobileSheetOpen(false);
    if (restoreFocus && typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        menuTriggerRef.current?.focus();
      });
    }
  }, []);

  const openMobileSearch = useCallback(() => {
    closeMobileSheet(false);
    window.dispatchEvent(new CustomEvent('muxaro:open-command'));
  }, [closeMobileSheet]);

  const navLinks = React.useMemo(
    () => [
      { href: '/tools/pdf', label: t.navPdf },
      { href: '/tools/video-editor', label: 'Video' },
      { href: '/tools/image', label: 'Photos' },
      { href: '/ai', label: t.navAi },
      { href: '/downloads', label: t.navDownloads },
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

  useEffect(() => {
    closeMobileSheet(false);
  }, [pathname, closeMobileSheet]);

  // Allow mobile hero "All Tools ⌄" pill to open full-page sheet directly to categories
  useEffect(() => {
    const handleOpenCategories = () => {
      setMobileAllToolsExpanded(true);
      openMobileSheet();
    };
    window.addEventListener('muxaro:open-mobile-categories', handleOpenCategories);
    return () => {
      window.removeEventListener('muxaro:open-mobile-categories', handleOpenCategories);
    };
  }, [openMobileSheet]);

  // Close on Escape while mobile sheet is open (zero body overflow mutation avoids INP reflow)
  useEffect(() => {
    if (!mobileSheetOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMobileSheet(true);
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileSheetOpen, closeMobileSheet]);

  const mobileFullPageOverlay = (
    <div
      id="mobile-fullpage-menu"
      role="dialog"
      aria-modal="true"
      aria-label="Muxaro mobile navigation"
      aria-hidden={!mobileSheetOpen}
      inert={!mobileSheetOpen ? true : undefined}
      className={`fixed inset-0 z-[80] lg:hidden overflow-hidden transition-[visibility] duration-200 motion-reduce:transition-none ${
        mobileSheetOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
      }`}
    >
      {/* Top-Down Full-Page Solid Sheet (100% opaque GPU transform only -> <20ms INP) */}
      <div
        className={`relative isolate w-full h-[100dvh] flex flex-col bg-main text-content overscroll-contain transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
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
            onClick={() => closeMobileSheet(false)}
            className="inline-flex items-center gap-2 text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-lg"
          >
            <MuxaroLogo size={22} />
            <span className="font-serif font-normal text-[19px] tracking-[-0.025em]">
              Muxaro
            </span>
          </Link>

          <button
            type="button"
            onClick={() => closeMobileSheet(true)}
            aria-label="Close navigation menu"
            className="w-9 h-9 rounded-full border border-line bg-main hover:bg-surface-elevated text-content inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Clean Navigation */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pt-5 pb-8">
          <div className="max-w-lg mx-auto space-y-6">
            <button
              type="button"
              onClick={openMobileSearch}
              className="w-full px-4 py-3 rounded-2xl border border-line bg-surface hover:border-line-hover text-left flex items-center justify-between gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <DooSearchIcon className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                <span className="text-sm text-content-secondary truncate">
                  {t.searchPlaceholder || 'Search all tools…'}
                </span>
              </span>
              <span className="text-xs text-content-tertiary shrink-0 tabular-nums">
                {toolCount} tools
              </span>
            </button>

            {/* Primary Destinations — Zero Duplicate Links, No Standalone PDF / Video / Search Clutter */}
            <nav aria-label="Primary destinations" className="space-y-2.5">
              <Link
                href="/"
                onClick={() => closeMobileSheet(false)}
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

              <Link
                href="/ai"
                onClick={() => closeMobileSheet(false)}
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
                <ArrowUpRight className="w-4 h-4 text-content-tertiary" aria-hidden="true" />
              </Link>

              {/* All Tools Split Row + Side Down-Arrow Category Drawer */}
              <div
                className={`rounded-2xl border bg-surface overflow-hidden transition-colors duration-150 ${
                  mobileAllToolsExpanded || isLinkActive('/tools')
                    ? 'border-brand/40 shadow-sm'
                    : 'border-line'
                }`}
              >
                <div className="flex items-stretch">
                  <Link
                    href="/tools"
                    onClick={() => closeMobileSheet(false)}
                    className="flex-1 min-w-0 px-4 py-3.5 flex items-center gap-3 hover:bg-surface-elevated/45 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <Grid2x2 className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold text-content leading-tight">
                        All Tools
                      </span>
                      <span className="block text-[11px] text-content-tertiary mt-0.5">
                        {toolCount} tools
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
                      className={`w-4 h-4 transition-transform duration-200 ease-out motion-reduce:transition-none ${
                        mobileAllToolsExpanded ? 'rotate-180 text-brand' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {/* Instant Category Grid Drawer (contain: layout style avoids multi-frame grid thrashing) */}
                {mobileAllToolsExpanded && (
                  <div
                    id="mobile-tool-categories-accordion"
                    className="p-3 border-t border-line bg-main grid grid-cols-2 gap-2"
                    style={{ backgroundColor: 'var(--muxaro-bg-base)' }}
                  >
                    {MOBILE_TOOL_CATEGORIES.map((cat) => {
                      const CatIcon = cat.icon;
                      return (
                        <Link
                          key={cat.id}
                          href={cat.href}
                          onClick={() => setMobileSheetOpen(false)}
                          className="rounded-xl border border-line bg-surface hover:border-brand/40 px-2.5 py-2.5 flex items-center justify-between gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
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
                            {categoryCounts?.[cat.id] ?? cat.defaultCount}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </nav>

            {/* Compact Workspace Grid */}
            <div className="space-y-2">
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
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Nothing uploaded</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <header
      ref={headerRef}
      className={`muxaro-site-nav w-full ${
        isHome ? (homeScrolled ? 'is-home-scrolled' : 'is-home-top') : ''
      }`}
    >
      <div className="muxaro-site-nav-inner max-w-[1280px] mx-auto px-5 sm:px-6 h-[72px] flex items-center justify-between gap-6">
        {/* Left: Monogram & Editorial Wordmark + Quiet Navigation Links */}
        <div className="flex items-center gap-7 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg whitespace-nowrap shrink-0 text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            aria-label="MUXARO Home"
          >
            <MuxaroLogo size={26} className="text-content" />
            <span className="font-serif font-normal text-[23px] leading-none tracking-[-0.03em] text-content">
              Muxaro
            </span>
          </Link>

          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center gap-1 min-w-0"
          >
            {navLinks.map((link) => {
              const active = isLinkActive(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative px-3 py-1.5 rounded-lg text-[14.5px] border whitespace-nowrap transition-[color,background-color,border-color] duration-150 after:content-[''] after:absolute after:left-3 after:right-3 after:bottom-0.5 after:h-[1.5px] after:bg-brand after:origin-left after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:duration-300 after:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:after:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    active && !isHome
                      ? 'font-medium text-content bg-surface border-line shadow-sm after:scale-x-100'
                      : 'border-transparent font-normal text-content-secondary hover:text-content'
                  }`}
                >
                  <RollText text={link.label} />
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right Controls: Quiet Search Trigger + Primary All Tools Action + Theme Toggle */}
        <div className="flex items-center gap-2 shrink-0 relative">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('muxaro:open-command'))}
            aria-label="Search tools"
            className="hidden lg:inline-flex items-center gap-2 h-9 px-3.5 rounded-full border border-line bg-surface/80 hover:border-line-hover text-content-secondary hover:text-content text-[13px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <DooSearchIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Search</span>
          </button>

          <Link
            href="/tools"
            className="hidden lg:inline-flex items-center justify-center h-9 px-4 rounded-full bg-content hover:opacity-90 active:scale-[0.98] text-surface text-[13px] font-medium whitespace-nowrap transition-[opacity,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <RollText text="All tools" />
          </Link>

          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('muxaro:open-command'))}
            aria-label="Search all tools"
            className="lg:hidden h-9 w-9 rounded-full border border-line bg-surface/80 text-content inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <DooSearchIcon className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            ref={menuTriggerRef}
            type="button"
            onClick={openMobileSheet}
            aria-label="Open navigation menu"
            aria-controls="mobile-fullpage-menu"
            aria-expanded={mobileSheetOpen}
            className="hidden sm:inline-flex lg:hidden h-9 w-9 rounded-full border border-line bg-surface/80 text-content items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Menu className="w-4 h-4" aria-hidden="true" />
          </button>

          <ThemeToggle />
        </div>
      </div>

      {/* Full-Page Smooth Mobile Web Menu Portal (< lg) */}
      {portalMounted && createPortal(mobileFullPageOverlay, document.body)}
    </header>
  );
}
