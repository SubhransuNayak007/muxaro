import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ChevronRight, ShieldCheck } from 'lucide-react';
import {
  buildBreadcrumbsJsonLd,
  buildToolSoftwareAppJsonLd,
  constructMetadata,
  getSiteUrl,
} from '@/lib/seo';
import { ALTERNATIVE_LIST } from '@/lib/seo-alternatives';
import { ALL_STUDIO_TOOLS } from '@/lib/tools-catalog';

export const metadata: Metadata = constructMetadata({
  title: '18 Free Ad-Free Cloud Tool Alternatives — Muxaro Tools',
  description:
    'Compare Muxaro Tools against iLovePDF, Smallpdf, PDF24, TinyPNG, Squoosh, Remove.bg, Ezgif, Photopea, SaveFrom, Y2Mate, Cobalt, CloudConvert, CyberChef, IT-Tools, JSONLint, and Regex101.',
  path: '/alternatives',
  keywords: [
    'muxaro alternatives',
    'ilovepdf free local alternative',
    'smallpdf alternative no limit',
    'tinypng batch alternative',
    'safe savefrom y2mate alternative',
    'cyberchef it-tools alternative',
  ],
});

const GROUPS: Array<'Video & Media' | 'PDF & Docs' | 'Image & Design' | 'Developer & Data'> = [
  'PDF & Docs',
  'Video & Media',
  'Image & Design',
  'Developer & Data',
];

export default function AlternativesIndexPage() {
  const siteUrl = getSiteUrl();
  const breadcrumbJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Cloud Alternatives', path: '/alternatives' },
  ]);

  const collectionJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${siteUrl}/alternatives#collection`,
    url: `${siteUrl}/alternatives`,
    name: 'Muxaro Tools Cloud Suite Alternatives Directory',
    description:
      'Side-by-side comparisons between Muxaro zero-upload browser tools and cloud SaaS tools.',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: ALTERNATIVE_LIST.length,
      itemListElement: ALTERNATIVE_LIST.map((alt, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: `${alt.competitorName} Alternative`,
        url: `${siteUrl}/alternatives/${alt.slug}`,
      })),
    },
  };

  const softwareJsonLd = buildToolSoftwareAppJsonLd({
    name: 'Muxaro Tools — Local-First Browser Studio',
    description: `${ALL_STUDIO_TOOLS.length} local-first browser tools replacing ad-heavy cloud utilities.`,
    path: '/alternatives',
    features: ['100% Offline WASM suites', 'No daily caps', 'Zero ads or watermarks'],
  });

  return (
    <div className="min-h-screen bg-base">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareJsonLd) }}
      />

      <section className="border-b border-line bg-surface py-12 sm:py-16">
        <div className="max-w-sheet mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-content-secondary">
            <Link href="/" className="hover:text-brand font-medium">Home</Link>
            <ChevronRight className="w-4 h-4 text-content-tertiary" aria-hidden="true" />
            <Link href="/all-tools" className="hover:text-brand font-medium">All Tools</Link>
            <ChevronRight className="w-4 h-4 text-content-tertiary" aria-hidden="true" />
            <span className="text-content font-medium">Cloud Alternatives</span>
          </nav>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-success-bg border border-success/20 text-xs font-semibold text-success">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Zero uploads, zero ads, zero daily credit walls</span>
          </div>

          <h1 className="max-w-4xl text-4xl font-serif font-normal leading-[1.08] tracking-[-0.035em] text-content text-balance sm:text-5xl lg:text-6xl">
            Free Private Alternatives to Online Suites
          </h1>
          <p className="text-sm sm:text-base text-content-secondary max-w-2xl leading-relaxed">
            Compare Muxaro directly against popular online converters, PDF paywalls, and ad-heavy web utilities across {ALTERNATIVE_LIST.length} clear breakdowns.
          </p>
        </div>
      </section>

      <div className="max-w-sheet mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
        {GROUPS.map((group) => {
          const items = ALTERNATIVE_LIST.filter((a) => a.category === group);
          return (
            <section key={group} className="space-y-4">
              <h2 className="text-xl sm:text-2xl font-display font-medium text-content tracking-[-0.02em]">
                {group} Alternatives
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {items.map((item) => (
                  <Link
                    key={item.slug}
                    href={`/alternatives/${item.slug}`}
                    className="p-5 rounded-2xl border border-line bg-surface hover:border-brand transition-colors flex flex-col justify-between gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <div className="space-y-1.5">
                      <div className="text-base font-semibold text-content group-hover:text-brand transition-colors">
                        {item.competitorName} Alternative
                      </div>
                      <p className="text-xs text-content-secondary leading-relaxed">
                        {item.subheading}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand">
                      <span>Read comparison</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
