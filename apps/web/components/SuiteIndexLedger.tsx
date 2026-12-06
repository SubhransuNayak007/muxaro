'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { useLocale } from '@/components/LocaleContext';
import {
  ALL_STUDIO_TOOLS,
  AUDIO_TOOLS_CATALOG,
  CREATOR_TOOLS_CATALOG,
  IMAGE_TOOLS_CATALOG,
  PDF_TOOLS_CATALOG,
  UTILITIES_TOOLS_CATALOG,
} from '@/lib/tools-catalog';

const SUITES = [
  {
    index: '01',
    name: 'Copilot',
    summary: 'Offline Excel & PDF workflows, Python, and local models.',
    meta: 'Web & Desktop',
    href: '/ai',
    cta: 'Open',
  },
  {
    index: '02',
    name: 'Video Studio',
    summary: '8K streams, 10 MB presets, timeline cuts.',
    meta: `${CREATOR_TOOLS_CATALOG.length} tools`,
    href: '/tools?section=video',
    cta: 'Browse',
  },
  {
    index: '03',
    name: 'PDF Studio',
    summary: 'Merge, compress, redact, and offline OCR.',
    meta: `${PDF_TOOLS_CATALOG.length} tools`,
    href: '/tools/pdf',
    cta: 'Browse',
  },
  {
    index: '04',
    name: 'Audio & Speech',
    summary: 'Waveform DAW, stems, EQ, and transcripts.',
    meta: `${AUDIO_TOOLS_CATALOG.length} studios`,
    href: '/tools?section=audio',
    cta: 'Browse',
  },
  {
    index: '05',
    name: 'Image Studio',
    summary: 'WebP/AVIF, cutouts, EXIF scrub, SVG.',
    meta: `${IMAGE_TOOLS_CATALOG.length} tools`,
    href: '/tools/image',
    cta: 'Browse',
  },
  {
    index: '06',
    name: 'Utilities & Dev',
    summary: 'JSON, CSV, JWT, ZIP, and workflows.',
    meta: `${UTILITIES_TOOLS_CATALOG.length} suites`,
    href: '/tools/utilities',
    cta: 'Browse',
  },
] as const;

export default function SuiteIndexLedger() {
  const { t } = useLocale();

  return (
    <section
      className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-line"
      aria-labelledby="suites-ledger-heading"
    >
      <div className="flex items-end justify-between gap-2 mb-5">
        <h2
          id="suites-ledger-heading"
          className="text-2xl sm:text-3xl font-display font-semibold text-content tracking-[-0.025em]"
        >
          {t.ledgerHeading}
        </h2>
        <span className="font-mono text-xs text-content-secondary tabular-nums">
          {ALL_STUDIO_TOOLS.length} tools
        </span>
      </div>

      <div className="border-t border-line divide-y divide-line">
        {SUITES.map((suite) => (
          <Link
            key={suite.index}
            href={suite.href}
            className="py-4 grid grid-cols-1 md:grid-cols-12 gap-1.5 md:gap-6 items-baseline group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-lg"
          >
            <div className="md:col-span-4 flex items-baseline gap-3">
              <span className="font-mono text-xs text-content-tertiary tabular-nums">
                {suite.index}
              </span>
              <span className="text-base font-semibold text-content group-hover:text-brand transition-colors">
                {suite.name}
              </span>
            </div>

            <p className="md:col-span-5 text-sm text-content-secondary">{suite.summary}</p>

            <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-4">
              <span className="font-mono text-xs text-content-secondary tabular-nums">
                {suite.meta}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand">
                <span>{suite.cta}</span>
                <ArrowUpRight
                  className="w-3.5 h-3.5 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
