import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DESIGN_TOOL_SPEC_MAP, DESIGN_TOOL_SPECS } from '@/lib/design/design-catalog';
import {
  buildBreadcrumbsJsonLd,
  buildToolSoftwareAppJsonLd,
  constructMetadata,
} from '@/lib/seo';
import DesignToolRenderer from '@/components/design-v2/DesignToolRenderer';

export function generateStaticParams() {
  return DESIGN_TOOL_SPECS.map((spec) => ({ tool: spec.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tool: string }>;
}): Promise<Metadata> {
  const { tool } = await params;
  const spec = DESIGN_TOOL_SPEC_MAP[tool];
  if (!spec) {
    return constructMetadata({
      title: 'Design & CSS Tool | MUXARO',
      description: 'Browser-local color, WCAG contrast, SVG, screenshot mockup, and CSS toolkit.',
      path: `/tools/design/${tool}`,
    });
  }
  return constructMetadata({
    title: `${spec.title} | MUXARO Design Studio`,
    description: spec.description,
    path: `/tools/design/${spec.slug}`,
    keywords: spec.keywords,
  });
}

export default async function DesignToolPage({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const { tool } = await params;
  const spec = DESIGN_TOOL_SPEC_MAP[tool];
  if (!spec) {
    notFound();
  }

  const href = `/tools/design/${spec.slug}`;
  const breadcrumbJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Tools', path: '/tools' },
    { name: 'Design & Mockups', path: '/tools?section=design' },
    { name: spec.title, path: href },
  ]);

  const softwareJsonLd = buildToolSoftwareAppJsonLd({
    name: `${spec.title} — MUXARO Design Studio`,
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
      <DesignToolRenderer slug={spec.slug} />
    </>
  );
}
