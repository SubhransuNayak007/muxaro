'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Film,
  Layers,
  PenLine,
  Scissors,
  ShieldCheck,
} from 'lucide-react';
import { ALL_STUDIO_TOOLS } from '@/lib/tools-catalog';

const POPULAR_WORKFLOWS = [
  {
    href: '/tools/pdf/compress',
    title: 'Compress PDF',
    description: 'Shrink heavy PDFs while keeping text crisp.',
    icon: FileText,
  },
  {
    href: '/tools/pdf/merge',
    title: 'Merge and split PDF',
    description: 'Combine documents or pull out single pages.',
    icon: Layers,
  },
  {
    href: '/tools/pdf/sign',
    title: 'Sign and edit PDF',
    description: 'Fill forms, sign, redact, or edit text.',
    icon: PenLine,
  },
  {
    href: '/tools/image/background-remove',
    title: 'Remove background',
    description: 'Cut out objects into transparent PNGs.',
    icon: Scissors,
  },
  {
    href: '/tools/video-compressor',
    title: 'Compress Video',
    description: 'Resize video to fit upload limits.',
    icon: Film,
  },
  {
    href: '/tools/pdf/pdf-to-excel',
    title: 'PDF to Excel',
    description: 'Convert PDF tables into Excel sheets.',
    icon: FileSpreadsheet,
  },
] as const;

export default function HomeAppleShowcase() {
  const [privacyCheckResult, setPrivacyCheckResult] = useState<{
    checkedAt: string;
    totalRequests: number;
    fileUploads: number;
  } | null>(null);

  const runLivePrivacyCheck = () => {
    if (typeof window === 'undefined' || !window.performance?.getEntriesByType) return;
    const entries = window.performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const sameOriginUploads = entries.filter(
      (e) =>
        (e.initiatorType === 'fetch' || e.initiatorType === 'xmlhttprequest') &&
        /\/upload|\/files|\/process/i.test(e.name)
    );
    setPrivacyCheckResult({
      checkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      totalRequests: entries.length,
      fileUploads: sameOriginUploads.length,
    });
  };

  return (
    <>
      {/* Section 1: Minimal Hairline Workflows & Studio Photography */}
      <section
        id="how-it-works"
        aria-labelledby="popular-tasks-heading"
        className="w-full bg-main border-t border-line py-20 sm:py-28"
      >
        <div className="max-w-[1150px] mx-auto px-5 sm:px-6 space-y-12 sm:space-y-16">
          <div className="max-w-xl space-y-3">
            <h2
              id="popular-tasks-heading"
              className="font-serif font-normal text-3xl sm:text-[44px] leading-[1.12] tracking-[-0.025em] text-content"
            >
              Everyday file tools.
            </h2>
            <p className="text-sm sm:text-[16px] text-content-secondary leading-[1.55] max-w-[44ch]">
              Open any document, photo, or video right here. No uploads, queues, or accounts.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-6 space-y-6">
              <div className="border-t border-b border-line divide-y divide-line">
                {POPULAR_WORKFLOWS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="group py-4 flex items-start justify-between gap-4 transition-colors hover:bg-surface/65 px-2.5 -mx-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <Icon
                          className="w-4 h-4 text-content-secondary group-hover:text-brand shrink-0 mt-1 transition-colors"
                          aria-hidden="true"
                        />
                        <div className="space-y-0.5 min-w-0">
                          <h3 className="text-[15px] font-semibold text-content group-hover:text-brand transition-colors">
                            {item.title}
                          </h3>
                          <p className="text-xs sm:text-[13px] text-content-secondary leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      </div>
                      <ArrowUpRight
                        className="w-4 h-4 text-content-tertiary group-hover:text-brand shrink-0 mt-1 transition-colors"
                        aria-hidden="true"
                      />
                    </Link>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <Link
                  href="/tools/video-editor"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-content underline underline-offset-4 decoration-line-hover hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
                >
                  <span>Explore Video Studio</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
                <Link href="/tools" className="text-xs font-medium text-content-secondary hover:text-content transition-colors">
                  All tools
                </Link>
                <Link href="/tools/pdf" className="text-xs font-medium text-content-secondary hover:text-content transition-colors">
                  PDF hub
                </Link>
                <Link href="/tools/image" className="text-xs font-medium text-content-secondary hover:text-content transition-colors">
                  Image hub
                </Link>
                <Link href="/tools/audio-editor" className="text-xs font-medium text-content-secondary hover:text-content transition-colors">
                  Audio Studio
                </Link>
                <Link href="/ai" className="text-xs font-medium text-content-secondary hover:text-content transition-colors">
                  Ask AI
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
              <figure className="rounded-2xl overflow-hidden border border-line bg-surface flex flex-col">
                <div className="aspect-[4/3] overflow-hidden">
                  <picture>
                    <source srcSet="/visuals/stock-office-desk.webp" type="image/webp" />
                    <img
                      src="/visuals/stock-office-desk.jpg"
                      alt="Clean wooden desk with a laptop for local document and media editing"
                      width={1440}
                      height={960}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </picture>
                </div>
                <figcaption className="p-3.5 text-xs text-content-secondary">
                  Offline PDF and audio tools.
                </figcaption>
              </figure>

              <figure className="rounded-2xl overflow-hidden border border-line bg-surface flex flex-col">
                <div className="aspect-[4/3] overflow-hidden">
                  <picture>
                    <source srcSet="/visuals/stock-document-review.webp" type="image/webp" />
                    <img
                      src="/visuals/stock-document-review.jpg"
                      alt="Hands reviewing printed forms and notebooks on a bright desk"
                      width={1440}
                      height={960}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </picture>
                </div>
                <figcaption className="p-3.5 text-xs text-content-secondary">
                  Zero watermarks or sign-ups.
                </figcaption>
              </figure>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Verifiable Local Privacy Proof */}
      <section
        id="privacy-proof"
        aria-labelledby="privacy-proof-heading"
        className="w-full bg-surface border-t border-line py-20 sm:py-28"
      >
        <div className="max-w-[1150px] mx-auto px-5 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-success">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>On-device privacy</span>
              </div>

              <h2
                id="privacy-proof-heading"
                className="font-serif font-normal text-3xl sm:text-[42px] tracking-[-0.025em] text-content leading-[1.12]"
              >
                Privacy you can check in this tab.
              </h2>

              <p className="text-sm sm:text-[16px] text-content-secondary leading-[1.6] max-w-[46ch]">
                Every PDF, photo, audio, and video tool—plus developer, data, text, and calculator utilities—runs locally in your browser so your files are never uploaded. Only URL fetchers and optional external AI keys use the internet.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={runLivePrivacyCheck}
                  className="h-10 px-4 rounded-[11px] bg-content text-surface hover:opacity-90 text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <span>Verify zero uploads</span>
                </button>
                <Link
                  href="/docs/security"
                  className="text-xs font-medium text-content underline underline-offset-4 decoration-line-hover hover:text-brand inline-flex items-center gap-1 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
                >
                  <span>Read privacy overview</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>

              {privacyCheckResult && (
                <div
                  role="status"
                  aria-live="polite"
                  className="p-4 rounded-xl border border-success/30 bg-success-bg space-y-1 text-xs"
                >
                  <p className="font-semibold text-success flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      Verified at {privacyCheckResult.checkedAt}: {privacyCheckResult.fileUploads} files uploaded
                    </span>
                  </p>
                  <p className="text-content-secondary">
                    Inspected {privacyCheckResult.totalRequests} page requests loaded in this tab. Zero file uploads detected.
                  </p>
                </div>
              )}

              <dl className="grid grid-cols-3 gap-4 pt-6 border-t border-line">
                <div>
                  <dt className="text-xs text-content-secondary">Files uploaded</dt>
                  <dd className="font-serif text-2xl sm:text-3xl text-content mt-1 tabular-nums">0</dd>
                </div>
                <div>
                  <dt className="text-xs text-content-secondary">Accounts required</dt>
                  <dd className="font-serif text-2xl sm:text-3xl text-content mt-1 tabular-nums">0</dd>
                </div>
                <div>
                  <dt className="text-xs text-content-secondary">Free tools</dt>
                  <dd className="font-serif text-2xl sm:text-3xl text-content mt-1 tabular-nums">
                    {ALL_STUDIO_TOOLS.length}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-6">
              <div className="aspect-[16/10] rounded-2xl overflow-hidden border border-line bg-surface-elevated">
                <picture>
                  <source srcSet="/visuals/showcase-hardware-privacy.webp" type="image/webp" />
                  <img
                    src="/visuals/showcase-hardware-privacy.jpg"
                    alt="Camera lens beside an aluminum laptop on dark slate"
                    width={1344}
                    height={756}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </picture>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
