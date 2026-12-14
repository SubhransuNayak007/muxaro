import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  buildBreadcrumbsJsonLd,
  buildToolSoftwareAppJsonLd,
  constructMetadata,
} from '@/lib/seo';
import PdfExtendedToolsPanel from '@/components/pdf/PdfExtendedToolsPanel';
import ClientModuleBoundary from '@/components/shared/ClientModuleBoundary';
import {
  PDF_EXTRA_SPEC_MAP,
  PDF_EXTRA_TOOL_SPECS,
} from '@/lib/pdf/pdf-imposition-ext';

export function generateStaticParams() {
  return PDF_EXTRA_TOOL_SPECS.map((spec) => ({ tool: spec.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tool: string }>;
}): Promise<Metadata> {
  const { tool } = await params;
  const spec = PDF_EXTRA_SPEC_MAP[tool];
  return constructMetadata({
    title: `${spec?.title || 'PDF Tool'} | MUXARO PDF Studio`,
    description: spec?.description || 'Client-side local PDF imposition and document generator.',
    path: `/tools/pdf/extra/${tool}`,
  });
}

export default async function PdfExtraToolPage({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const { tool } = await params;
  const spec = PDF_EXTRA_SPEC_MAP[tool];
  if (!spec) notFound();

  const href = `/tools/pdf/extra/${spec.slug}`;
  const breadcrumbJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Tools', path: '/tools' },
    { name: 'PDF Studio', path: '/tools/pdf' },
    { name: spec.title, path: href },
  ]);

  const softwareJsonLd = buildToolSoftwareAppJsonLd({
    name: `${spec.title} — MUXARO PDF Studio`,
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
      <ClientModuleBoundary moduleName={spec.title}>
        <PdfExtendedToolsPanel slug={spec.slug} />
      </ClientModuleBoundary>
    </>
  );
}
