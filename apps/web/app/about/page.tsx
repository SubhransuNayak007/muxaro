import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ShieldCheck,
  Laptop,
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
  title: 'About Muxaro — Private Everyday PDF, Video & Image Tools',
  description:
    'Learn how Muxaro runs PDF editing, video compression, audio cleanup, image cutouts, and document spreadsheets directly in your browser without ads or sign-ups.',
  path: '/about',
  keywords: [
    'about muxaro',
    'private browser file tools',
    'free pdf editor no upload',
    'private video compressor',
  ],
});

const ARCHITECTURE_PILLARS = [
  {
    icon: ShieldCheck,
    title: 'Files stay on your device',
    detail:
      'PDF editing, photo cutouts, audio cleanup, and everyday file tools run right inside your browser so your documents never leave your screen.',
  },
  {
    icon: Laptop,
    title: 'Web, Windows, and Android',
    detail:
      'Use any tool immediately in your browser, or install our free Windows and Android apps when working with extra-large videos or folders.',
  },
  {
    icon: Gauge,
    title: 'Fast without clutter',
    detail:
      'Pages load quickly with zero ad banners, popups, or upsell walls. Pick a file, adjust what you need, and save the finished result.',
  },
  {
    icon: Lock,
    title: 'No account required',
    detail:
      'Every core tool opens directly with zero sign-up, zero daily task caps, and keyboard shortcuts when you want to move faster.',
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

      <section className="muxaro-hero-surface border-b border-line">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-brand">
            <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>About Muxaro</span>
          </div>
          <h1 className="max-w-4xl text-4xl font-serif font-normal leading-[1.08] tracking-[-0.035em] text-content text-balance sm:text-5xl">
            Everyday file tools built for privacy and speed.
          </h1>
          <p className="text-sm sm:text-base text-content-secondary leading-relaxed max-w-2xl">
            Muxaro brings {ALL_STUDIO_TOOLS.length} free tools for PDFs, video compression, audio
            cleanup, background cutouts, spreadsheets, and everyday conversions into one calm
            workspace with zero ads or trackers.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/tools"
              className="h-9 px-4 rounded-full bg-brand hover:bg-brand-hover text-brand-fg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <span>Browse {ALL_STUDIO_TOOLS.length} tools</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/settings"
              className="h-9 px-4 rounded-full border border-line bg-surface hover:border-line-hover text-xs font-semibold text-content inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Sliders className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>Preferences</span>
            </Link>
            <Link
              href="/ai"
              className="h-9 px-4 rounded-full border border-line bg-surface hover:border-line-hover text-xs font-semibold text-content inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Sparkles className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>Ask AI</span>
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-10">
        {/* Core Principles */}
        <section aria-labelledby="about-pillars-heading" className="space-y-4">
          <h2
            id="about-pillars-heading"
            className="text-lg font-display font-semibold text-content tracking-[-0.02em]"
          >
            Why Muxaro works differently
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {ARCHITECTURE_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="rounded-2xl border border-line bg-surface p-5 space-y-2"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-brand/10 text-brand flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <h3 className="text-sm font-semibold text-content">{item.title}</h3>
                  </div>
                  <p className="text-xs text-content-secondary leading-relaxed">{item.detail}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Creator */}
        <section
          aria-labelledby="about-creator-heading"
          className="rounded-2xl border border-line bg-surface p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-brand">
                <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Creator &amp; Maintainer</span>
              </div>
              <h2
                id="about-creator-heading"
                className="text-lg font-display font-semibold text-content tracking-[-0.02em]"
              >
                Subhransu Nayak
              </h2>
              <p className="text-xs text-content-secondary leading-relaxed max-w-xl">
                Built and maintained as a free, privacy-first file suite across the web, Windows, and Android.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href="https://subhransu-nayak-portfolio.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-4 rounded-full bg-brand hover:bg-brand-hover text-brand-fg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Portfolio</span>
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </a>

              <a
                href="https://www.linkedin.com/in/subhransu-nayak-4b33383a7/"
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-4 rounded-full border border-line bg-main hover:border-line-hover text-xs font-semibold text-content inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span>LinkedIn</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-70 shrink-0" aria-hidden="true" />
              </a>

              <a
                href="https://github.com/SubhransuNayak007"
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-4 rounded-full border border-line bg-main hover:border-line-hover text-xs font-semibold text-content inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span>GitHub</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-70 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>

        {/* Transparency & Help Links */}
        <section
          aria-labelledby="about-links-heading"
          className="rounded-2xl border border-line bg-surface p-6 space-y-4"
        >
          <div>
            <h2
              id="about-links-heading"
              className="text-base font-display font-semibold text-content"
            >
              Guides, privacy &amp; downloads
            </h2>
            <p className="text-xs text-content-secondary mt-1">
              Read how privacy works, explore step-by-step help articles, or download the desktop and mobile apps.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { href: '/docs', label: 'Help & Guides' },
              { href: '/docs/security', label: 'How privacy works' },
              { href: '/privacy', label: 'Privacy policy' },
              { href: '/terms', label: 'Terms of service' },
              { href: '/dmca', label: 'Copyright / DMCA' },
              { href: '/alternatives', label: 'Comparisons' },
              { href: '/downloads', label: 'Desktop & Android' },
              { href: '/settings', label: 'Settings' },
            ].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="px-3.5 py-2.5 rounded-xl border border-line bg-main hover:border-line-hover text-xs font-medium text-content-secondary hover:text-content inline-flex items-center justify-between gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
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
