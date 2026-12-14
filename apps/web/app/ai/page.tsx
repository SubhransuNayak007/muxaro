import React from 'react';
import type { Metadata } from 'next';
import WebAiWorkspace from '@/components/ai/WebAiWorkspace';
import { constructMetadata } from '@/lib/seo';

export const metadata: Metadata = constructMetadata({
  title: 'Muxaro Ask AI — Turn PDFs into Excel, Summarize & Organize Files',
  description:
    'Ask questions about your PDFs, pull tables into Excel spreadsheets, and organize documents privately in your browser.',
  path: '/ai',
});

export default function CopilotPage() {
  return <WebAiWorkspace />;
}
