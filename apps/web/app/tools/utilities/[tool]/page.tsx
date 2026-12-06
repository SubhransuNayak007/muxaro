import React from 'react';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { constructMetadata } from '@/lib/seo';
import UtilityStudioWorkspace, { type UtilitySuiteSlug } from '@/components/utilities/UtilityStudioWorkspace';

const SUITE_META: Record<UtilitySuiteSlug, { title: string; description: string }> = {
  'text-suite': { title: 'Text Cleanup, Case Converter & Line Diff', description: 'Count words, deduplicate lines, extract emails/URLs, convert casing, and diff text locally.' },
  'dev-suite': { title: 'Developer JSON, CSV, JWT, Regex & Cron Studio', description: 'Format JSON/SQL, convert CSV/JSON, decode JWTs locally, test regexes, and explain cron schedules.' },
  'archive-suite': { title: 'ZIP Pack/Extract, File Signatures & SHA-256 Hash', description: 'Create ZIPs, safely extract archives with traversal/bomb guards, verify hashes, and detect duplicates.' },
  'productivity-suite': { title: 'QR, Code128 Barcode, Password, Unit & Date Tools', description: 'Generate/scan QR codes, render Code128 barcodes, create CSPRNG passwords, and convert units.' },
};

const SLUGS = Object.keys(SUITE_META) as UtilitySuiteSlug[];

export function generateStaticParams() {
  return SLUGS.map((tool) => ({ tool }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tool: string }>;
}): Promise<Metadata> {
  const { tool } = await params;
  const meta = SUITE_META[tool as UtilitySuiteSlug];
  return constructMetadata({
    title: `${meta?.title || 'Utility Tool'} | MUXARO`,
    description: meta?.description || 'Client-native local developer and file utility.',
    path: `/tools/utilities/${tool}`,
  });
}

export default async function UtilityDynamicPage({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const { tool } = await params;
  if (tool === 'data-suite') redirect('/tools/data/json-studio');
  if (tool === 'design-suite') redirect('/tools/design/contrast-checker');
  if (!SLUGS.includes(tool as UtilitySuiteSlug)) notFound();
  return <UtilityStudioWorkspace initialSuite={tool as UtilitySuiteSlug} />;
}
