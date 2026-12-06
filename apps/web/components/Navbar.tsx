'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Menu,
  X,
  Languages,
  ChevronDown,
  Check,
  Clock,
  Bookmark,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { EcoModeToggle } from '@/components/EcoModeToggle';
import { useLocale } from '@/components/LocaleContext';
import { SUPPORTED_LOCALES } from '@/lib/i18n/locales';
import { DooSearchIcon } from '@/components/icons/DooIcons';
import {
  AdaptiveGlassButton,
  AdaptiveGlassButtonGroup,
  AdaptiveGlassButtonGroupItem,
  AdaptiveGlassDropdownMenu,
  AdaptiveGlassDropdownMenuContent,
  AdaptiveGlassDropdownMenuItem,
  AdaptiveGlassDropdownMenuTrigger,
  AdaptiveGlassTabs,
} from '@/components/glass/AdaptiveGlass';
import { MuxaroLogo } from '@/components/brand/MuxaroLogo';

export default function Navbar() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { locale, setLocale, t } = useLocale();

  const headerRef = useRef<HTMLElement>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const navLinks = React.useMemo(
    () => [
      { href: '/', label: t.navStudio },
      { href: '/ai', label: t.navAi },
      { href: '/tools', label: t.navTools },
      { href: '/tools/pdf', label: t.navPdf },
      { href: '/downloads', label: t.navDownloads },
      { href: '/about', label: 'About' },
    ],
    [t]
  );

  const mobileLinks = React.useMemo(
    () => [
      { href: '/', label: t.navStudio },
      { href: '/ai', label: t.navAi },
      { href: '/tools', label: t.navTools },
      { href: '/all-tools', label: 'All Tools Directory' },
      { href: '/recent', label: 'Recent' },
      { href: '/favorites', label: 'Favorites' },
      { href: '/tools/pdf', label: 'PDF Studio' },
      { href: '/tools/image', label: 'Image Studio' },
      { href: '/tools/utilities', label: 'Utilities' },
      { href: '/downloads', label: t.navDownloads },
      { href: '/docs', label: t.navDocs },
      { href: '/about', label: 'About' },
      { href: '/settings', label: t.navSettings },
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
    setMobileMenuOpen(false);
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

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [mobileMenuOpen]);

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

        {/* Center: WebGL2 Liquid Glass Lens Navigation Pill */}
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

        {/* Right: Uniform 40px Adaptive Glass Controls */}
        <div className="flex items-center gap-2 shrink-0 relative">
          <div className="hidden xl:inline-flex">
            <AdaptiveGlassButtonGroup
              size="md"
              material="clear"
              aria-label="Recent and favorite tools"
            >
              <AdaptiveGlassButtonGroupItem asChild aria-label="Recent tools" title="Recent tools">
                <Link href="/recent">
                  <Clock aria-hidden="true" />
                </Link>
              </AdaptiveGlassButtonGroupItem>
              <AdaptiveGlassButtonGroupItem asChild aria-label="Favorite tools" title="Favorite tools">
                <Link href="/favorites">
                  <Bookmark aria-hidden="true" />
                </Link>
              </AdaptiveGlassButtonGroupItem>
            </AdaptiveGlassButtonGroup>
          </div>

          <AdaptiveGlassButton
            size="md"
            material="clear"
            onClick={() => window.dispatchEvent(new CustomEvent('muxaro:open-command'))}
            className="lg:hidden !px-3 text-xs font-medium"
            icon={<DooSearchIcon aria-hidden="true" />}
            iconPosition="start"
            aria-label="Search tools or open command palette"
          >
            <span className="hidden sm:inline font-mono text-[10px]">⌘K</span>
          </AdaptiveGlassButton>

          {/* Language Switcher (Adaptive Glass Dropdown Menu) */}
          <AdaptiveGlassDropdownMenu tempo="quick">
            <AdaptiveGlassDropdownMenuTrigger
              aria-label="Change language"
              data-testid="language-selector-btn"
              className="!px-3 text-xs gap-1.5"
            >
              <Languages className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-mono text-[11px]">{locale}</span>
              <ChevronDown className="w-3 h-3 opacity-60 shrink-0" aria-hidden="true" />
            </AdaptiveGlassDropdownMenuTrigger>
            <AdaptiveGlassDropdownMenuContent
              align="end"
              className="w-56 [&_[data-glass-list]]:max-h-72 [&_[data-glass-list]]:overflow-y-auto"
            >
              {SUPPORTED_LOCALES.map((opt) => {
                const selected = locale === opt.code;
                return (
                  <AdaptiveGlassDropdownMenuItem
                    key={opt.code}
                    onSelect={() => setLocale(opt.code)}
                    className={`justify-between text-xs h-9 ${selected ? 'text-brand font-semibold' : ''}`}
                  >
                    <span className="truncate">{opt.nativeName}</span>
                    <span className="inline-flex items-center gap-1.5 shrink-0 font-mono text-[10px] opacity-75">
                      <span>{opt.code}</span>
                      {selected && <Check className="w-3 h-3 text-brand" aria-hidden="true" />}
                    </span>
                  </AdaptiveGlassDropdownMenuItem>
                );
              })}
            </AdaptiveGlassDropdownMenuContent>
          </AdaptiveGlassDropdownMenu>

          <EcoModeToggle showLabel className="hidden sm:inline-flex" />
          <ThemeToggle />

          <span className="inline-flex lg:hidden">
            <AdaptiveGlassButton
              size="md"
              material="clear"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              className="w-10 !px-0"
            >
              {mobileMenuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </AdaptiveGlassButton>
          </span>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          id="mobile-nav-drawer"
          className="lg:hidden border-t border-line bg-surface px-4 py-4 space-y-3 shadow-elevated max-h-[82dvh] overflow-y-auto"
        >
          <nav aria-label="Mobile navigation" className="grid grid-cols-1 sm:grid-cols-2 gap-1">
            {mobileLinks.map((link) => {
              const active = isLinkActive(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={`px-3 py-2 text-sm font-medium rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    active
                      ? 'text-content bg-surface-elevated font-semibold border border-line'
                      : 'text-content-secondary hover:text-content hover:bg-surface-muted'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="pt-2 border-t border-line">
            <AdaptiveGlassButton
              size="md"
              material="clear"
              onClick={() => {
                setMobileMenuOpen(false);
                window.dispatchEvent(new CustomEvent('muxaro:open-command'));
              }}
              icon={<DooSearchIcon aria-hidden="true" />}
              iconPosition="start"
              className="w-full"
            >
              <span>{t.searchPlaceholder}</span>
            </AdaptiveGlassButton>
          </div>
        </div>
      )}
    </header>
  );
}
