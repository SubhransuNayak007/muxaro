import React from 'react';
import { constructMetadata } from '@/lib/seo';
import UtilityStudioWorkspace from '@/components/utilities/UtilityStudioWorkspace';

export const metadata = constructMetadata({
  title: 'Developer, Text, Archive & Productivity Utilities | MUXARO',
  description: 'Format JSON, decode JWTs locally, pack/verify safe ZIP archives, compute SHA-256 hashes, and generate QR or barcodes.',
  path: '/tools/utilities',
});

export default function UtilitiesIndexPage() {
  return <UtilityStudioWorkspace initialSuite="text-suite" />;
}
