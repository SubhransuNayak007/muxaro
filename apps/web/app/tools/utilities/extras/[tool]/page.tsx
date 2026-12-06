import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { constructMetadata } from '@/lib/seo';
import BarcodeQrPanel from '@/components/utilities/BarcodeQrPanel';
import { BARCODE_QR_SPEC_MAP, BARCODE_QR_TOOL_SPECS } from '@/lib/utilities/barcode-qr';

export function generateStaticParams() {
  return BARCODE_QR_TOOL_SPECS.map((s) => ({ tool: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tool: string }>;
}): Promise<Metadata> {
  const { tool } = await params;
  const spec = BARCODE_QR_SPEC_MAP[tool];
  return constructMetadata({
    title: `${spec?.title || 'Barcode & QR Tool'} | MUXARO`,
    description: spec?.description || 'Client-native barcode and QR generator.',
    path: `/tools/utilities/extras/${tool}`,
  });
}

export default async function UtilityExtrasPage({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const { tool } = await params;
  if (!BARCODE_QR_SPEC_MAP[tool]) notFound();
  return <BarcodeQrPanel slug={tool} />;
}
