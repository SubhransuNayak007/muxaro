'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useLocale } from '@/components/LocaleContext';

export function HomeHeroCopy() {
  const { t, locale } = useLocale();

  return (
    <header className="home-hero-copy max-w-[760px] mx-auto text-center space-y-3.5">
      <h1 className="home-hero-heading text-content text-balance mx-auto">
        {locale === 'en' ? (
          <>
            <span className="motion-mask-block">
              <span className="motion-reveal-block motion-stagger-1">Edit PDFs, videos, and photos.</span>
            </span>
            <span className="motion-mask-block">
              <span className="motion-reveal-block motion-stagger-2 font-serif font-normal tracking-[-0.025em] text-content-secondary">
                All in one place.
              </span>
            </span>
          </>
        ) : (
          <span className="motion-mask-block">
            <span className="motion-reveal-block motion-stagger-1">{t.heroTitle}</span>
          </span>
        )}
      </h1>

      <p className="motion-fade-up motion-delay-180 home-hero-subtitle text-[15px] sm:text-[16.5px] text-content-secondary leading-[1.55] max-w-[50ch] mx-auto text-pretty">
        Shrink files, clean up backgrounds, and convert formats in seconds — free, private, and ready with no sign-up.
      </p>
    </header>
  );
}

export function HomeQuickToolsHeader() {
  const { t } = useLocale();
  return (
    <div className="flex items-baseline justify-between gap-4 mb-5">
      <h2
        id="quick-tools-heading"
        className="text-xl sm:text-2xl font-serif font-normal text-content tracking-[-0.025em]"
      >
        {t.quickToolsHeading}
      </h2>
      <Link
        href="/tools"
        className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded shrink-0 whitespace-nowrap"
      >
        <span>{t.allToolsLabel}</span>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}
