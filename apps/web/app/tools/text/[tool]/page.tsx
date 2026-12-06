import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TEXT_TOOL_SPEC_MAP, TEXT_TOOL_SPECS } from '@/lib/text/markdown-tools';
import {
  buildBreadcrumbsJsonLd,
  buildToolSoftwareAppJsonLd,
  constructMetadata,
} from '@/lib/seo';
import TextToolsWorkspace from '@/components/text-v2/TextToolsWorkspace';

export function generateStaticParams() {
  return TEXT_TOOL_SPECS.map((spec) => ({ tool: spec.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tool: string }>;
}): Promise<Metadata> {
  const { tool } = await params;
  const spec = TEXT_TOOL_SPEC_MAP[tool];
  return constructMetadata({
    title: `${spec?.title || 'Text & Markdown Tool'} | MUXARO`,
    description: spec?.description || 'Client-native Markdown, Fancy Unicode, PII Redactor, and File Compare tools.',
    path: `/tools/text/${tool}`,
  });
}

export default async function TextToolPage({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const { tool } = await params;
  const spec = TEXT_TOOL_SPEC_MAP[tool];
  if (!spec) notFound();

  const href = `/tools/text/${spec.slug}`;
  const breadcrumbJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Tools', path: '/tools' },
    { name: 'Markdown & Text', path: '/tools?section=text' },
    { name: spec.title, path: href },
  ]);

  const softwareJsonLd = buildToolSoftwareAppJsonLd({
    name: `${spec.title} — MUXARO Text Studio`,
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
      <TextToolsWorkspace slug={spec.slug} />
    </>
  );
}
