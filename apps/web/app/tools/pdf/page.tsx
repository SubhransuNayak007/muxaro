import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck, History } from 'lucide-react';
import { constructMetadata, buildBreadcrumbsJsonLd } from '@/lib/seo';
import { PDF_EXTRA_CATALOG, PDF_TOOLS_CATALOG } from '@/lib/tools-catalog';
import ToolsCatalogGrid from '@/components/ToolsCatalogGrid';
import { RollText } from '@/components/motion/RollText';

const TOTAL_PDF = PDF_TOOLS_CATALOG.length + PDF_EXTRA_CATALOG.length;

export const metadata = constructMetadata({
  title: `${TOTAL_PDF} Private Browser PDF Tools | MUXARO`,
  description:
    'Process PDFs 100% locally in your browser with zero server uploads: merge, split, compress, edit, sign, OCR searchable PDF, make fillable forms, protect, and compare.',
  path: '/tools/pdf',
  keywords: [
    'private pdf tools',
    'browser pdf editor',
    'merge pdf locally',
    'compress pdf without upload',
    'ocr searchable pdf',
    'make fillable pdf',
  ],
});

export default function PdfStudioIndexPage() {
  const breadcrumbJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Tools', path: '/tools' },
    { name: 'PDF Studio', path: '/tools/pdf' },
  ]);

  return (
    <div className="w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <section className="muxaro-hero-surface muxaro-native-hide-website border-b border-line">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/tools"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>All tools</span>
            </Link>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-bg border border-success/25 text-xs font-medium text-success">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>0 bytes uploaded</span>
              </span>
              <Link
                href="/tools/pdf/recent"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-line bg-surface text-xs font-medium text-content hover:border-line-hover transition-colors"
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                <span>History</span>
              </Link>
            </div>
          </div>

          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-3xl sm:text-[42px] font-serif font-normal text-content tracking-[-0.025em] leading-[1.1]">
              PDF Studio
            </h1>
            <p className="text-sm text-content-secondary">
              {TOTAL_PDF} free PDF tools that run privately on your device, with nothing uploaded.
            </p>
          </div>
        </div>
      </section>

      <section className="muxaro-native-compact-tool max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <ToolsCatalogGrid initialSection="pdf" />
      </section>
    </div>
  );
}
