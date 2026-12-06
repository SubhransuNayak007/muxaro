import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SOCIAL_TOOL_SPEC_MAP, SOCIAL_TOOL_SPECS } from '@/lib/social/social-tools';
import {
  buildBreadcrumbsJsonLd,
  buildToolSoftwareAppJsonLd,
  constructMetadata,
} from '@/lib/seo';
import SocialToolRenderer from '@/components/social-v2/SocialToolRenderer';

export function generateStaticParams() {
  return SOCIAL_TOOL_SPECS.map((spec) => ({ tool: spec.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tool: string }>;
}): Promise<Metadata> {
  const { tool } = await params;
  const spec = SOCIAL_TOOL_SPEC_MAP[tool];
  if (!spec) {
    return constructMetadata({
      title: 'Social Creator Tool | MUXARO',
      description: 'Browser-local social banners, Open Graph cards, captions, hashtags, and thread splitters.',
      path: `/tools/social/${tool}`,
    });
  }
  return constructMetadata({
    title: `${spec.title} | MUXARO Social Kit`,
    description: spec.description,
    path: `/tools/social/${spec.slug}`,
    keywords: spec.keywords,
  });
}

export default async function SocialToolPage({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const { tool } = await params;
  const spec = SOCIAL_TOOL_SPEC_MAP[tool];
  if (!spec) {
    notFound();
  }

  const href = `/tools/social/${spec.slug}`;
  const breadcrumbJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Tools', path: '/tools' },
    { name: 'Social Creator Kit', path: '/tools?section=social' },
    { name: spec.title, path: href },
  ]);

  const softwareJsonLd = buildToolSoftwareAppJsonLd({
    name: `${spec.title} — MUXARO Social Creator Kit`,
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
      <SocialToolRenderer slug={spec.slug} />
    </>
  );
}
