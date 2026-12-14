import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight, Plus } from 'lucide-react';
import HomeWorkspace from '@/components/HomeWorkspace';
import HeroInteractiveStage from '@/components/HeroInteractiveStage';
import HomeAppleShowcase from '@/components/HomeAppleShowcase';
import { HomeHeroCopy } from '@/components/HomeHeroHeader';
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
      'For PDF, photo, audio, and everyday file tools, your files stay right on your device and never leave your screen. Only features that clearly need the internet, like opening a web link or using an optional online AI key, connect externally.',
  },
  {
    question: 'What if I have a large video (100 MB+ on mobile, 500 MB+ on desktop)?',
    answer:
      'Mobile browsers (Safari and 4–6 GB Android devices) cap tab memory more tightly than desktops, so transcoding over 100–200 MB in-tab can trigger out-of-memory limits (desktops handle up to ~500 MB). Muxaro checks device memory ahead of time and lets you switch to Safe Mode or our native Windows/Android companion.',
  },
  {
    question: 'Can I turn a PDF into Excel or ask questions about a document?',
    answer:
      'Yes. You can convert PDF tables into clean Excel spreadsheets right away, or use the built-in Assistant to summarize, clean up, and organize your files without any API key.',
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

      {/* Stage 1: Painterly Sky Canvas + Minimal Hero + Peeking Dark Studio Window */}
      <section className="home-hero-stage relative overflow-hidden">
        <div aria-hidden="true" className="muxaro-hero-sky">
          <picture>
            <source srcSet="/visuals/hero-clouds-canvas.webp" type="image/webp" />
            <img src="/visuals/hero-clouds-canvas.jpg" alt="" />
          </picture>
        </div>
        <div aria-hidden="true" className="muxaro-paper-grain" />

        <div className="relative z-10 max-w-[1100px] w-full mx-auto px-5 sm:px-6 space-y-6">
          <HomeHeroCopy />
          <HomeWorkspace />
        </div>

        <div className="relative z-10 max-w-[1060px] w-full mx-auto px-5 sm:px-6 mt-9 sm:mt-11">
          <HeroInteractiveStage />
        </div>
      </section>

      {/* Stage 2 & 3: Everyday Workflows + Verifiable On-Device Proof */}
      <HomeAppleShowcase />

      {/* Stage 4: Dark Editorial FAQ & Closing CTA Band (transitions smoothly into dark footer) */}
      <section
        className="w-full bg-cinema text-cinema-ink border-t border-cinema-border py-20 sm:py-28"
        aria-labelledby="home-faq-heading"
      >
        <div className="max-w-[1150px] mx-auto px-5 sm:px-6 space-y-20 sm:space-y-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-4 space-y-4">
              <p className="text-xs font-medium text-cinema-muted">Questions</p>
              <h2
                id="home-faq-heading"
                className="font-serif font-normal text-3xl sm:text-[42px] leading-[1.1] tracking-[-0.025em] text-cinema-ink"
              >
                <span className="block">A few things</span>
                <span className="block text-cinema-muted">to know.</span>
              </h2>
              <p className="text-sm text-cinema-muted leading-[1.6] max-w-[32ch]">
                Clear answers about privacy, file sizes, and working offline.
              </p>
              <Link
                href="/docs"
                className="inline-flex items-center gap-1 text-xs font-medium text-cinema-ink underline underline-offset-4 decoration-cinema-border hover:opacity-85 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded pt-1"
              >
                <span>Help &amp; guides</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="lg:col-span-8 border-t border-b border-cinema-border divide-y divide-cinema-border">
              {HOME_FAQS.map((item) => (
                <details key={item.question} className="group py-5">
                  <summary className="list-none cursor-pointer flex items-center justify-between gap-4 text-[15px] sm:text-base font-medium text-cinema-ink select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded py-1">
                    <span>{item.question}</span>
                    <Plus
                      className="w-4 h-4 text-cinema-muted shrink-0 transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="mt-3 text-sm text-cinema-muted leading-[1.65] max-w-[66ch]">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>

          <div className="pt-16 border-t border-cinema-border space-y-6">
            <h2 className="font-serif font-normal text-4xl sm:text-6xl leading-[1.06] tracking-[-0.03em] text-cinema-ink max-w-2xl">
              Every tool, ready when you are.
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/tools/pdf/compress"
                className="h-11 px-6 rounded-[11px] bg-surface text-content hover:opacity-90 text-xs sm:text-sm font-medium inline-flex items-center justify-center whitespace-nowrap transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span>Try Compress PDF</span>
              </Link>
              <Link
                href="/downloads"
                className="h-11 px-5 rounded-[11px] border border-cinema-border bg-cinema-elevated hover:border-line-hover text-cinema-ink text-xs sm:text-sm font-medium inline-flex items-center justify-center whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span>Get Desktop &amp; Android</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
