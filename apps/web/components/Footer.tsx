'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUp,
  ArrowUpRight,
  Command,
  Cpu,
  HardDrive,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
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
  wasm: 'WebAssembly Engine',
  gpu: 'Hardware Accelerated',
  cores: 'Local Silicon',
  storage: 'Private Browser Memory',
};

export default function Footer({ toolCount }: { toolCount?: number }) {
  const currentYear = new Date().getFullYear();
  const { t } = useLocale();
  const [specs, setSpecs] = useState<LocalSiliconSpecs>(DEFAULT_SPECS);
  const [beamX, setBeamX] = useState<number>(50);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nav = navigator as Navigator & {
      gpu?: unknown;
      deviceMemory?: number;
    };
    const wasmReady = typeof WebAssembly === 'object';
    const gpuReady = 'gpu' in nav && Boolean(nav.gpu);
    const coresCount = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 0;
    const hasOpfs = typeof navigator.storage?.getDirectory === 'function';

    setSpecs({
      wasm: wasmReady ? 'WebAssembly Active' : 'Native JS Runtime',
      gpu: gpuReady ? 'WebGPU + WebGL2 Ready' : 'Hardware Canvas / WebGL',
      cores: coresCount > 0 ? `${coresCount} Logical Cores Local` : 'Local Multi-Thread',
      storage: hasOpfs ? 'Zero-Upload · OPFS Sandbox' : 'Zero-Upload · Local Memory',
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
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width > 0) {
          const pct = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
          setBeamX(Math.round(pct));
        }
      }}
      className="relative w-full mt-20 border-t border-line bg-surface text-content overflow-x-clip"
    >
      {/* Calibrated Optical Horizon Hairline — responds subtly to pointer position */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-[1px] opacity-80 transition-opacity duration-300"
        style={{
          background: `radial-gradient(280px circle at ${beamX}% 0%, var(--muxaro-accent), transparent 80%)`,
        }}
      />

      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-8 space-y-12">
        {/* SECTION 1: Philosophy Manifesto + Anodized "Back-of-Enclosure" Silicon Spec Plate */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left: Steve Jobs / Apple Hardware Craft Philosophy */}
          <div className="lg:col-span-7 space-y-5">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus group"
              aria-label="MUXARO Home"
            >
              <MuxaroLogo
                size={26}
                className="text-content transition-transform duration-200 group-hover:scale-105"
              />
              <span className="font-display font-semibold text-lg tracking-[-0.04em] text-content">
                MUXARO
              </span>
            </Link>

            <div className="space-y-2.5 max-w-xl">
              <h2 className="font-display text-2xl sm:text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] text-content">
                Your files belong on your silicon.
              </h2>
              <p className="text-sm text-content-secondary leading-relaxed">
                {t.footerTagline} Craftsmanship means finishing the unseen parts too—so every
                render, parse, and AI rewrite stays inside your own memory with zero trackers and
                zero noise.
              </p>
            </div>

            {/* Tactile Control Bar: Quick Jump, Theme Switch, Scroll Top */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('muxaro:open-command'))}
                className="ios-glass-pill h-9 px-3.5 rounded-full text-xs font-medium text-content inline-flex items-center gap-2 hover:border-line-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Command className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                <span>Command Search</span>
                <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-elevated border border-line text-content-secondary">
                  ⌘K
                </kbd>
              </button>

              <div className="inline-flex items-center gap-1.5 ios-glass-pill h-9 pl-3 pr-1 rounded-full">
                <span className="text-[11px] font-medium text-content-secondary">Appearance</span>
                <ThemeToggle className="!h-7 !w-7" />
              </div>

              <button
                type="button"
                onClick={handleScrollTop}
                className="ios-glass-pill h-9 px-3.5 rounded-full text-xs font-medium text-content-secondary hover:text-content inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                aria-label="Scroll back to top"
              >
                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back to top</span>
              </button>
            </div>
          </div>

          {/* Right: Etched Hardware Enclosure Spec Plate (Live Device Capabilities) */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-line bg-base/75 overflow-hidden shadow-sm">
              <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                  <span className="text-xs font-semibold text-content">{t.zeroUploadPill}</span>
                </div>
                <span className="font-mono text-[11px] text-content-tertiary tabular-nums">
                  {toolCount ? `${toolCount} Engines` : 'Local Suite'}
                </span>
              </div>

              <dl className="divide-y divide-line text-xs">
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-2 text-content-secondary">
                    <Cpu className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                    <span>Compute Runtime</span>
                  </dt>
                  <dd className="font-mono text-[11px] text-content font-medium text-right">
                    {specs.wasm}
                  </dd>
                </div>

                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-2 text-content-secondary">
                    <Sparkles className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                    <span>Graphics &amp; AI</span>
                  </dt>
                  <dd className="font-mono text-[11px] text-content font-medium text-right">
                    {specs.gpu}
                  </dd>
                </div>

                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-2 text-content-secondary">
                    <HardDrive className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                    <span>Execution Cores</span>
                  </dt>
                  <dd className="font-mono text-[11px] text-content font-medium text-right">
                    {specs.cores}
                  </dd>
                </div>

                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-2 text-content-secondary">
                    <Lock className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
                    <span>Data Boundary</span>
                  </dt>
                  <dd className="font-mono text-[11px] text-success font-medium text-right">
                    {specs.storage}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        {/* SECTION 2: Clean 4-Column Studio Index (Zero Clutter, Strict Route Fidelity) */}
        <div className="pt-8 border-t border-line grid grid-cols-2 sm:grid-cols-4 gap-8">
          <nav aria-label="Media and Document Studios">
            <h3 className="text-xs font-semibold text-content mb-3.5">Creative Studios</h3>
            <ul className="space-y-2.5 text-xs text-content-secondary">
              <li>
                <Link
                  href="/ai"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  {t.navAi}
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/pdf"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  PDF Studio
                </Link>
              </li>
              <li>
                <Link
                  href="/tools?section=video"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Video Studio
                </Link>
              </li>
              <li>
                <Link
                  href="/tools?section=audio"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Audio DAW
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/image"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Image Lab
                </Link>
              </li>
            </ul>
          </nav>

          <nav aria-label="Career and Creator Tools">
            <h3 className="text-xs font-semibold text-content mb-3.5">Career &amp; Creator</h3>
            <ul className="space-y-2.5 text-xs text-content-secondary">
              <li>
                <Link
                  href="/tools/resume-builder"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Resume Builder
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/ats-checker"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Multi-ATS Checker
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/one-link"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  One-Link Bio Studio
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/social/social-image-maker"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Social Cards &amp; Media
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/pdf/invoice"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Invoice &amp; Quote Maker
                </Link>
              </li>
            </ul>
          </nav>

          <nav aria-label="Engineering and Utilities">
            <h3 className="text-xs font-semibold text-content mb-3.5">Engineering &amp; Data</h3>
            <ul className="space-y-2.5 text-xs text-content-secondary">
              <li>
                <Link
                  href="/tools/dev/http-client"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Developer Suite
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/data/json-studio"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  JSON &amp; CSV Studio
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/design/color-tools"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Design &amp; Color Math
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/calculators/compound-interest"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Scientific &amp; Finance
                </Link>
              </li>
              <li>
                <Link
                  href="/all-tools"
                  className="font-medium text-content hover:text-brand transition-colors rounded inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <span>{toolCount ? `Explore ${toolCount} Tools` : 'All Tools Directory'}</span>
                  <ArrowUpRight className="w-3 h-3 text-content-tertiary" aria-hidden="true" />
                </Link>
              </li>
            </ul>
          </nav>

          <nav aria-label="Architecture and Workspace">
            <h3 className="text-xs font-semibold text-content mb-3.5">Architecture</h3>
            <ul className="space-y-2.5 text-xs text-content-secondary">
              <li>
                <Link
                  href="/about"
                  className="font-medium text-content hover:text-brand transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  About MUXARO
                </Link>
              </li>
              <li>
                <Link
                  href="/docs/security"
                  className="hover:text-content transition-colors rounded inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <span>Security &amp; Isolation</span>
                  <ArrowUpRight className="w-3 h-3 text-content-tertiary" aria-hidden="true" />
                </Link>
              </li>
              <li>
                <Link
                  href="/docs"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  {t.navDocs}
                </Link>
              </li>
              <li>
                <Link
                  href="/settings"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  {t.navSettings}
                </Link>
              </li>
              <li>
                <Link
                  href="/alternatives"
                  className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Alternatives
                </Link>
              </li>
            </ul>
          </nav>
        </div>

        {/* SECTION 3: Calm Legal & Library Colophon */}
        <div className="pt-6 border-t border-line flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs text-content-secondary">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="font-medium text-content">© {currentYear} MUXARO</span>
            <span aria-hidden="true" className="hidden sm:inline-block w-px h-3 bg-line" />
            <span className="text-content-tertiary">{t.footerPrivacyNote}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <Link
              href="/recent"
              className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Recent
            </Link>
            <Link
              href="/favorites"
              className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Favorites
            </Link>
            <Link
              href="/downloads"
              className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {t.navDownloads}
            </Link>
            <Link
              href="/privacy"
              className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Terms
            </Link>
            <Link
              href="/dmca"
              className="hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              DMCA
            </Link>
          </div>
        </div>

        {/* SECTION 4: Sculptural Architectural Finish — Precision Vernier Scale & Monogram Cutout */}
        <div
          aria-hidden="true"
          className="pt-4 select-none overflow-x-clip"
        >
          {/* Calibrated millimeter ticks mimicking anodized optical instruments */}
          <div className="flex items-end justify-between h-3 border-b border-line opacity-55">
            {Array.from({ length: 33 }).map((_, idx) => (
              <span
                key={idx}
                className={`w-px bg-content-tertiary ${idx % 8 === 0 ? 'h-3' : idx % 4 === 0 ? 'h-2' : 'h-1'}`}
              />
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between gap-4 opacity-[0.075] hover:opacity-[0.14] transition-opacity duration-300">
            <span className="font-display font-bold text-[clamp(2.5rem,9vw,6.25rem)] leading-[0.88] tracking-[-0.05em] text-content">
              MUXARO
            </span>
            <span className="hidden sm:inline-block font-mono text-[11px] text-content tracking-normal text-right leading-tight">
              Local Silicon Edition
              <br />
              Built for Speed &amp; Privacy
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
