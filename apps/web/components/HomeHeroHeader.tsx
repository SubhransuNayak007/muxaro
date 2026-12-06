'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { useLocale } from '@/components/LocaleContext';
import {
  DooAudioBarsIcon,
  DooFilmIcon,
  DooPdfIcon,
  DooSparkleIcon,
} from '@/components/icons/DooIcons';

export function HomeHeroCopy() {
  const { t } = useLocale();

  return (
    <div className="text-center max-w-2xl mx-auto space-y-3 mb-7">
      <h1 className="text-4xl sm:text-5xl lg:text-[3.35rem] font-display font-semibold text-content tracking-[-0.03em] leading-[1.04] break-words">
        {t.heroTitle}
      </h1>

      <p className="text-sm sm:text-[15px] text-content-secondary leading-relaxed max-w-lg mx-auto">
        {t.heroSubtitle}
      </p>
    </div>
  );
}

export function HomeHeroSuitePills() {
  const { t } = useLocale();

  return (
    <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 text-xs">
      <Link
        href="/ai"
        className="h-8 px-3.5 rounded-full bg-brand text-white font-medium inline-flex items-center gap-1.5 hover:bg-brand-hover transition-colors shadow-sm"
      >
        <DooSparkleIcon className="w-3.5 h-3.5 shrink-0" />
        <span>{t.navAi}</span>
      </Link>
      <Link
        href="/tools?section=video"
        className="ios-glass-pill h-8 px-3.5 rounded-full font-medium text-content inline-flex items-center gap-1.5"
      >
        <DooFilmIcon className="w-3.5 h-3.5 text-content-secondary shrink-0" />
        <span>Video</span>
      </Link>
      <Link
        href="/tools/pdf"
        className="ios-glass-pill h-8 px-3.5 rounded-full font-medium text-content inline-flex items-center gap-1.5"
      >
        <DooPdfIcon className="w-3.5 h-3.5 text-content-secondary shrink-0" />
        <span>PDF</span>
      </Link>
      <Link
        href="/tools?section=audio"
        className="ios-glass-pill h-8 px-3.5 rounded-full font-medium text-content inline-flex items-center gap-1.5"
      >
        <DooAudioBarsIcon className="w-3.5 h-3.5 text-content-secondary shrink-0" />
        <span>Audio</span>
      </Link>
      <Link
        href="/tools/image"
        className="ios-glass-pill h-8 px-3.5 rounded-full font-medium text-content inline-flex items-center gap-1.5"
      >
        <span>Images</span>
      </Link>
      <Link
        href="/tools/pdf/pdf-to-excel"
        className="ios-glass-pill h-8 px-3.5 rounded-full font-medium text-content inline-flex items-center gap-1.5"
      >
        <span>PDF to Excel</span>
      </Link>
      <Link
        href="/tools"
        className="ios-glass-pill h-8 px-3.5 rounded-full font-semibold text-brand inline-flex items-center gap-1"
      >
        <span>All tools</span>
        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

export function HomeQuickToolsHeader() {
  const { t } = useLocale();
  return (
    <div className="flex items-baseline justify-between gap-4 mb-5">
      <h2
        id="quick-tools-heading"
        className="text-xl sm:text-2xl font-display font-semibold text-content tracking-[-0.025em]"
      >
        {t.quickToolsHeading}
      </h2>
      <Link
        href="/tools"
        className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded shrink-0"
      >
        <span>{t.allToolsLabel}</span>
        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}
