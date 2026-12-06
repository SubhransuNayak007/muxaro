import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DEV_TOOL_SPEC_MAP, DEV_TOOL_SPECS } from '@/lib/dev/dev-catalog';
import {
  buildBreadcrumbsJsonLd,
  buildToolSoftwareAppJsonLd,
  constructMetadata,
} from '@/lib/seo';
import DevToolRenderer from '@/components/dev-v2/DevToolRenderer';

export function generateStaticParams() {
  return DEV_TOOL_SPECS.map((spec) => ({ tool: spec.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tool: string }>;
}): Promise<Metadata> {
  const { tool } = await params;
  const spec = DEV_TOOL_SPEC_MAP[tool];
  if (!spec) {
    return constructMetadata({
      title: 'Developer & Security Tool | MUXARO',
      description: 'Browser-local cryptography, HTTP client, CIDR subnets, and developer utilities.',
      path: `/tools/dev/${tool}`,
    });
  }
  return constructMetadata({
    title: `${spec.title} | MUXARO Developer Studio`,
    description: spec.description,
    path: `/tools/dev/${spec.slug}`,
    keywords: spec.keywords,
  });
}

export default async function DevToolPage({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const { tool } = await params;
  const spec = DEV_TOOL_SPEC_MAP[tool];
  if (!spec) {
    notFound();
  }

  const href = `/tools/dev/${spec.slug}`;
  const breadcrumbJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Tools', path: '/tools' },
    { name: 'Developer & Security', path: '/tools?section=dev' },
    { name: spec.title, path: href },
  ]);

  const softwareJsonLd = buildToolSoftwareAppJsonLd({
    name: `${spec.title} — MUXARO Developer Studio`,
    description: spec.description,
    path: href,
    features: [spec.tag, 'Web Crypto Local', '100% Client-Side Processing'],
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
      <DevToolRenderer slug={spec.slug} />
    </>
  );
}
