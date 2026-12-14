'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUp, ArrowUpRight, Command, Laptop, Smartphone } from 'lucide-react';
import { MuxaroLogo } from '@/components/brand/MuxaroLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useLocale } from '@/components/LocaleContext';

function FooterDirectoryLink({
  href,
  children,
  externalArrow = false,
}: {
  href: string;
  children: React.ReactNode;
  externalArrow?: boolean;
}) {
  const isExternal = href.startsWith('http');
  return (
    <Link
      href={href}
      target={isExternal ? '_blank' : undefined}
      rel={isExternal ? 'noopener noreferrer' : undefined}
      className="group/link inline-flex items-center gap-1 py-0.5 text-[13px] text-cinema-muted hover:text-cinema-ink rounded transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <span className="relative after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[1px] after:w-full after:bg-cinema-ink after:origin-left after:scale-x-0 group-hover/link:after:scale-x-100 after:transition-transform after:duration-200 after:ease-out motion-reduce:after:transition-none">
        {children}
      </span>
      {externalArrow && (
        <ArrowUpRight
          className="w-3 h-3 text-cinema-muted opacity-70 group-hover/link:opacity-100 group-hover/link:text-cinema-ink transition-colors duration-150"
          aria-hidden="true"
        />
      )}
    </Link>
  );
}

export default function Footer({ toolCount }: { toolCount?: number }) {
  const currentYear = new Date().getFullYear();
  const { t } = useLocale();

  const handleScrollTop = () => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <footer
      aria-label="MUXARO Site Footer"
      className="w-full border-t border-cinema-border bg-cinema text-cinema-ink"
    >
      <div className="max-w-[1150px] mx-auto px-5 sm:px-6 pt-14 pb-24 lg:pb-10">
        {/* 1. Split Mast Brand Statement + Companion App Rows (footer.design pattern) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 pb-12 border-b border-cinema-border">
          <div className="lg:col-span-6 space-y-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 rounded-lg text-cinema-ink hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              aria-label="MUXARO Home"
            >
              <MuxaroLogo size={24} />
              <span className="font-serif font-normal text-2xl tracking-[-0.03em]">
                Muxaro
              </span>
            </Link>

            <p className="max-w-md text-sm text-cinema-muted leading-[1.6]">
              {t.footerTagline} {t.footerPrivacyNote}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('muxaro:open-command'))}
                className="h-9 px-3.5 rounded-lg border border-cinema-border bg-cinema-elevated hover:border-line-hover text-xs font-medium text-cinema-ink inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Command className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Search</span>
                <kbd className="font-mono text-[10px] text-cinema-muted">⌘K</kbd>
              </button>

              <ThemeToggle showLabel minimal darkSurface />

              <button
                type="button"
                onClick={handleScrollTop}
                className="h-9 px-3.5 rounded-lg border border-cinema-border bg-cinema-elevated hover:border-line-hover text-xs font-medium text-cinema-muted hover:text-cinema-ink inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                aria-label="Scroll back to top"
              >
                <ArrowUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Top</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 lg:col-start-8 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between text-xs pb-2 border-b border-cinema-border">
              <span className="font-medium text-cinema-ink">{t.zeroUploadPill}</span>
              <span className="text-xs text-cinema-muted">
                Browse all tools free
              </span>
            </div>

            <div className="divide-y divide-cinema-border border-b border-cinema-border">
              <Link
                href="/downloads"
                className="group py-3 flex items-center justify-between gap-3 transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Laptop className="w-4 h-4 text-cinema-ink shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-cinema-ink">
                      Desktop app for Windows
                    </div>
                    <div className="text-xs text-cinema-muted">
                      Large video files and offline batch folders
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-cinema-muted group-hover:text-cinema-ink shrink-0" aria-hidden="true" />
              </Link>

              <Link
                href="/downloads"
                className="group py-3 flex items-center justify-between gap-3 transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Smartphone className="w-4 h-4 text-cinema-ink shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-cinema-ink">
                      Android companion app
                    </div>
                    <div className="text-xs text-cinema-muted">
                      Clean PDF, audio, and media tools on the go
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-cinema-muted group-hover:text-cinema-ink shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        {/* 2. Clean 3-Column Directory */}
        <div className="py-10 grid grid-cols-1 sm:grid-cols-3 gap-x-10 gap-y-8 border-b border-cinema-border">
          <nav aria-label="Creative and Media Studios">
            <h3 className="text-xs font-semibold text-cinema-ink mb-3.5">Studios</h3>
            <ul className="space-y-2">
              <li>
                <FooterDirectoryLink href="/ai">{t.navAi}</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/pdf">PDF Studio</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools?section=video">Video Studio</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools?section=audio">Audio Cleanup</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/image">Image Lab</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/all-tools" externalArrow>
                  All Tools directory
                </FooterDirectoryLink>
              </li>
            </ul>
          </nav>

          <nav aria-label="Popular Everyday Workflows">
            <h3 className="text-xs font-semibold text-cinema-ink mb-3.5">Popular</h3>
            <ul className="space-y-2">
              <li>
                <FooterDirectoryLink href="/tools/pdf/compress">Compress PDF</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/image/background-remove">
                  Remove Background
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/video-compressor">Shrink Video</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/pdf/pdf-to-excel">PDF to Excel</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/resume-builder">Resume Builder</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/data/json-studio">
                  Spreadsheets &amp; Data
                </FooterDirectoryLink>
              </li>
            </ul>
          </nav>

          <nav aria-label="Architecture and Documentation">
            <h3 className="text-xs font-semibold text-cinema-ink mb-3.5">Resources</h3>
            <ul className="space-y-2">
              <li>
                <FooterDirectoryLink href="/about">About MUXARO</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/docs/security" externalArrow>
                  How privacy works
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/docs">{t.navDocs}</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/settings">{t.navSettings}</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/alternatives">Alternatives</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/dev/http-client">Developer Tools</FooterDirectoryLink>
              </li>
            </ul>
          </nav>
        </div>

        {/* 3. Colophon & Legal Bar */}
        <div className="pt-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs text-cinema-muted">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="font-medium text-cinema-ink">© {currentYear} MUXARO</span>
            <span aria-hidden="true" className="hidden sm:inline-block w-px h-3 bg-cinema-border" />
            <span>
              Created by{' '}
              <Link
                href="/about"
                className="font-medium text-cinema-ink hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Subhransu Nayak
              </Link>
            </span>
            <FooterDirectoryLink
              href="https://subhransu-nayak-portfolio.vercel.app/"
              externalArrow
            >
              Portfolio
            </FooterDirectoryLink>
            <FooterDirectoryLink
              href="https://www.linkedin.com/in/subhransu-nayak-4b33383a7/"
              externalArrow
            >
              LinkedIn
            </FooterDirectoryLink>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <FooterDirectoryLink href="/recent">Recent</FooterDirectoryLink>
            <FooterDirectoryLink href="/favorites">Favorites</FooterDirectoryLink>
            <FooterDirectoryLink href="/downloads">{t.navDownloads}</FooterDirectoryLink>
            <FooterDirectoryLink href="/privacy">Privacy</FooterDirectoryLink>
            <FooterDirectoryLink href="/terms">Terms</FooterDirectoryLink>
            <FooterDirectoryLink href="/dmca">DMCA</FooterDirectoryLink>
          </div>
        </div>
      </div>
    </footer>
  );
}
