'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { SOCIAL_TOOL_SPEC_MAP, SOCIAL_TOOL_SPECS } from '@/lib/social/social-tools';
import StudioToolFrame from '@/components/shared/StudioToolFrame';

const SocialStudioPanel = dynamic(() => import('./SocialStudioPanel'), {
  ssr: false,
  loading: () => (
    <div className="p-8 rounded-2xl border border-line bg-surface text-xs text-content-secondary">
      Loading Social Creator studio...
    </div>
  ),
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
    <StudioToolFrame
      categoryLabel="Social Creator Kit"
      categoryHref="/tools?section=social"
      title={spec.title}
      description={spec.description}
      toolHref={`/tools/social/${spec.slug}`}
      badges={[spec.tag, 'Zero Upload']}
      siblings={siblings}
      steps={[
        'Drop a photo or draft your post text inside the browser composer.',
        'Toggle safe-zone crop guides, platform limits, or CamelCase tags live.',
        'Download PNG graphics or copy formatted posts with one click.',
      ]}
      limitationNote="Social banner dimensions match standard 2025/2026 platform feed specs; safe zones mark UI avatar and caption overlap boundaries."
    >
      <SocialStudioPanel spec={spec} />
    </StudioToolFrame>
  );
}
