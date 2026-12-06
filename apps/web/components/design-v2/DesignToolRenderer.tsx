'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { DESIGN_TOOL_SPEC_MAP, DESIGN_TOOL_SPECS } from '@/lib/design/design-catalog';
import StudioToolFrame from '@/components/shared/StudioToolFrame';

const DesignStudioPanel = dynamic(() => import('./DesignStudioPanel'), {
  ssr: false,
  loading: () => (
    <div className="p-8 rounded-2xl border border-line bg-surface text-xs text-content-secondary">
      Loading design canvas...
    </div>
  ),
});

export default function DesignToolRenderer({ slug }: { slug: string }) {
  const spec = DESIGN_TOOL_SPEC_MAP[slug] ?? DESIGN_TOOL_SPECS[0];
  const siblings = DESIGN_TOOL_SPECS.filter((s) => s.slug !== spec.slug)
    .slice(0, 4)
    .map((s) => ({
      href: `/tools/design/${s.slug}`,
      title: s.title,
      tag: s.tag,
    }));

  return (
    <StudioToolFrame
      categoryLabel="Design & Mockups"
      categoryHref="/tools?section=design"
      title={spec.title}
      description={spec.description}
      toolHref={`/tools/design/${spec.slug}`}
      badges={[spec.tag, 'Canvas 2D']}
      siblings={siblings}
      steps={[
        'Choose colors, scales, SVG markup, or open screenshots/fonts locally.',
        'Preview WCAG contrast, color blindness, device mockups, or CSS tokens live.',
        'Copy CSS variables or export PNG, .ico, SVG, and sprite sheets directly.',
      ]}
      limitationNote="SVGs are sanitized before previewing, local fonts render via browser FontFace API, and PNG/ICO exports run locally via HTML5 Canvas."
    >
      <DesignStudioPanel spec={spec} />
    </StudioToolFrame>
  );
}
