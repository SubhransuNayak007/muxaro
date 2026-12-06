import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CALC_TOOL_SPEC_MAP, CALC_TOOL_SPECS } from '@/lib/calculators/calc-engines';
import {
  buildBreadcrumbsJsonLd,
  buildToolSoftwareAppJsonLd,
  constructMetadata,
} from '@/lib/seo';
import CalculatorsWorkspace from '@/components/calculators-v2/CalculatorsWorkspace';

export function generateStaticParams() {
  return CALC_TOOL_SPECS.map((spec) => ({ tool: spec.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tool: string }>;
}): Promise<Metadata> {
  const { tool } = await params;
  const spec = CALC_TOOL_SPEC_MAP[tool];
  return constructMetadata({
    title: `${spec?.title || 'Calculator'} | MUXARO`,
    description: spec?.description || 'Client-native finance, marketing, scientific math, date, and health calculators.',
    path: `/tools/calculators/${tool}`,
  });
}

export default async function CalculatorToolPage({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const { tool } = await params;
  const spec = CALC_TOOL_SPEC_MAP[tool];
  if (!spec) notFound();

  const href = `/tools/calculators/${spec.slug}`;
  const breadcrumbJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Tools', path: '/tools' },
    { name: 'Calculators', path: '/tools?section=calculators' },
    { name: spec.title, path: href },
  ]);

  const softwareJsonLd = buildToolSoftwareAppJsonLd({
    name: `${spec.title} — MUXARO Calculators`,
    description: spec.description,
    path: href,
    features: [spec.tag, 'Browser Local Zero Upload'],
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareJsonLd) }}
      />
      <CalculatorsWorkspace slug={spec.slug} />
    </>
  );
}
