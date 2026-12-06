import React from 'react';
import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import HomeWorkspace from '@/components/HomeWorkspace';

const HomeInteractiveBento = dynamic(() => import('@/components/HomeInteractiveBento'));
import {
  LocalArchitectureBand,
  LiveWorkspaceStrip,
  StudioCraftShowcases,
} from '@/components/HomeWorkbenchSections';
import { HomeHeroCopy, HomeHeroSuitePills } from '@/components/HomeHeroHeader';
import {
  constructMetadata,
  buildToolSoftwareAppJsonLd,
  buildHowToJsonLd,
  buildFaqJsonLd,
} from '@/lib/seo';
import { ALL_STUDIO_TOOLS } from '@/lib/tools-catalog';

export const metadata: Metadata = constructMetadata({
  title: `Muxaro Tools — ${ALL_STUDIO_TOOLS.length} Free Browser PDF, Video, Image & Dev Tools`,
  description:
    `Run ${ALL_STUDIO_TOOLS.length} free browser-local tools on Muxaro Tools: PDF editor & compression, video/audio studio, AI background remover, developer tools, and offline Copilot with zero ads.`,
  path: '/',
  keywords: [
    'muxaro',
    'muxaro tools',
    'muxaro studio',
    'free online browser tools',
    'private browser pdf tools',
    'local ai assistant webgpu',
    '8k video downloader',
    'discord 10mb video compressor',
    'lossless video trimmer browser',
    'ocr searchable pdf',
  ],
});

const HOME_STEPS = [
  {
    name: 'Paste a URL, prompt, or drop any file',
    text: 'Enter a media link up to 8K, ask Muxaro AI, or drop PDF, MP4, MP3, PNG, JSON, CSV, or ZIP files.',
  },
  {
    name: 'Run locally in browser memory',
    text: 'PDF, Image, Audio, Text, Archive, Pyodide Python, and Tier-1 Video tools run with zero server uploads.',
  },
  {
    name: 'Save or chain outputs',
    text: 'Download results directly or pass outputs across Copilot, PDF Reader, and Batch Workflows.',
  },
];

const HOME_FAQS = [
  {
    question: 'What is Muxaro Tools and how many tools are included?',
    answer: `Muxaro Tools is an ad-free, local-first browser workbench featuring ${ALL_STUDIO_TOOLS.length} tools across PDF editing, media compression, audio DAW, image optimization, developer/data utilities, calculators, and Copilot.`,
  },
  {
    question: 'Which Muxaro tools run 100% offline in browser memory?',
    answer:
      'All PDF Studio engines, Image Studio, Audio DAW, Dev/Data/Design/Calculator tools, and Pyodide Python run completely offline via WebAssembly. Remote URL stream fetching and optional BYO API AI keys make external requests only when invoked.',
  },
  {
    question: 'What are the browser memory limits and desktop companion benefits?',
    answer:
      'Browser tabs cap WebAssembly heaps around 2 GB RAM and cold-cache large engines (like FFmpeg.wasm or WebGPU models) on first use. For files over 500 MB or native speed, install the optional Windows x64 or Android builds.',
  },
  {
    question: 'How does Muxaro Copilot work with or without API keys?',
    answer:
      'Copilot converts PDF to Excel, creates .xlsx sheets, plans multi-phase PDF edits, and executes Python offline with zero API keys. You can also connect Ollama/LM Studio locally or bring your own Gemini, OpenAI, Anthropic, OpenRouter, or Groq key.',
  },
];

export default function HomePage() {
  const webAppJsonLd = buildToolSoftwareAppJsonLd({
    name: `Muxaro Tools — ${ALL_STUDIO_TOOLS.length} Local-First PDF, Media & Copilot Studios`,
    description:
      `${ALL_STUDIO_TOOLS.length} local-first PDF, video, audio, image, developer, data, and utility tools paired with MUXARO Copilot.`,
    path: '/',
    features: [
      `${ALL_STUDIO_TOOLS.length} tools organized across unified studios`,
      '100% Offline WebAssembly engines for PDF, Image, Audio, and Dev suites',
      'Offline-first Copilot for Excel, multi-phase PDF workflows, Pyodide sandbox, and API/local models',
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

      {/* Calm iOS Minimalist Hero + Liquid Glass Instrument */}
      <section className="w-full pt-10 pb-10 sm:pt-16 sm:pb-12 muxaro-glass-stage">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
          <HomeHeroCopy />

          <div className="max-w-3xl mx-auto">
            <div className="mac-glass-box rounded-[26px] p-1.5 sm:p-2">
              <div className="rounded-[20px] border border-black/[0.08] dark:border-white/[0.08] bg-[#FCF9F2] dark:bg-[#11131B] p-3.5 sm:p-5">
                <HomeWorkspace />
              </div>
            </div>
          </div>

          <HomeHeroSuitePills />
        </div>
      </section>

      {/* Conditional Live Pinned & Recent Session Strip (hidden until real user usage) */}
      <LiveWorkspaceStrip />

      {/* Flagship Five-Engine Bento Showcase */}
      <StudioCraftShowcases />

      {/* Interactive Card-Driven Playgrounds & Tabbed Studio Matrix (Zero Text Slop) */}
      <HomeInteractiveBento />

      {/* Privacy, Browser Memory Limit & Companion App Advantage */}
      <LocalArchitectureBand />

      {/* Compact Structured FAQ */}
      <section
        className="muxaro-cv-section max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 border-t border-line space-y-4"
        aria-labelledby="home-faq-heading"
      >
        <div className="flex items-baseline justify-between gap-4">
          <h2
            id="home-faq-heading"
            className="text-lg font-display font-medium text-content tracking-[-0.02em]"
          >
            Quick Answers
          </h2>
          <Link href="/docs" className="text-xs font-semibold text-brand hover:underline">
            Docs ↗
          </Link>
        </div>
        <div className="ios-glass-card rounded-[20px] divide-y divide-line overflow-hidden">
          {HOME_FAQS.map((item) => (
            <details key={item.question} className="group px-5 py-3.5">
              <summary className="flex items-center justify-between gap-4 cursor-pointer list-none text-xs sm:text-sm font-semibold text-content select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
                <span>{item.question}</span>
                <ChevronDown
                  className="w-4 h-4 text-content-tertiary shrink-0 transition-transform duration-200 group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <p className="mt-2 text-xs text-content-secondary leading-relaxed max-w-3xl">
                {item.answer}
              </p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
