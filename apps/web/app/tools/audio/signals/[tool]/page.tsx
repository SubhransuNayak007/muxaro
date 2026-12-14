import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  buildBreadcrumbsJsonLd,
  buildToolSoftwareAppJsonLd,
  constructMetadata,
} from '@/lib/seo';
import SignalSynthWorkspace from '@/components/audio/SignalSynthWorkspace';
import ClientModuleBoundary from '@/components/shared/ClientModuleBoundary';
import { SIGNAL_TOOL_SPEC_MAP, SIGNAL_TOOL_SPECS } from '@/lib/audio/signal-synth';

export function generateStaticParams() {
  return SIGNAL_TOOL_SPECS.map((spec) => ({ tool: spec.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tool: string }>;
}): Promise<Metadata> {
  const { tool } = await params;
  const spec = SIGNAL_TOOL_SPEC_MAP[tool];
  return constructMetadata({
    title: `${spec?.title || 'Audio Signal Tool'} | MUXARO`,
    description: spec?.description || 'Client-native WebAudio synthesizers, spectrogram, and stereo tools.',
    path: `/tools/audio/signals/${tool}`,
  });
}

export default async function SignalSynthPage({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const { tool } = await params;
  const spec = SIGNAL_TOOL_SPEC_MAP[tool];
  if (!spec) notFound();

  const href = `/tools/audio/signals/${spec.slug}`;
  const breadcrumbJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Tools', path: '/tools' },
    { name: 'Audio Signals', path: '/tools?section=audio' },
    { name: spec.title, path: href },
  ]);

  const softwareJsonLd = buildToolSoftwareAppJsonLd({
    name: `${spec.title} — MUXARO Signal Studio`,
    description: spec.description,
    path: href,
    features: [spec.tag, 'Web Audio Local'],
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
        <SignalSynthWorkspace slug={spec.slug} />
      </ClientModuleBoundary>
    </>
  );
}
