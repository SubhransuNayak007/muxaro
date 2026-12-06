import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import {
  buildBreadcrumbsJsonLd,
  constructMetadata,
  getSiteUrl,
} from '@/lib/seo';
import { ALL_STUDIO_TOOLS, type StudioToolMeta } from '@/lib/tools-catalog';
import { ALTERNATIVE_LIST } from '@/lib/seo-alternatives';
import { ALL_DOCS } from '@/content';
import AllToolsDirectoryClient, {
  type DirectoryGroup,
  type DirectoryToolItem,
} from '@/components/AllToolsDirectoryClient';

const DOMAIN_ORDER: Array<{ id: string; title: string; subtitle: string }> = [
  { id: 'pdf', title: 'PDF & Document Studio', subtitle: 'Merge, compress, OCR, redact PII, fill forms, sign, impose, and generate documents in browser memory.' },
  { id: 'video', title: 'Video Studio & 8K Downloader', subtitle: 'Resolve multi-platform streams up to 8K, compress for Discord/WhatsApp, trim, edit, and add subtitles.' },
  { id: 'image', title: 'Image Studio & Effects', subtitle: 'Batch WebP/AVIF compress, format convert, remove backgrounds, trace SVG, palettes, conversion presets, and 40+ image effects.' },
  { id: 'audio', title: 'Audio DAW, Stems & Signals', subtitle: 'Waveform trimming, 10-band EQ, de-noise, stem splitting, Whisper STT, and Web Audio synthesis.' },
  { id: 'dev', title: 'Developer, Crypto & Network Tools', subtitle: 'AES-256-GCM, JWT sign/verify, CIDR subnets, cURL snippets, HTTP client, ASCII, Git, and Regex.' },
  { id: 'data', title: 'Data, CSV, JSON & YAML Studio', subtitle: 'RFC4180 CSV SQL query, JSONPath, TypeScript inference, YAML diff, statistics, and mock datasets.' },
  { id: 'design', title: 'Design, CSS, SVG & Mockups', subtitle: 'WCAG contrast, palettes, shadows, clamp math, CSS gradients, device mockups, and SVG waves.' },
  { id: 'text', title: 'Text, Markdown & Unicode Tools', subtitle: 'Markdown sanitizer, diffs, PII scrubber, case conversion, word stats, and 30+ Unicode styles.' },
  { id: 'calculators', title: 'Finance, Marketing, Math & Health Calculators', subtitle: 'Compound interest, VAT, CAGR, scientific parser, date duration, working days, and BMI calculators.' },
  { id: 'social', title: 'Social Media, Banners & Captions', subtitle: 'Platform resize presets, Open Graph previews, character counters, and thread splitters.' },
  { id: 'utilities', title: 'Archives, QR, Barcodes & Batch Workflows', subtitle: 'Zip-slip safe ZIP inspector, QR & Code128 barcodes, SHA-256 verification, and DAG automation pipelines.' },
];

const CORE_PLATFORM_TOOLS: DirectoryToolItem[] = [
  {
    href: '/',
    title: 'Universal 8K Media Downloader',
    tag: 'Home · Smart Router',
    description: 'Download YouTube (up to 8K), X, TikTok, Instagram, Reddit, and direct links or drop any file.',
  },
  {
    href: '/ai',
    title: 'Muxaro Copilot (Offline & WebGPU AI)',
    tag: 'Agent · Pyodide',
    description: 'Offline Excel/PDF agent, Pyodide Python sandbox, WebGPU local models, Ollama/LM Studio, and BYOK.',
  },
  {
    href: '/tools/direct-helper',
    title: 'MUXARO Direct Companion',
    tag: 'Extension · Bridge',
    description: 'Browser extension & streaming downloader bridge for authenticated or chunked media.',
  },
  {
    href: '/tools/pdf',
    title: 'PDF Studio Hub',
    tag: 'Hub · 80 Tools',
    description: 'Browse all browser-local PDF editing, OCR, redaction, signing, and imposition tools.',
  },
  {
    href: '/tools/batch-processing',
    title: 'Cloud Batch URL Queue',
    tag: 'Multi-URL · ZIP',
    description: 'Queue multiple media URLs for parallel conversion or audio extraction into a single download.',
  },
  {
    href: '/tools/playlist-processing',
    title: 'Playlist URL Extractor',
    tag: 'Playlist · Batch',
    description: 'Inspect and batch-process full video or audio playlists.',
  },
  {
    href: '/tools/pdf/recent',
    title: 'PDF Local History',
    tag: 'Workspace · Local',
    description: 'Re-open recently processed local PDF documents stored on your device.',
  },
];

const CONVERT_SLUGS = [
  { href: '/convert/youtube-to-mp3', title: 'YouTube to MP3 (Authentic Bitrate)' },
  { href: '/convert/mkv-to-mp4', title: 'MKV to MP4 Stream Remux' },
  { href: '/convert/webm-to-mp4', title: 'WebM to MP4 Converter' },
  { href: '/convert/youtube-to-flac', title: 'YouTube to Lossless FLAC' },
  { href: '/convert/youtube-to-wav', title: 'YouTube to Uncompressed WAV' },
  { href: '/convert/mov-to-mp4', title: 'MOV to MP4 Converter' },
  { href: '/convert/vp9-to-h264', title: 'VP9 to H.264 Compatibility' },
  { href: '/convert/av1-to-mp4', title: 'AV1 to MP4 Converter' },
  { href: '/convert/ts-to-mp4', title: 'MPEG-TS to MP4 Remux' },
  { href: '/convert/m4a-to-mp3', title: 'M4A to MP3 Converter' },
];

function dedupeByCleanHref(items: StudioToolMeta[]): DirectoryToolItem[] {
  const seen = new Set<string>();
  const out: DirectoryToolItem[] = [];
  for (const item of items) {
    if (!item.href || seen.has(item.href)) continue;
    seen.add(item.href);
    out.push({
      href: item.href,
      title: item.title,
      tag: item.tag,
      description: item.description,
    });
  }
  return out;
}

const dedupedCatalogTools = dedupeByCleanHref(ALL_STUDIO_TOOLS);
const catalogHrefSet = new Set(dedupedCatalogTools.map((t) => t.href));
const uniquePlatformTools = CORE_PLATFORM_TOOLS.filter((t) => !catalogHrefSet.has(t.href));
const TOTAL_DIRECTORY_TOOLS = uniquePlatformTools.length + dedupedCatalogTools.length;

export const metadata: Metadata = constructMetadata({
  title: `All ${TOTAL_DIRECTORY_TOOLS} Muxaro Tools Directory (Free, No Upload)`,
  description:
    `Complete crawlable index of all ${TOTAL_DIRECTORY_TOOLS} free tools on Muxaro Tools across PDF, 8K Video Downloader, Copilot AI, Image, Audio, Developer, Data, Design, Text, and Calculators.`,
  path: '/all-tools',
  keywords: [
    'muxaro tools directory',
    'all muxaro tools',
    'muxaro online tools list',
    'free browser tools zero upload',
    'pdf video image dev tools index',
  ],
});

export default function AllToolsDirectoryPage() {
  const siteUrl = getSiteUrl();

  const grouped: DirectoryGroup[] = DOMAIN_ORDER.map((group) => ({
    ...group,
    tools: dedupeByCleanHref(ALL_STUDIO_TOOLS.filter((t) => t.domain === group.id)),
  }));

  const allUniqueItems = [...uniquePlatformTools, ...dedupedCatalogTools];

  const breadcrumbsJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Tools Search', path: '/tools' },
    { name: `All ${TOTAL_DIRECTORY_TOOLS} Muxaro Tools`, path: '/all-tools' },
  ]);

  const directoryJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${siteUrl}/all-tools#collection`,
    url: `${siteUrl}/all-tools`,
    name: `All ${TOTAL_DIRECTORY_TOOLS} Muxaro Tools Directory`,
    description:
      'Complete directory of every browser-local studio tool, Copilot workflow, and media companion across Muxaro Tools.',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: allUniqueItems.length,
      itemListElement: allUniqueItems.map((tool, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: tool.title,
        url: `${siteUrl}${tool.href.startsWith('/') ? tool.href : `/${tool.href}`}`,
      })),
    },
  };

  return (
    <div className="min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(directoryJsonLd) }}
      />

      <section className="muxaro-glass-stage border-b border-line bg-surface py-12 sm:py-16">
        <div className="max-w-sheet mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-content-secondary">
            <Link href="/" className="hover:text-brand font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
              Home
            </Link>
            <ChevronRight className="w-4 h-4 text-content-tertiary" aria-hidden="true" />
            <Link href="/tools" className="hover:text-brand font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
              Interactive Catalog
            </Link>
            <ChevronRight className="w-4 h-4 text-content-tertiary" aria-hidden="true" />
            <span className="text-content font-medium">Full Directory</span>
          </nav>

          <h1 className="text-3xl sm:text-5xl font-display font-medium text-content tracking-[-0.025em] max-w-3xl">
            All {TOTAL_DIRECTORY_TOOLS} Muxaro Tools in One Directory
          </h1>
          <p className="text-sm sm:text-base text-content-secondary max-w-2xl leading-relaxed">
            Every browser-local PDF utility, 8K stream resolver, Copilot workflow, image converter, developer workbench, data analyzer, and calculator available on Muxaro Tools with zero sign-up and zero uploads.
          </p>
        </div>
      </section>

      <div className="max-w-sheet mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-14">
        <AllToolsDirectoryClient
          platformTools={uniquePlatformTools}
          groups={grouped}
          totalCount={TOTAL_DIRECTORY_TOOLS}
        />

        <section className="muxaro-cv-section grid grid-cols-1 md:grid-cols-3 gap-8 pt-6 border-t border-line">
          <div className="space-y-3">
            <h2 className="text-lg font-display font-medium text-content">Format Converters</h2>
            <ul className="space-y-1.5 text-xs sm:text-sm text-content-secondary">
              {CONVERT_SLUGS.map((c) => (
                <li key={c.href}>
                  <Link href={c.href} className="hover:text-brand transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
                    {c.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-lg font-display font-medium text-content">Cloud Alternatives</h2>
            <ul className="space-y-1.5 text-xs sm:text-sm text-content-secondary">
              {ALTERNATIVE_LIST.map((alt) => (
                <li key={alt.slug}>
                  <Link href={`/alternatives/${alt.slug}`} className="hover:text-brand transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
                    {alt.competitorName} Alternative
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-lg font-display font-medium text-content">Technical Docs &amp; AI</h2>
            <ul className="space-y-1.5 text-xs sm:text-sm text-content-secondary">
              <li>
                <Link href="/ai" className="hover:text-brand transition-colors font-medium text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
                  Muxaro Copilot (Offline Workflows, WebGPU &amp; Python)
                </Link>
              </li>
              <li>
                <Link href="/downloads" className="hover:text-brand transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
                  Android APK &amp; Windows Desktop EXE
                </Link>
              </li>
              {ALL_DOCS.map((doc) => (
                <li key={doc.slug}>
                  <Link href={`/docs/${doc.slug}`} className="hover:text-brand transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
                    {doc.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
