'use client';

import React, { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { ArrowUp, ArrowUpRight, Command } from 'lucide-react';
import { MuxaroLogo } from '@/components/brand/MuxaroLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useLocale } from '@/components/LocaleContext';

interface LocalSiliconSpecs {
  wasm: string;
  gpu: string;
  cores: string;
  storage: string;
}

const DEFAULT_SPECS: LocalSiliconSpecs = {
  wasm: 'WebAssembly',
  gpu: 'Hardware Canvas',
  cores: 'Local Silicon',
  storage: 'Browser Memory',
};

function FooterDirectoryLink({
  href,
  children,
  externalArrow = false,
  spotlightDim = false,
}: {
  href: string;
  children: React.ReactNode;
  externalArrow?: boolean;
  spotlightDim?: boolean;
}) {
  const isExternal = href.startsWith('http');
  return (
    <Link
      href={href}
      target={isExternal ? '_blank' : undefined}
      rel={isExternal ? 'noopener noreferrer' : undefined}
      className={`group/link inline-flex items-center gap-1 py-0.5 text-[13px] text-content-secondary hover:text-content rounded transition-[color,opacity,transform] duration-200 ease-out hover:translate-x-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
        spotlightDim ? 'group-hover/col:opacity-45 hover:!opacity-100' : ''
      }`}
    >
      <span className="relative after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[1px] after:w-full after:bg-content after:origin-left after:scale-x-0 group-hover/link:after:scale-x-100 after:transition-transform after:duration-200 after:ease-out">
        {children}
      </span>
      {externalArrow && (
        <ArrowUpRight
          className="w-3 h-3 text-content-tertiary opacity-70 group-hover/link:opacity-100 group-hover/link:text-brand group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5 transition-[transform,color,opacity] duration-200 ease-out"
          aria-hidden="true"
        />
      )}
    </Link>
  );
}

export default function Footer({ toolCount }: { toolCount?: number }) {
  const currentYear = new Date().getFullYear();
  const { t } = useLocale();
  const rawUid = useId().replace(/:/g, '');
  const spotGradId = `mx-spot-grad-${rawUid}`;
  const spotMaskId = `mx-spot-mask-${rawUid}`;

  const [specs, setSpecs] = useState<LocalSiliconSpecs>(DEFAULT_SPECS);
  const [edgeX, setEdgeX] = useState<number>(50);
  const [edgeActive, setEdgeActive] = useState<boolean>(false);
  const [wordHover, setWordHover] = useState<boolean>(false);
  const [wordPoint, setWordPoint] = useState<{ x: number; y: number }>({ x: 600, y: 95 });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nav = navigator as Navigator & { gpu?: unknown };
    const wasmReady = typeof WebAssembly === 'object';
    const gpuReady = 'gpu' in nav && Boolean(nav.gpu);
    const coresCount =
      typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 0;
    const hasOpfs = typeof navigator.storage?.getDirectory === 'function';

    setSpecs({
      wasm: wasmReady ? 'WebAssembly Active' : 'Native JS',
      gpu: gpuReady ? 'WebGPU + WebGL2' : 'Hardware Canvas',
      cores: coresCount > 0 ? `${coresCount} Logical Cores` : 'Multi-Thread',
      storage: hasOpfs ? 'OPFS Sandbox' : 'Local Memory',
    });
  }, []);

  const handleScrollTop = () => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <footer
      aria-label="MUXARO Site Footer"
      onPointerEnter={() => setEdgeActive(true)}
      onPointerLeave={() => setEdgeActive(false)}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width > 0) {
          setEdgeX(Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100)));
        }
      }}
      className="relative w-full mt-24 border-t border-line bg-surface text-content overflow-x-clip"
    >
      {/* Knife-sharp 1px optical horizon beam across top edge */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 inset-x-0 h-[1px] transition-opacity duration-300 ${
          edgeActive ? 'opacity-100' : 'opacity-40'
        }`}
        style={{
          background: `radial-gradient(280px circle at ${edgeX}% 0%, var(--muxaro-accent), transparent 80%)`,
        }}
      />

      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-16 pb-8">
        {/* 1. Editorial Statement + Quiet Hardware Spec Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 pb-14 border-b border-line">
          <div className="lg:col-span-6 space-y-5">
            <Link
              href="/"
              className="group/brand inline-flex items-center gap-2.5 rounded-lg text-content hover:text-brand transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              aria-label="MUXARO Home"
            >
              <MuxaroLogo
                size={22}
                className="transition-transform duration-200 ease-out group-hover/brand:scale-105"
              />
              <span className="font-display font-semibold text-base tracking-[-0.03em]">
                MUXARO
              </span>
            </Link>

            <h2 className="font-display text-[28px] sm:text-[36px] leading-[1.1] font-semibold tracking-[-0.035em] text-content max-w-md">
              Your files belong on your silicon.
            </h2>

            <p className="text-[14px] text-content-secondary leading-[1.6] max-w-md">
              {t.footerTagline} Craftsmanship means finishing the unseen parts too—so every
              render, parse, and AI rewrite executes locally inside your own memory with zero
              trackers.
            </p>

            {/* Uniform Machined Control Bar — Identical Height, Tactile Lift */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('muxaro:open-command'))}
                className="group/cmd h-8 px-3.5 rounded-full border border-line bg-main hover:bg-surface-elevated hover:border-line-hover hover:-translate-y-0.5 active:translate-y-0 text-xs font-medium text-content inline-flex items-center gap-2 transition-[transform,border-color,background-color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Command
                  className="w-3.5 h-3.5 text-brand shrink-0 transition-transform duration-200 group-hover/cmd:rotate-12"
                  aria-hidden="true"
                />
                <span>Search</span>
                <kbd className="font-mono text-[10px] text-content-tertiary">⌘K</kbd>
              </button>

              <ThemeToggle showLabel minimal />

              <button
                type="button"
                onClick={handleScrollTop}
                className="group/top h-8 px-3.5 rounded-full border border-line bg-main hover:bg-surface-elevated hover:border-line-hover hover:-translate-y-0.5 active:translate-y-0 text-xs font-medium text-content-secondary hover:text-content inline-flex items-center gap-1.5 transition-[transform,border-color,background-color,color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                aria-label="Scroll back to top"
              >
                <ArrowUp
                  className="w-3.5 h-3.5 shrink-0 transition-transform duration-150 group-hover/top:-translate-y-0.5"
                  aria-hidden="true"
                />
                <span>Top</span>
              </button>
            </div>
          </div>

          {/* Right: Quiet Typographic Spec Ledger — Precision Hairline Readouts */}
          <div className="lg:col-span-5 lg:col-start-8 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-content">{t.zeroUploadPill}</span>
                <span className="font-mono text-[11px] text-content-tertiary tabular-nums">
                  {toolCount ? `${toolCount} Local Tools` : 'Local Suite'}
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-x-8 gap-y-4">
                <div className="pt-3 border-t border-line hover:border-brand/60 transition-colors duration-200">
                  <dt className="text-[11px] text-content-tertiary">Runtime</dt>
                  <dd className="mt-0.5 font-mono text-xs font-medium text-content">
                    {specs.wasm}
                  </dd>
                </div>
                <div className="pt-3 border-t border-line hover:border-brand/60 transition-colors duration-200">
                  <dt className="text-[11px] text-content-tertiary">Compute</dt>
                  <dd className="mt-0.5 font-mono text-xs font-medium text-content">
                    {specs.gpu}
                  </dd>
                </div>
                <div className="pt-3 border-t border-line hover:border-brand/60 transition-colors duration-200">
                  <dt className="text-[11px] text-content-tertiary">Hardware</dt>
                  <dd className="mt-0.5 font-mono text-xs font-medium text-content tabular-nums">
                    {specs.cores}
                  </dd>
                </div>
                <div className="pt-3 border-t border-line hover:border-success/60 transition-colors duration-200">
                  <dt className="text-[11px] text-content-tertiary">Boundary</dt>
                  <dd className="mt-0.5 font-mono text-xs font-medium text-success">
                    {specs.storage}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="pt-4 border-t border-line flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-content-tertiary">Native Apps</span>
              <div className="flex flex-wrap items-center gap-4">
                <FooterDirectoryLink href="https://github.com/SubhransuNayak007/muxaro/releases/latest">
                  Windows .exe
                </FooterDirectoryLink>
                <FooterDirectoryLink href="https://github.com/SubhransuNayak007/muxaro/releases/latest">
                  Android .apk
                </FooterDirectoryLink>
                <FooterDirectoryLink href="/downloads" externalArrow>
                  Releases
                </FooterDirectoryLink>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Clean 4-Column Directory with Column Spotlight Focus */}
        <div className="py-12 grid grid-cols-2 sm:grid-cols-4 gap-x-8 gap-y-10 border-b border-line">
          <nav aria-label="Creative and Media Studios" className="group/col">
            <h3 className="text-xs font-semibold text-content mb-4">Studios</h3>
            <ul className="space-y-2.5">
              <li>
                <FooterDirectoryLink href="/ai" spotlightDim>
                  {t.navAi}
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/pdf" spotlightDim>
                  PDF Studio
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools?section=video" spotlightDim>
                  Video Studio
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools?section=audio" spotlightDim>
                  Audio DAW
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/image" spotlightDim>
                  Image Lab
                </FooterDirectoryLink>
              </li>
            </ul>
          </nav>

          <nav aria-label="Career and Creator Tools" className="group/col">
            <h3 className="text-xs font-semibold text-content mb-4">Flagships</h3>
            <ul className="space-y-2.5">
              <li>
                <FooterDirectoryLink href="/tools/resume-builder" spotlightDim>
                  Resume Builder
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/ats-checker" spotlightDim>
                  Multi-ATS Checker
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/one-link" spotlightDim>
                  One-Link Bio Studio
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/social/social-image-maker" spotlightDim>
                  Social Cards
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/pdf/invoice" spotlightDim>
                  Invoice &amp; Quote
                </FooterDirectoryLink>
              </li>
            </ul>
          </nav>

          <nav aria-label="Engineering and Utilities" className="group/col">
            <h3 className="text-xs font-semibold text-content mb-4">Engineering</h3>
            <ul className="space-y-2.5">
              <li>
                <FooterDirectoryLink href="/tools/dev/http-client" spotlightDim>
                  Developer Suite
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/data/json-studio" spotlightDim>
                  JSON &amp; CSV Studio
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/design/color-tools" spotlightDim>
                  Design &amp; Color Math
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/tools/calculators/compound-interest" spotlightDim>
                  Scientific &amp; Finance
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/all-tools" externalArrow spotlightDim>
                  {toolCount ? `All ${toolCount} Tools` : 'All Tools'}
                </FooterDirectoryLink>
              </li>
            </ul>
          </nav>

          <nav aria-label="Architecture and Documentation" className="group/col">
            <h3 className="text-xs font-semibold text-content mb-4">MUXARO</h3>
            <ul className="space-y-2.5">
              <li>
                <FooterDirectoryLink href="/about" spotlightDim>
                  About MUXARO
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/docs/security" externalArrow spotlightDim>
                  Security &amp; Isolation
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/docs" spotlightDim>
                  {t.navDocs}
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/settings" spotlightDim>
                  {t.navSettings}
                </FooterDirectoryLink>
              </li>
              <li>
                <FooterDirectoryLink href="/alternatives" spotlightDim>
                  Alternatives
                </FooterDirectoryLink>
              </li>
            </ul>
          </nav>
        </div>

        {/* 3. Calm Legal & Creator Colophon */}
        <div className="pt-7 pb-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs text-content-tertiary">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="font-medium text-content">© {currentYear} MUXARO</span>
            <span aria-hidden="true" className="hidden sm:inline-block w-px h-3 bg-line" />
            <span>
              Created by{' '}
              <Link
                href="/about"
                className="font-medium text-content hover:text-brand transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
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

        {/* 4. Sculptural Vector Monogram Stage — Zero Boxes, Precision Letterpress + Masked Light Reflection */}
        <div className="pt-4 select-none">
          <Link
            href="/"
            aria-label="MUXARO — Return to Studio Home"
            onPointerEnter={() => setWordHover(true)}
            onPointerLeave={() => setWordHover(false)}
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width > 0 && rect.height > 0) {
                setWordPoint({
                  x: Math.round(((e.clientX - rect.left) / rect.width) * 1200),
                  y: Math.round(((e.clientY - rect.top) / rect.height) * 185),
                });
              }
            }}
            className="group/sig block w-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <svg
              viewBox="0 0 1200 185"
              className="w-full h-auto block overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <radialGradient
                  id={spotGradId}
                  gradientUnits="userSpaceOnUse"
                  cx={wordPoint.x}
                  cy={wordPoint.y}
                  r="290"
                >
                  <stop offset="0%" stopColor="white" stopOpacity="1" />
                  <stop offset="52%" stopColor="white" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="white" stopOpacity="0" />
                </radialGradient>
                <mask id={spotMaskId}>
                  <rect x="0" y="0" width="1200" height="185" fill={`url(#${spotGradId})`} />
                </mask>
              </defs>

              {/* Base etched letterpress plane — calibrated architectural presence */}
              <g className="text-content">
                <text
                  x="600"
                  y="150"
                  textAnchor="middle"
                  className="font-display font-bold"
                  fontSize="188"
                  letterSpacing="-0.04em"
                  fill="currentColor"
                  fillOpacity="0.09"
                  stroke="currentColor"
                  strokeOpacity="0.22"
                  strokeWidth="1.25"
                >
                  MUXARO
                </text>
              </g>

              {/* Specular light reflection strictly inside the vector contours under cursor */}
              <g
                mask={`url(#${spotMaskId})`}
                className={`transition-opacity duration-300 ease-out ${
                  wordHover ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <text
                  x="600"
                  y="150"
                  textAnchor="middle"
                  className="font-display font-bold"
                  fontSize="188"
                  letterSpacing="-0.04em"
                  fill="currentColor"
                  fillOpacity="0.92"
                  stroke="var(--muxaro-accent)"
                  strokeOpacity="0.95"
                  strokeWidth="1.8"
                >
                  MUXARO
                </text>
              </g>
            </svg>
          </Link>
        </div>
      </div>
    </footer>
  );
}
