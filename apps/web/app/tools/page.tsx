import React from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, FileText, Film, Image as ImageIcon, Laptop, Music2, Sparkles, Table2 } from 'lucide-react';
import { constructMetadata, buildBreadcrumbsJsonLd } from '@/lib/seo';
import { ALL_STUDIO_TOOLS } from '@/lib/tools-catalog';
import ToolsCatalogGrid from '@/components/ToolsCatalogGrid';
import { RollText } from '@/components/motion/RollText';

export const metadata = constructMetadata({
  title: `${ALL_STUDIO_TOOLS.length} Video, PDF, Audio, Image & Utility Tools | MUXARO`,
  description: `All-in-one creator workstation featuring ${ALL_STUDIO_TOOLS.length} tools across Video, Audio, Image, Everyday Utilities, and browser-local PDF workflows with zero sign-up.`,
  path: '/tools',
  keywords: [
    'target size video compressor',
    'lossless video trimmer 60s split',
    'private browser pdf tools',
    'merge compress edit pdf locally',
    'ocr searchable pdf',
    'image compressor background remover',
  ],
});

const DISCOVERY_INTENTS = [
  { href: '/tools/video-editor', title: 'Video Studio', tag: 'Timeline, cut & 9:16 resize', icon: Film },
  { href: '/tools/pdf/compress', title: 'PDF Studio', tag: 'Compress, merge, edit & sign', icon: FileText },
  { href: '/tools/image', title: 'Photo Studio', tag: 'Cutout, resize & optimize', icon: ImageIcon },
  { href: '/tools/audio-editor', title: 'Audio Studio', tag: 'Trim, clean voice & export', icon: Music2 },
  { href: '/tools/data/csv-studio', title: 'Tables & CSV', tag: 'Inspect, clean & export sheets', icon: Table2 },
  { href: '/ai', title: 'Ask AI', tag: 'Summarize files & extract tables', icon: Sparkles },
] as const;

export default function ToolsIndexPage() {
  const breadcrumbJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Tools', path: '/tools' },
  ]);

  return (
    <div className="w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <section className="muxaro-hero-surface muxaro-native-hide-website border-b border-line">
        <div className="tools-directory-hero max-w-[1320px] mx-auto px-4 sm:px-8 lg:px-12 py-5 sm:py-9 space-y-4 sm:space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
            <div className="space-y-1 max-w-xl">
              <h1 className="font-serif font-normal text-2xl sm:text-[38px] leading-[1.1] text-content tracking-[-0.025em]">
                Tools
              </h1>
              <p className="text-xs sm:text-sm text-content-secondary">
                {ALL_STUDIO_TOOLS.length} browser tools for files, media, and documents.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/app"
                className="inline-flex min-h-10 sm:min-h-9 items-center gap-1.5 rounded-full bg-content px-4 text-xs font-semibold text-surface transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Laptop className="h-3.5 w-3.5" aria-hidden="true" />
                <RollText text="Open Studio app" />
              </Link>
              <Link
                href="/all-tools"
                className="group inline-flex min-h-10 sm:min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-xs font-medium text-content transition-colors hover:border-line-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <RollText text="A to Z index" />
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <p className="text-xs font-medium text-content-tertiary">
            Flagship studios &amp; starting points
          </p>
          <div className="tools-discovery-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8">
            {DISCOVERY_INTENTS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="tools-discovery-link flex items-center gap-3 min-h-[52px] group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-lg"
                >
                  <span className="w-8 h-8 rounded-lg border border-line bg-surface flex items-center justify-center shrink-0 text-content-secondary group-hover:text-brand transition-colors">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-content truncate group-hover:text-brand transition-colors">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-content-tertiary truncate">{item.tag}</div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-content-tertiary group-hover:text-brand group-hover:translate-x-0.5 transition-[color,transform] shrink-0" aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="tools-catalog muxaro-native-compact-tool max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-5 sm:py-7">
        <ToolsCatalogGrid />
      </section>
    </div>
  );
}
