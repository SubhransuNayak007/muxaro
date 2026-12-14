import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  ArrowRight,
  ChevronRight,
  HelpCircle,
} from 'lucide-react';
import {
  constructMetadata,
  buildToolSoftwareAppJsonLd,
  buildFaqJsonLd,
  buildBreadcrumbsJsonLd,
} from '@/lib/seo';
import { ALTERNATIVES, ALTERNATIVE_LIST, ALTERNATIVE_SLUGS } from '@/lib/seo-alternatives';

interface Props {
  params: Promise<{
    slug: string;
  }>;
}

export function generateStaticParams() {
  return ALTERNATIVE_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const item = ALTERNATIVES[slug];
  if (!item) {
    return constructMetadata({
      title: 'Alternative Comparison — Muxaro Tools',
      description: 'Compare Muxaro Tools against cloud SaaS utilities.',
      path: `/alternatives/${slug}`,
      noIndex: true,
    });
  }

  return constructMetadata({
    title: item.title,
    description: item.description,
    path: `/alternatives/${item.slug}`,
    keywords: [
      `${item.competitorName.toLowerCase()} alternative`,
      `free alternative to ${item.competitorName.toLowerCase()}`,
      'muxaro',
      'muxaro tools',
      'browser local zero upload tools',
    ],
  });
}

export default async function AlternativePage({ params }: Props) {
  const { slug } = await params;
  const item = ALTERNATIVES[slug];
  if (!item) {
    notFound();
  }

  const softwareAppJsonLd = buildToolSoftwareAppJsonLd({
    name: item.heading,
    description: item.description,
    path: `/alternatives/${item.slug}`,
    features: [
      `Safe, ad-free alternative to ${item.competitorName}`,
      ...item.muxaroAdvantages,
    ],
  });

  const faqJsonLd = buildFaqJsonLd(item.faqs, {
    path: `/alternatives/${item.slug}`,
    name: `${item.competitorName} Alternative FAQ`,
  });

  const breadcrumbsJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Alternatives', path: '/alternatives' },
    { name: `${item.competitorName} Alternative`, path: `/alternatives/${item.slug}` },
  ]);

  const siblingAlternatives = ALTERNATIVE_LIST.filter((a) => a.slug !== item.slug).slice(0, 6);

  return (
    <div className="min-h-screen bg-base">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareAppJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsJsonLd) }}
      />

      <section className="muxaro-hero-surface border-b border-line py-12 md:py-16">
        <div className="max-w-sheet mx-auto px-4 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-content-secondary mb-6 flex-wrap">
            <Link href="/" className="hover:text-brand transition-colors font-medium">Home</Link>
            <ChevronRight className="w-4 h-4 text-content-tertiary" aria-hidden="true" />
            <Link href="/alternatives" className="hover:text-brand transition-colors font-medium">Alternatives</Link>
            <ChevronRight className="w-4 h-4 text-content-tertiary" aria-hidden="true" />
            <span className="text-content font-medium">{item.competitorName} Alternative</span>
          </nav>

          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-success-bg border border-success/20 text-xs font-semibold text-success mb-4">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>100% Ad-Free &amp; Privacy-First Alternative</span>
            </div>
            <h1 className="text-4xl font-serif font-normal leading-[1.08] tracking-[-0.035em] text-content text-balance sm:text-5xl lg:text-6xl">
              {item.heading}
            </h1>
            <p className="text-base sm:text-lg text-content-secondary mt-4 leading-relaxed">
              {item.subheading}
            </p>
          </div>

          <div className="mt-8 p-6 sm:p-7 max-w-3xl rounded-2xl bg-surface border border-line shadow-sm">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="space-y-1 text-center sm:text-left">
                <div className="text-sm font-semibold text-content">Try Muxaro Tools directly in your browser</div>
                <div className="text-xs text-content-secondary">
                  Zero sign-up, zero watermarks, zero daily limits, and zero ads.
                </div>
              </div>
              <Link
                href={item.primaryToolHref}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-brand text-brand-fg font-semibold hover:bg-brand-hover transition-colors shadow-sm shrink-0"
              >
                <span>{item.primaryToolLabel}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-sheet mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16 space-y-14">
        <section className="rounded-2xl bg-surface border border-line border-l-4 border-l-brand p-6 sm:p-8 shadow-sm">
          <div className="text-xs font-semibold text-brand mb-2">Muxaro Tools Summary</div>
          <p className="text-sm sm:text-base text-content leading-relaxed font-medium">
            {item.answerBlock}
          </p>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-2xl p-6 border border-brand/20 bg-surface space-y-4">
            <div className="flex items-center gap-2 text-brand font-semibold text-sm">
              <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Limitations with {item.competitorName}</span>
            </div>
            <ul className="space-y-2.5 text-xs sm:text-sm text-content-secondary">
              {item.painPoints.map((point, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-brand font-bold shrink-0">•</span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl p-6 border border-success/25 bg-success-bg/50 space-y-4">
            <div className="flex items-center gap-2 text-success font-semibold text-sm">
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Why Users Switch to Muxaro Tools</span>
            </div>
            <ul className="space-y-2.5 text-xs sm:text-sm text-content-secondary">
              {item.muxaroAdvantages.map((adv, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-success font-bold shrink-0">•</span>
                  <span>{adv}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="space-y-6">
          <h2 className="text-2xl font-display font-medium text-content tracking-[-0.02em]">
            Muxaro Tools vs {item.competitorName}
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-sm">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-surface-elevated border-b border-line">
                  <th className="px-5 py-3.5 font-semibold text-content">Feature</th>
                  <th className="px-5 py-3.5 font-semibold text-content-secondary">{item.competitorName}</th>
                  <th className="px-5 py-3.5 font-semibold text-brand">Muxaro Tools</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {item.comparisonRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-surface-elevated transition-colors">
                    <td className="px-5 py-3.5 font-medium text-content">{row.feature}</td>
                    <td className="px-5 py-3.5 text-content-secondary">{row.competitor}</td>
                    <td className="px-5 py-3.5 font-semibold text-success">{row.muxaro}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-6">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-brand" aria-hidden="true" />
            <h2 className="text-2xl font-display font-medium text-content tracking-[-0.02em]">
              Frequently Asked Questions
            </h2>
          </div>
          <div className="divide-y divide-line border border-line rounded-2xl bg-surface overflow-hidden">
            {item.faqs.map((f, idx) => (
              <div key={idx} className="p-6 space-y-2">
                <h3 className="text-base font-semibold text-content">{f.question}</h3>
                <p className="text-sm text-content-secondary leading-relaxed">{f.answer}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4 pt-4 border-t border-line">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-display font-medium text-content">More Cloud Alternatives</h2>
            <Link href="/alternatives" className="text-xs font-semibold text-brand hover:underline">
              View all {ALTERNATIVE_LIST.length} comparisons
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {siblingAlternatives.map((alt) => (
              <Link
                key={alt.slug}
                href={`/alternatives/${alt.slug}`}
                className="p-4 rounded-xl border border-line bg-surface hover:border-brand transition-colors text-sm font-medium text-content hover:text-brand"
              >
                {alt.competitorName} Alternative
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
