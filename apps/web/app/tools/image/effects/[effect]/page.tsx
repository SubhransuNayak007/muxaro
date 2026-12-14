import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  buildBreadcrumbsJsonLd,
  buildToolSoftwareAppJsonLd,
  constructMetadata,
} from '@/lib/seo';
import ImageEffectsStudioExtension from '@/components/image/ImageEffectsStudioExtension';
import ClientModuleBoundary from '@/components/shared/ClientModuleBoundary';
import {
  EXTRA_IMAGE_SPEC_MAP,
  EXTRA_IMAGE_TOOL_SPECS,
} from '@/lib/image/image-effects-extra';

export function generateStaticParams() {
  return EXTRA_IMAGE_TOOL_SPECS.map((spec) => ({ effect: spec.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ effect: string }>;
}): Promise<Metadata> {
  const { effect } = await params;
  const spec = EXTRA_IMAGE_SPEC_MAP[effect];
  return constructMetadata({
    title: `${spec?.title || 'Image Effect'} | MUXARO Image Studio`,
    description: spec?.description || 'Client-side Canvas image effects and creators.',
    path: `/tools/image/effects/${effect}`,
  });
}

export default async function ImageEffectPage({
  params,
}: {
  params: Promise<{ effect: string }>;
}) {
  const { effect } = await params;
  const spec = EXTRA_IMAGE_SPEC_MAP[effect];
  if (!spec) notFound();

  const href = `/tools/image/effects/${spec.slug}`;
  const breadcrumbJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Tools', path: '/tools' },
    { name: 'Image Studio', path: '/tools/image' },
    { name: spec.title, path: href },
  ]);

  const softwareJsonLd = buildToolSoftwareAppJsonLd({
    name: `${spec.title} — MUXARO Image Studio`,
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
        <ImageEffectsStudioExtension slug={spec.slug} />
      </ClientModuleBoundary>
    </>
  );
}
