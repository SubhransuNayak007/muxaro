import React from 'react';
import type { Metadata } from 'next';
import StudioWorkspaceApp from '@/components/studio-v2/StudioWorkspaceApp';
import { constructMetadata } from '@/lib/seo';
import { ALL_STUDIO_TOOLS } from '@/lib/tools-catalog';

export const metadata: Metadata = constructMetadata({
  title: 'MUXARO Desktop Studio — Local Workstation',
  description: `Dedicated local desktop workstation for AI workflows, PDF document editing, CapCut-style timeline video studio, Google Drive import, and ${ALL_STUDIO_TOOLS.length} offline utilities.`,
  path: '/app',
});

export default function DesktopAppPage() {
  return <StudioWorkspaceApp initialSurface="desktop" />;
}
