import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, ChevronRight, Laptop, Smartphone } from 'lucide-react';
import HomeWorkspace from '@/components/HomeWorkspace';
import HeroInteractiveStage from '@/components/HeroInteractiveStage';
import HeroWaveLines from '@/components/HeroWaveLines';
import HomeAppleShowcase from '@/components/HomeAppleShowcase';
import { HomeHeroCopy } from '@/components/HomeHeroHeader';
import { HomeFaqAccordion } from '@/components/HomeFaqAccordion';
import { RollText } from '@/components/motion/RollText';
import {
  constructMetadata,
  buildToolSoftwareAppJsonLd,
  buildHowToJsonLd,
  buildFaqJsonLd,
} from '@/lib/seo';
import { ALL_STUDIO_TOOLS } from '@/lib/tools-catalog';

export const metadata: Metadata = constructMetadata({
  title: `Muxaro — Free Private PDF, Video, Photo & Everyday File Tools`,
  description: `Shrink PDFs, trim videos, remove photo backgrounds, and convert files right in your browser. ${ALL_STUDIO_TOOLS.length} free tools with no sign-up and no ads.`,
  path: '/',
  keywords: [
    'muxaro',
    'muxaro tools',
    'free pdf compressor',
    'private pdf tools',
    'merge split sign pdf',
    'video compressor 10mb',
    'remove image background free',
    'pdf to excel converter',
  ],
});

const HOME_STEPS = [
  {
    name: 'Drop any file or pick a task',
    text: 'Drop a PDF, video, photo, audio clip, Word doc, or spreadsheet right onto the page.',
  },
  {
    name: 'Finish your edit right on your device',
    text: 'Your file is processed directly inside your browser without waiting for uploads.',
  },
  {
    name: 'Save or keep going',
    text: 'Download your finished file immediately, or send it straight into another tool.',
  },
];

const HOME_FAQS = [
  {
    question: 'Do I need an account or subscription to use Muxaro?',
    answer: `No. All ${ALL_STUDIO_TOOLS.length} tools are completely free with no sign-up, no watermarks, no daily limits, and no ads.`,
  },
  {
    question: 'Are my files uploaded to a server?',
    answer:
      'For PDF, photo, audio, and everyday file tools, your files stay right on your device and never leave your screen. Only features that clearly need the internet, like opening a web link, connect online.',
  },
  {
    question: 'Can I work with very large 4K videos or whole folders?',
    answer:
      'Yes. Standard videos and documents finish right in your browser, and for extra-large multi-gigabyte 4K clips or entire folders you can grab our free Windows or Android app.',
  },
  {
    question: 'Can I turn a PDF into Excel or ask questions about a document?',
    answer:
      'Yes. You can turn PDF tables into clean Excel spreadsheets right away, or use the built-in Assistant to summarize, clean up, and organize your documents effortlessly.',
  },
];

export default function HomePage() {
  const webAppJsonLd = buildToolSoftwareAppJsonLd({
    name: `Muxaro — ${ALL_STUDIO_TOOLS.length} Free Private File Tools`,
    description: `${ALL_STUDIO_TOOLS.length} free tools for PDFs, videos, photos, audio, and spreadsheets, processed directly on your device.`,
    path: '/',
    features: [
      `${ALL_STUDIO_TOOLS.length} free tools organized by everyday tasks`,
      'Private on-device processing for PDFs, photos, audio, and everyday files',
      'Built-in AI assistant and free desktop and mobile companions',
    ],
  });

  const howToJsonLd = buildHowToJsonLd({
    name: 'How to use Muxaro Tools',
    description: 'Paste a link, drop any file, or ask Muxaro AI in one calm workspace.',
    path: '/',
    steps: HOME_STEPS,
  });

  const faqJsonLd = buildFaqJsonLd(HOME_FAQS, {
    path: '/',
    name: 'Muxaro Tools Frequently Asked Questions',
  });

  return (
    <div className="w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webAppJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(howToJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      {/* Stage 1: Sunlit Atmospheric Clouds + NotYourCollege Editorial Frame + Studio */}
      <section className="home-hero-stage relative overflow-hidden">
        <div aria-hidden="true" className="muxaro-hero-sky">
          <picture>
            <source srcSet="/visuals/hero-clouds-canvas.webp" type="image/webp" />
            <img
              src="/visuals/hero-clouds-canvas.jpg"
              alt=""
              className="muxaro-cloud-drift"
            />
          </picture>
        </div>
        <HeroWaveLines />
        <div aria-hidden="true" className="muxaro-paper-grain" />

        <div className="relative z-10 max-w-[1150px] w-full mx-auto px-5 sm:px-6 space-y-6">
          <HomeHeroCopy />
          <div className="motion-fade-up motion-delay-260">
            <HomeWorkspace />
          </div>
        </div>

        <div className="relative z-10 max-w-[1060px] w-full mx-auto px-5 sm:px-6 mt-5 sm:mt-6 motion-fade-up motion-delay-340">
          <HeroInteractiveStage />
        </div>
      </section>

      {/* Stage 2 & 3: Everyday Workflows + Consumer Privacy Showcase */}
      <HomeAppleShowcase />

      {/* Stage 4A: Smooth Accordion FAQ Band */}
      <section
        className="w-full bg-main text-content border-t border-line py-16 sm:py-20"
        aria-labelledby="home-faq-heading"
      >
        <div className="max-w-[1150px] mx-auto px-5 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-4 space-y-4">
              <h2
                id="home-faq-heading"
                className="font-serif font-normal text-3xl sm:text-[42px] leading-[1.1] tracking-[-0.025em] text-content"
              >
                <span className="block">A few things</span>
                <span className="block text-content-secondary">to know.</span>
              </h2>
              <p className="text-sm text-content-secondary leading-[1.6] max-w-[32ch]">
                Clear answers about privacy, file sizes, and working offline.
              </p>
              <Link
                href="/docs"
                className="inline-flex items-center text-xs font-medium text-content underline underline-offset-4 decoration-line-hover hover:text-brand whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded pt-1"
              >
                <RollText text="Help & guides" />
              </Link>
            </div>

            <div className="lg:col-span-8">
              <HomeFaqAccordion items={HOME_FAQS} />
            </div>
          </div>
        </div>
      </section>

      {/* Stage 4B: Balanced Closing CTA & Companion Download Surface */}
      <section className="w-full bg-cinema text-cinema-ink border-t border-cinema-border py-16 sm:py-20">
        <div className="max-w-[1150px] mx-auto px-5 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-5">
              <h2 className="font-serif font-normal text-4xl sm:text-5xl leading-[1.06] tracking-[-0.03em] text-cinema-ink max-w-xl">
                Every tool, ready when you are.
              </h2>
              <p className="text-sm sm:text-[15px] text-cinema-muted leading-[1.6] max-w-[44ch]">
                Start directly in this browser tab or install our free desktop and mobile apps for oversized 4K clips and offline folders.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/tools/pdf/compress"
                  className="h-11 px-6 rounded-full bg-cinema-ink text-cinema hover:opacity-90 active:scale-[0.98] text-xs sm:text-sm font-semibold inline-flex items-center justify-center whitespace-nowrap transition-[opacity,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <RollText text="Try Compress PDF" />
                </Link>
                <Link
                  href="/downloads"
                  className="h-11 px-5 rounded-full border border-cinema-border bg-cinema-elevated hover:border-line-hover text-cinema-ink text-xs sm:text-sm font-medium inline-flex items-center justify-center whitespace-nowrap transition-[border-color,transform] duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <RollText text="Get Desktop & Android" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Link
                href="/downloads"
                className="group rounded-2xl border border-cinema-border bg-cinema-elevated hover:border-line-hover p-5 flex flex-col justify-between gap-4 transition-[border-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="w-9 h-9 rounded-xl border border-cinema-border bg-cinema flex items-center justify-center text-cinema-ink">
                    <Laptop className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-cinema-muted group-hover:text-cinema-ink transition-[transform,color] duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-cinema-ink">Desktop for Windows</h3>
                  <p className="text-xs text-cinema-muted leading-relaxed">
                    Fast, full-power processing for large 4K videos and entire offline folders on your PC.
                  </p>
                </div>
              </Link>

              <Link
                href="/downloads"
                className="group rounded-2xl border border-cinema-border bg-cinema-elevated hover:border-line-hover p-5 flex flex-col justify-between gap-4 transition-[border-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="w-9 h-9 rounded-xl border border-cinema-border bg-cinema flex items-center justify-center text-cinema-ink">
                    <Smartphone className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-cinema-muted group-hover:text-cinema-ink transition-[transform,color] duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-cinema-ink">Android companion</h3>
                  <p className="text-xs text-cinema-muted leading-relaxed">
                    Private on-device PDF, audio, and photo utilities ready offline on the go.
                  </p>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
