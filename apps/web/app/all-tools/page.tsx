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

const DOMAIN_ORDER: Array<{ id: string; shortLabel: string; title: string; subtitle: string }> = [
  { id: 'pdf', shortLabel: 'PDF', title: 'PDF & Document Tools', subtitle: 'Merge, compress, sign, hide private lines, extract text, and fill forms right on your device.' },
  { id: 'video', shortLabel: 'Video', title: 'Video Tools', subtitle: 'Compress videos for Discord or WhatsApp, trim clips, edit, and add subtitles.' },
  { id: 'image', shortLabel: 'Photos', title: 'Photo & Image Tools', subtitle: 'Remove backgrounds, resize, compress, clean camera details, and convert formats.' },
  { id: 'audio', shortLabel: 'Audio', title: 'Audio & Speech Tools', subtitle: 'Trim recordings, remove background noise, separate vocals, and transcribe speech.' },
  { id: 'dev', shortLabel: 'Developer', title: 'Developer & Code Utilities', subtitle: 'Encryption, JWT inspection, regex testing, formatting, and network helpers.' },
  { id: 'data', shortLabel: 'Data', title: 'Spreadsheets, CSV & JSON', subtitle: 'Inspect tables, convert CSV and JSON, check formulas, and clean data.' },
  { id: 'design', shortLabel: 'Design', title: 'Design, Color & Mockups', subtitle: 'Contrast checks, color palettes, device frames, and vector helpers.' },
  { id: 'text', shortLabel: 'Writing', title: 'Writing & Text Tools', subtitle: 'Word count, compare text, Markdown preview, and clean formatting.' },
  { id: 'calculators', shortLabel: 'Calculators', title: 'Finance, Math & Everyday Calculators', subtitle: 'Interest, tax, percentages, dates, and everyday conversions.' },
  { id: 'social', shortLabel: 'Social', title: 'Social Sizing & Previews', subtitle: 'Profile image presets, share link previews, and character counters.' },
  { id: 'utilities', shortLabel: 'Utilities', title: 'ZIP Archives, QR & Batch Tools', subtitle: 'Open ZIP files safely, make QR codes, and check file hashes.' },
];

const CORE_PLATFORM_TOOLS: DirectoryToolItem[] = [
  {
    href: '/',
    title: 'Smart File Opener',
    tag: 'Home',
    description: 'Drop any file or paste a web link to jump straight to the right tool.',
  },
  {
    href: '/ai',
    title: 'Ask AI Assistant',
    tag: 'Assistant',
    description: 'Turn PDFs into Excel, summarize documents, and organize files privately.',
  },
  {
    href: '/tools/direct-helper',
    title: 'Browser Extension Helper',
    tag: 'Companion',
    description: 'Optional browser companion for saving direct media links smoothly.',
  },
  {
    href: '/tools/pdf',
    title: 'All PDF Tools',
    tag: 'PDF Hub',
    description: 'Browse every private PDF editing, compression, signing, and conversion tool.',
  },
  {
    href: '/tools/batch-processing',
    title: 'Batch Link Queue',
    tag: 'Batch',
    description: 'Convert multiple media links at once into a single download.',
  },
  {
    href: '/tools/playlist-processing',
    title: 'Playlist Saver',
    tag: 'Batch',
    description: 'Inspect and save multiple tracks or clips from a playlist.',
  },
  {
    href: '/tools/pdf/recent',
    title: 'Recent PDFs',
    tag: 'History',
    description: 'Re-open PDFs you recently edited on this device.',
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
  title: `All ${TOTAL_DIRECTORY_TOOLS} Muxaro Tools Directory | PDF, Media & Data`,
  description:
    `Search the ${TOTAL_DIRECTORY_TOOLS}-tool Muxaro directory across PDF, video, audio, image, developer, data, design, text, and calculator workflows.`,
  path: '/all-tools',
  keywords: [
    'muxaro tools directory',
    'all muxaro tools',
    'muxaro online tools list',
    'free browser tools directory',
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

      <section className="muxaro-hero-surface border-b border-line py-12 sm:py-16">
        <div className="max-w-sheet mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-content-secondary">
            <Link href="/" className="hover:text-brand font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
              Home
            </Link>
            <ChevronRight className="w-4 h-4 text-content-tertiary" aria-hidden="true" />
            <Link href="/tools" className="hover:text-brand font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
              Tools
            </Link>
            <ChevronRight className="w-4 h-4 text-content-tertiary" aria-hidden="true" />
            <span className="text-content font-medium">A to Z Directory</span>
          </nav>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-5xl font-serif font-normal text-content tracking-[-0.03em] max-w-3xl">
              All {TOTAL_DIRECTORY_TOOLS} Muxaro tools, in one place
            </h1>
            <p className="text-sm sm:text-base text-content-secondary max-w-2xl leading-relaxed">
              Browse PDF, video, photo, audio, spreadsheet, and everyday tools. Click any tool to open it right away.
            </p>
          </div>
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
            <h2 className="text-lg font-display font-medium text-content">Guides &amp; Apps</h2>
            <ul className="space-y-1.5 text-xs sm:text-sm text-content-secondary">
              <li>
                <Link href="/ai" className="hover:text-brand transition-colors font-medium text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
                  Ask AI Assistant (PDFs, Excel &amp; Summaries)
                </Link>
              </li>
              <li>
                <Link href="/downloads" className="hover:text-brand transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
                  Free Windows &amp; Android Apps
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
