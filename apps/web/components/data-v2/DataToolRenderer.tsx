'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { DATA_TOOL_SPEC_MAP, DATA_TOOL_SPECS } from '@/lib/data/data-engine';
import StudioToolFrame from '@/components/shared/StudioToolFrame';
import ClientModuleBoundary, { ClientModuleLoading } from '@/components/shared/ClientModuleBoundary';

const CsvStudioWorkspace = dynamic(() => import('./CsvStudioWorkspace'), {
  ssr: false,
  loading: () => <ClientModuleLoading moduleName="CSV workspace" />,
});

const JsonStudioWorkspace = dynamic(() => import('./JsonStudioWorkspace'), {
  ssr: false,
  loading: () => <ClientModuleLoading moduleName="JSON workspace" />,
});

const StatisticsCalculatorPanel = dynamic(
  () => import('./StatsAndMockPanel').then((m) => m.StatisticsCalculatorPanel),
  { ssr: false, loading: () => <ClientModuleLoading moduleName="Statistics workspace" /> }
);

const MockDatasetPanel = dynamic(
  () => import('./StatsAndMockPanel').then((m) => m.MockDatasetPanel),
  { ssr: false, loading: () => <ClientModuleLoading moduleName="Data tools" /> }
);

export default function DataToolRenderer({ slug }: { slug: string }) {
  const spec = DATA_TOOL_SPEC_MAP[slug] ?? DATA_TOOL_SPECS[0];
  const siblings = DATA_TOOL_SPECS.filter((s) => s.slug !== spec.slug)
    .slice(0, 4)
    .map((s) => ({
      href: `/tools/data/${s.slug}`,
      title: s.title,
      tag: s.tag,
    }));

  return (
    <ClientModuleBoundary key={slug} moduleName={spec.title}>
    <StudioToolFrame
      categoryLabel="Data & Analytics"
      categoryHref="/tools?section=data"
      title={spec.title}
      description={spec.description}
      toolHref={`/tools/data/${spec.slug}`}
      badges={[spec.tag, 'Browser Local']}
      siblings={siblings}
      steps={[
        'Drop a CSV, TSV, JSON, or YAML file or paste structured data directly.',
        'Inspect column profiles, schema, diffs, SQL, or SVG charts in real time.',
        'Copy or download cleaned CSV, JSON, TypeScript, YAML, or SQL locally.',
      ]}
      limitationNote="Tabular parsing, Schema inference, JSONPath, YAML conversion, and SVG charts run in memory on your device with zero uploads."
    >
      {spec.workspace === 'csv' && <CsvStudioWorkspace mode={spec.mode} />}
      {spec.workspace === 'json' && <JsonStudioWorkspace mode={spec.mode} />}
      {spec.workspace === 'stats' && <StatisticsCalculatorPanel mode={spec.mode} />}
      {spec.workspace === 'mock' && (
        <MockDatasetPanel defaultFormat={spec.mode === 'csv' ? 'csv' : 'json'} />
      )}
    </StudioToolFrame>
    </ClientModuleBoundary>
  );
}
