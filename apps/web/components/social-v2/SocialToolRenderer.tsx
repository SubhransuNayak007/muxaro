'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { SOCIAL_TOOL_SPEC_MAP, SOCIAL_TOOL_SPECS } from '@/lib/social/social-tools';
import StudioToolFrame from '@/components/shared/StudioToolFrame';
import ClientModuleBoundary, { ClientModuleLoading } from '@/components/shared/ClientModuleBoundary';

const SocialStudioPanel = dynamic(() => import('./SocialStudioPanel'), {
  ssr: false,
  loading: () => <ClientModuleLoading moduleName="Social creator workspace" />,
});

export default function SocialToolRenderer({ slug }: { slug: string }) {
  const spec = SOCIAL_TOOL_SPEC_MAP[slug] ?? SOCIAL_TOOL_SPECS[0];
  const siblings = SOCIAL_TOOL_SPECS.filter((s) => s.slug !== spec.slug)
    .slice(0, 4)
    .map((s) => ({
      href: `/tools/social/${s.slug}`,
      title: s.title,
      tag: s.tag,
    }));

  return (
    <ClientModuleBoundary key={slug} moduleName={spec.title}>
    <StudioToolFrame
      categoryLabel="Social Creator Kit"
      categoryHref="/tools?section=social"
      title={spec.title}
      description={spec.description}
      toolHref={`/tools/social/${spec.slug}`}
      badges={[spec.tag, 'Zero Upload']}
      siblings={siblings}
      steps={
        spec.panel === 'tweet-card'
          ? [
              'Paste an X, Threads, Substack, or Bluesky URL — or batch up to 6 URLs at once.',
              'Edit author name, copy, metrics, 3D tilt, theme, backdrop, and export dimensions.',
              'Download Retina PNG, JPG, WebP, Copy to Clipboard, or export all 6 cards as a ZIP.',
            ]
          : [
              'Drop a photo or draft your post text inside the browser composer.',
              'Toggle safe-zone crop guides, platform limits, or CamelCase tags live.',
              'Download PNG graphics or copy formatted posts with one click.',
            ]
      }
      limitationNote={
        spec.panel === 'tweet-card'
          ? 'Imports public unauthenticated posts without API keys; if a network blocks automated scraping, an editable card pre-fills automatically.'
          : 'Social banner dimensions match standard 2025/2026 platform feed specs; safe zones mark UI avatar and caption overlap boundaries.'
      }
    >
      <SocialStudioPanel spec={spec} />
    </StudioToolFrame>
    </ClientModuleBoundary>
  );
}
