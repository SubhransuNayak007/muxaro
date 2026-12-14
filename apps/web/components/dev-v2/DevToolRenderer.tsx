'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { DEV_TOOL_SPEC_MAP, DEV_TOOL_SPECS } from '@/lib/dev/dev-catalog';
import StudioToolFrame from '@/components/shared/StudioToolFrame';
import ClientModuleBoundary, { ClientModuleLoading } from '@/components/shared/ClientModuleBoundary';

const panelLoading = () => <ClientModuleLoading moduleName="Developer tool" />;

const HttpClientPanel = dynamic(() => import('./HttpClientPanel'), { ssr: false, loading: panelLoading });
const CryptoWorkspacePanel = dynamic(
  () => import('./CryptoSecurityPanel').then((m) => m.CryptoWorkspacePanel),
  { ssr: false, loading: panelLoading }
);
const JwtWorkspacePanel = dynamic(
  () => import('./CryptoSecurityPanel').then((m) => m.JwtWorkspacePanel),
  { ssr: false, loading: panelLoading }
);
const TotpWorkspacePanel = dynamic(
  () => import('./CryptoSecurityPanel').then((m) => m.TotpWorkspacePanel),
  { ssr: false, loading: panelLoading }
);
const KeyAndTokenGeneratorPanel = dynamic(
  () => import('./CryptoSecurityPanel').then((m) => m.KeyAndTokenGeneratorPanel),
  { ssr: false, loading: panelLoading }
);
const NetworkWorkspacePanel = dynamic(
  () => import('./NetworkAndCodePanel').then((m) => m.NetworkWorkspacePanel),
  { ssr: false, loading: panelLoading }
);
const ChmodCalculatorPanel = dynamic(
  () => import('./NetworkAndCodePanel').then((m) => m.ChmodCalculatorPanel),
  { ssr: false, loading: panelLoading }
);
const HexViewerPanel = dynamic(
  () => import('./NetworkAndCodePanel').then((m) => m.HexViewerPanel),
  { ssr: false, loading: panelLoading }
);
const EncodingSuitePanel = dynamic(
  () => import('./NetworkAndCodePanel').then((m) => m.EncodingSuitePanel),
  { ssr: false, loading: panelLoading }
);
const CodeFormatterPanel = dynamic(
  () => import('./NetworkAndCodePanel').then((m) => m.CodeFormatterPanel),
  { ssr: false, loading: panelLoading }
);
const SandboxPlaygroundPanel = dynamic(
  () => import('./NetworkAndCodePanel').then((m) => m.SandboxPlaygroundPanel),
  { ssr: false, loading: panelLoading }
);
const RegexAndGitReferencePanel = dynamic(
  () => import('./NetworkAndCodePanel').then((m) => m.RegexAndGitReferencePanel),
  { ssr: false, loading: panelLoading }
);
const SecuritySchemaDevPanel = dynamic(
  () => import('./SecuritySchemaDevPanel').then((m) => m.SecuritySchemaDevPanel),
  { ssr: false, loading: panelLoading }
);
const HardwareAndDevExtPanel = dynamic(
  () => import('./HardwareAndDevExtPanel').then((m) => m.HardwareAndDevExtPanel),
  { ssr: false, loading: panelLoading }
);
const FileInspectorPanel = dynamic(() => import('./FileInspectorPanel'), { ssr: false, loading: panelLoading });

export default function DevToolRenderer({ slug }: { slug: string }) {
  const spec = DEV_TOOL_SPEC_MAP[slug] ?? DEV_TOOL_SPECS[0];
  const siblings = DEV_TOOL_SPECS.filter((s) => s.slug !== spec.slug)
    .slice(0, 4)
    .map((s) => ({
      href: `/tools/dev/${s.slug}`,
      title: s.title,
      tag: s.tag,
    }));

  const codeLang =
    spec.mode === 'fetch' || spec.mode === 'axios' || spec.mode === 'httpie'
      ? spec.mode
      : 'curl';

  return (
    <ClientModuleBoundary key={slug} moduleName={spec.title}>
    <StudioToolFrame
      categoryLabel="Developer & Security"
      categoryHref="/tools?section=dev"
      title={spec.title}
      description={spec.description}
      toolHref={`/tools/dev/${spec.slug}`}
      badges={[spec.tag, 'Web Crypto']}
      siblings={siblings}
      steps={[
        'Enter text, credentials, network prefix, or open a local file inside your browser.',
        'All cryptographic keys, hashes, subnets, and transforms execute without uploading data.',
        'Copy generated outputs or download .enc, .pem, or code snippets immediately.',
      ]}
      limitationNote="Web Crypto keys and AES-256-GCM encryption never leave this browser tab. Browser fetch() calls in HTTP Client depend on target API CORS headers."
    >
      {spec.panel === 'http' && <HttpClientPanel mode="http" />}
      {spec.panel === 'curl' && <HttpClientPanel mode="curl" initialCodeLang={codeLang} />}
      {spec.panel === 'crypto' && <CryptoWorkspacePanel mode={spec.mode} />}
      {spec.panel === 'jwt' && <JwtWorkspacePanel mode={spec.mode === 'sign' ? 'sign' : 'verify'} />}
      {spec.panel === 'totp' && <TotpWorkspacePanel />}
      {spec.panel === 'keygen' && <KeyAndTokenGeneratorPanel mode={spec.mode} />}
      {spec.panel === 'network' && <NetworkWorkspacePanel mode={spec.mode} />}
      {spec.panel === 'chmod' && <ChmodCalculatorPanel />}
      {spec.panel === 'hexviewer' && <HexViewerPanel />}
      {spec.panel === 'file-inspector' && <FileInspectorPanel />}
      {spec.panel === 'encoding' && <EncodingSuitePanel mode={spec.mode} />}
      {spec.panel === 'codefmt' && <CodeFormatterPanel mode={spec.mode} />}
      {spec.panel === 'sandbox' && <SandboxPlaygroundPanel mode={spec.mode} />}
      {spec.panel === 'security-ext' && <SecuritySchemaDevPanel mode={spec.mode} />}
      {spec.panel === 'hw-ext' && <HardwareAndDevExtPanel mode={spec.mode || 'unix-timestamp'} />}
      {(spec.panel === 'regex' || spec.panel === 'git' || spec.panel === 'reference') && (
        <RegexAndGitReferencePanel panel={spec.panel} mode={spec.mode} />
      )}
    </StudioToolFrame>
    </ClientModuleBoundary>
  );
}
