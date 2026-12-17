'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUp, ArrowUpRight } from 'lucide-react';
import { MuxaroLogo } from '@/components/brand/MuxaroLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useLocale } from '@/components/LocaleContext';
import { RollText } from '@/components/motion/RollText';

function FooterDirectoryLink({
  href,
  children,
  externalArrow = false,
}: {
  href: string;
  children: string;
  externalArrow?: boolean;
}) {
  const isExternal = href.startsWith('http');
  return (
    <Link
      href={href}
      target={isExternal ? '_blank' : undefined}
      rel={isExternal ? 'noopener noreferrer' : undefined}
      className="group/link inline-flex items-center gap-1 py-0.5 text-[13px] text-cinema-muted hover:text-cinema-ink rounded transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <span className="relative after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[1px] after:w-full after:bg-cinema-ink after:origin-left after:scale-x-0 group-hover/link:after:scale-x-100 after:transition-transform after:duration-250 after:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:after:transition-none">
        <RollText text={children} />
      </span>
      {externalArrow && (
        <ArrowUpRight
          className="w-3 h-3 text-cinema-muted opacity-70 group-hover/link:opacity-100 group-hover/link:text-cinema-ink transition-[transform,opacity,color] duration-200 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5"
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
      <div className="max-w-[1150px] mx-auto px-5 sm:px-6 pt-14 pb-24 sm:pb-10">
        {/* 1. Editorial Consumer Closing Mast (matte cinema surface, zero glow) */}
        <div className="pb-10 border-b border-cinema-border flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="space-y-4 max-w-xl">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 rounded-lg text-cinema-ink hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              aria-label="MUXARO Home"
            >
              <MuxaroLogo size={22} />
              <span className="font-serif font-normal text-xl tracking-[-0.03em]">Muxaro</span>
            </Link>

            <h2 className="font-serif font-normal text-2xl sm:text-[34px] leading-[1.1] tracking-[-0.025em] text-cinema-ink">
              <span className="block">Everything runs fast where you are.</span>
              <span className="block text-cinema-muted">Thanks for creating with us.</span>
            </h2>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleScrollTop}
                className="group/top h-9 pl-4 pr-1.5 rounded-full border border-cinema-border bg-cinema-elevated hover:border-line-hover text-xs font-semibold text-cinema-ink inline-flex items-center gap-2 transition-[border-color,transform] duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                aria-label="Scroll back to top"
              >
                <RollText text="Back to top" />
                <span className="w-6 h-6 rounded-full bg-cinema-ink text-cinema inline-flex items-center justify-center transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/top:-translate-y-0.5">
                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>

              <ThemeToggle segmented darkSurface />
            </div>
          </div>

          <div className="lg:max-w-sm space-y-3.5">
            <div className="flex items-center justify-between gap-4 text-xs pb-2 border-b border-cinema-border">
              <span className="font-medium text-cinema-ink">{t.zeroUploadPill}</span>
              <span className="text-cinema-muted tabular-nums">
                {toolCount ? `${toolCount}+ free tools` : 'Free forever'}
              </span>
            </div>
            <p className="text-xs sm:text-[13px] text-cinema-muted leading-[1.6]">
              Your files finish smoothly right on your own computer or phone — zero cloud queues, zero sign-up walls, and zero watermarks.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/tools"
                className="group h-9 px-4 rounded-full bg-cinema-ink text-cinema hover:opacity-90 active:scale-[0.98] text-xs font-semibold inline-flex items-center gap-1.5 transition-[opacity,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <RollText text="Browse all tools" />
                <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </Link>
              <Link
                href="/downloads"
                className="h-9 px-4 rounded-full border border-cinema-border hover:border-line-hover text-xs font-medium text-cinema-muted hover:text-cinema-ink inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <RollText text="Desktop & Android" />
              </Link>
            </div>
          </div>
        </div>

        {/* 2. Calm 4-Column Consumer Directory with Pure-CSS Rolling Typography */}
        <div className="py-10 grid grid-cols-2 sm:grid-cols-4 gap-x-8 gap-y-8 border-b border-cinema-border">
          <nav aria-label="Create and Edit">
            <h3 className="text-xs font-semibold text-cinema-ink mb-3">Create &amp; Edit</h3>
            <ul className="space-y-1.5">
              <li>
                <FooterDirectoryLink href="/tools/video-editor">Video Studio</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/image/background-remove">
                  Remove Background
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/audio-editor">Audio &amp; Captions</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/video-compressor">Compress Video</FooterDirectoryLink>
              </li>
            </ul>
          </nav>

          <nav aria-label="PDF and Documents">
            <h3 className="text-xs font-semibold text-cinema-ink mb-3">PDF &amp; Docs</h3>
            <ul className="space-y-1.5">
              <li>
                <FooterDirectoryLink href="/tools/pdf/compress">Compress PDF</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/pdf/merge">Merge &amp; Split PDF</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/pdf/sign">Sign &amp; Edit PDF</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/pdf/pdf-to-excel">PDF to Excel</FooterDirectoryLink>
              </li>
            </ul>
          </nav>

          <nav aria-label="Apps and Help">
            <h3 className="text-xs font-semibold text-cinema-ink mb-3">Apps &amp; Help</h3>
            <ul className="space-y-1.5">
              <li>
                <FooterDirectoryLink href="/ai">{t.navAi}</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/downloads">Desktop &amp; Android</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/resume-builder">Resume Builder</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/docs">{t.navDocs}</FooterDirectoryLink>
              </li>
            </ul>
          </nav>

          <nav aria-label="Company and Privacy">
            <h3 className="text-xs font-semibold text-cinema-ink mb-3">Muxaro</h3>
            <ul className="space-y-1.5">
              <li>
                <FooterDirectoryLink href="/about">About Muxaro</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/docs/security" externalArrow>
                  How privacy works
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/recent">Recent activity</FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools" externalArrow>
                  All tools directory
                </FooterDirectoryLink>
              </li>
            </ul>
          </nav>
        </div>

        {/* 3. Subtle Horizon Line & Crisp Maker Colophon */}
        <div className="pt-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs text-cinema-muted">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="font-medium text-cinema-ink">© {currentYear} Muxaro</span>
            <span aria-hidden="true" className="hidden sm:inline-block w-px h-3 bg-cinema-border" />
            <span>
              Crafted by{' '}
              <Link
                href="https://subhransu-nayak.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-cinema-ink hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Subhransu Nayak
              </Link>
            </span>
            <FooterDirectoryLink href="https://subhransu-nayak.vercel.app/" externalArrow>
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
            <FooterDirectoryLink href="/favorites">Favorites</FooterDirectoryLink>
            <FooterDirectoryLink href="/privacy">Privacy</FooterDirectoryLink>
            <FooterDirectoryLink href="/terms">Terms</FooterDirectoryLink>
            <FooterDirectoryLink href="/dmca">DMCA</FooterDirectoryLink>
          </div>
        </div>
      </div>
    </footer>
  );
}
