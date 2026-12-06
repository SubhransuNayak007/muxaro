import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DATA_TOOL_SPEC_MAP, DATA_TOOL_SPECS } from '@/lib/data/data-engine';
import {
  buildBreadcrumbsJsonLd,
  buildToolSoftwareAppJsonLd,
  constructMetadata,
} from '@/lib/seo';
import DataToolRenderer from '@/components/data-v2/DataToolRenderer';

export function generateStaticParams() {
  return DATA_TOOL_SPECS.map((spec) => ({ tool: spec.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tool: string }>;
}): Promise<Metadata> {
  const { tool } = await params;
  const spec = DATA_TOOL_SPEC_MAP[tool];
  if (!spec) {
    return constructMetadata({
      title: 'Data Tool | MUXARO',
      description: 'Browser-local CSV, JSON, YAML, Schema, SQL, and Statistics workspace.',
      path: `/tools/data/${tool}`,
    });
  }
  return constructMetadata({
    title: `${spec.title} | MUXARO Data Studio`,
    description: spec.description,
    path: `/tools/data/${spec.slug}`,
    keywords: spec.keywords,
  });
}

export default async function DataToolPage({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const { tool } = await params;
  const spec = DATA_TOOL_SPEC_MAP[tool];
  if (!spec) {
    notFound();
  }

  const href = `/tools/data/${spec.slug}`;
  const breadcrumbJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Tools', path: '/tools' },
    { name: 'Data Studio', path: '/tools?section=data' },
    { name: spec.title, path: href },
  ]);

  const softwareJsonLd = buildToolSoftwareAppJsonLd({
    name: `${spec.title} — MUXARO Data Studio`,
    description: spec.description,
    path: href,
    features: [spec.tag, 'Browser Local Zero Upload', '100% Client-Side Processing'],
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
      <DataToolRenderer slug={spec.slug} />
    </>
  );
}
