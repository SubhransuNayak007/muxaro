import React from 'react';
import type { Metadata } from 'next';
import StudioWorkspaceApp from '@/components/studio-v2/StudioWorkspaceApp';
import { constructMetadata } from '@/lib/seo';
import { ALL_STUDIO_TOOLS } from '@/lib/tools-catalog';

export const metadata: Metadata = constructMetadata({
  title: 'MUXARO Mobile Studio — Offline AI, PDF & Video App',
  description: `Dedicated mobile workspace for Gemini-style AI execution, scanning and reading PDFs, magnetic timeline video editing, and ${ALL_STUDIO_TOOLS.length} local studio tools on device.`,
  path: '/m',
});

export default function MobileStudioPage() {
  return <StudioWorkspaceApp initialSurface="mobile" />;
}
