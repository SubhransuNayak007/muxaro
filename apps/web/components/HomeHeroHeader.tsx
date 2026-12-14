'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useLocale } from '@/components/LocaleContext';

export function HomeHeroCopy() {
  const { t, locale } = useLocale();

  return (
    <header className="home-hero-copy max-w-[780px] mx-auto text-center space-y-5">
      <h1 className="home-hero-heading text-content text-balance mx-auto">
        {locale === 'en' ? (
          <>
            <span className="block">Every file tool</span>
            <span className="block italic font-normal">built for your device.</span>
          </>
        ) : (
          <span>{t.heroTitle}</span>
        )}
      </h1>

      <p className="home-hero-subtitle text-[15px] sm:text-[17px] text-content-secondary leading-[1.5] max-w-[46ch] mx-auto text-pretty">
        PDF, video, photo, audio, and spreadsheet tools. Nothing leaves your device.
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
