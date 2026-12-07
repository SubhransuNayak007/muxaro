import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ShieldCheck,
  Cpu,
  Gauge,
  Layers,
  Sparkles,
  ArrowUpRight,
  Lock,
  Sliders,
  Globe,
  UserCheck,
} from 'lucide-react';
import { ALL_STUDIO_TOOLS } from '@/lib/tools-catalog';
import { constructMetadata, buildBreadcrumbsJsonLd } from '@/lib/seo';

export const metadata: Metadata = constructMetadata({
  title: 'About MUXARO — Local-First Browser Media, PDF & AI Workbench',
  description:
    'Learn how MUXARO runs PDF engineering, video/audio processing, image utilities, developer sandboxes, and Copilot locally inside your browser with zero ad clutter.',
  path: '/about',
  keywords: [
    'about muxaro',
    'local first browser workbench',
    'webassembly pdf editor architecture',
    'private browser media tools',
    'muxaro copilot privacy',
  ],
});

const ARCHITECTURE_PILLARS = [
  {
    icon: ShieldCheck,
    title: 'Zero-upload execution',
    detail:
      'PDF manipulation, image optimization, audio editing, archive handling, and code utilities execute directly inside browser WebAssembly memory—your files stay on your device.',
  },
  {
    icon: Cpu,
    title: 'WebAssembly & WebGPU engines',
    detail:
      'Built on open client runtimes including FFmpeg.wasm, PDF.js, Pyodide Python, and optional WebGPU/Ollama AI routing with bring-your-own-key support.',
  },
  {
    icon: Gauge,
    title: 'Built for 120fps responsiveness',
    detail:
      'Choose Off (solid maximum battery), Frost (hardware CSS), or full WebGL2 Liquid Glass in Settings with independent intensity sliders.',
  },
  {
    icon: Lock,
    title: 'No accounts or ad clutter',
    detail:
      'Every core tool opens directly in your tab with zero popups, no mandatory sign-up wall, and keyboard-first ⌘K quick navigation.',
  },
] as const;

export default function AboutPage() {
  const breadcrumbsJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'About', path: '/about' },
  ]);

  return (
    <div className="min-h-screen bg-main">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsJsonLd) }}
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
        {/* Hero Header */}
        <header className="space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-brand">
            <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>About MUXARO</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-[-0.03em] text-content">
            A calm, local-first studio workbench for everyday files.
          </h1>
          <p className="text-sm sm:text-base text-content-secondary leading-relaxed max-w-2xl">
            MUXARO brings {ALL_STUDIO_TOOLS.length} specialized browser utilities—spanning PDF
            engineering, video compression and trimming, audio editing, image conversion,
            developer tools, and an offline-capable AI Copilot—into a single fast workspace
            without trackers or ad clutter.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/tools"
              className="h-9 px-4 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <span>Browse {ALL_STUDIO_TOOLS.length} tools</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/settings"
              className="ios-glass-pill h-9 px-4 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Sliders className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>Glass &amp; speed settings</span>
            </Link>
            <Link
              href="/ai"
              className="ios-glass-pill h-9 px-4 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Sparkles className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>Open Copilot</span>
            </Link>
          </div>
        </header>

        {/* Architecture Pillars */}
        <section aria-labelledby="about-pillars-heading" className="space-y-4">
          <h2
            id="about-pillars-heading"
            className="text-lg font-display font-semibold text-content tracking-[-0.02em]"
          >
            How the workbench is engineered
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {ARCHITECTURE_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="ios-glass-card rounded-[20px] p-5 space-y-2"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-brand/10 text-brand flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <h3 className="text-sm font-bold text-content">{item.title}</h3>
                  </div>
                  <p className="text-xs text-content-secondary leading-relaxed">{item.detail}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Creator & Maintainership */}
        <section
          aria-labelledby="about-creator-heading"
          className="ios-glass-card rounded-[22px] p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-brand">
                <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Creator &amp; Lead Engineer</span>
              </div>
              <h2
                id="about-creator-heading"
                className="text-lg font-display font-semibold text-content tracking-[-0.02em]"
              >
                Subhransu Nayak
              </h2>
              <p className="text-xs text-content-secondary leading-relaxed max-w-xl">
                Designed, architected, and maintained as an open, zero-upload utility suite across
                Web Assembly, Windows Desktop, and Android.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href="https://subhransu-nayak-portfolio.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-4 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Portfolio</span>
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </a>

              <a
                href="https://www.linkedin.com/in/subhransu-nayak-4b33383a7/"
                target="_blank"
                rel="noopener noreferrer"
                className="ios-glass-pill h-9 px-4 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="w-3.5 h-3.5 text-brand shrink-0"
                  aria-hidden="true"
                >
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
                </svg>
                <span>LinkedIn</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-70 shrink-0" aria-hidden="true" />
              </a>

              <a
                href="https://github.com/SubhransuNayak007"
                target="_blank"
                rel="noopener noreferrer"
                className="ios-glass-pill h-9 px-4 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span>GitHub</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-70 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>

        {/* Transparency & Governance Links */}
        <section
          aria-labelledby="about-links-heading"
          className="ios-glass-card rounded-[22px] p-6 space-y-4"
        >
          <div>
            <h2
              id="about-links-heading"
              className="text-base font-display font-semibold text-content"
            >
              Documentation, privacy &amp; security
            </h2>
            <p className="text-xs text-content-secondary mt-1">
              Inspect how ephemeral remote stream workers operate alongside our offline browser
              engines and legal policies.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { href: '/docs', label: 'Documentation' },
              { href: '/docs/security', label: 'Security model' },
              { href: '/privacy', label: 'Privacy policy' },
              { href: '/terms', label: 'Terms of service' },
              { href: '/dmca', label: 'Copyright / DMCA' },
              { href: '/alternatives', label: 'Comparisons' },
              { href: '/downloads', label: 'Desktop & APK' },
              { href: '/settings', label: 'Preferences' },
            ].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="ios-glass-pill px-3.5 py-2.5 rounded-xl text-xs font-medium text-content-secondary hover:text-content inline-flex items-center justify-between gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span className="truncate">{link.label}</span>
                <ArrowUpRight className="w-3 h-3 shrink-0 opacity-60" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
