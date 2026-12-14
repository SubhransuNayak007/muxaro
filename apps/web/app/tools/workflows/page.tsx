'use client';

import dynamic from 'next/dynamic';
import ClientModuleBoundary from '@/components/shared/ClientModuleBoundary';

const WorkflowBuilderWorkspace = dynamic(
  () => import('@/components/workspace/WorkflowBuilderWorkspace'),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-busy="true"
        className="mx-auto max-w-[1200px] px-5 py-10 sm:px-8 sm:py-14 lg:px-12"
      >
        <div className="mb-7 space-y-2">
          <p className="text-xs font-medium text-content-tertiary">
            Workflow studio
          </p>
          <h1 className="font-display text-2xl font-medium tracking-[-0.03em] text-content sm:text-3xl">
            Preparing your workspace
          </h1>
          <p className="text-sm text-content-secondary">Loading the workflow builder…</p>
        </div>
        <div className="rounded-[24px] border border-line bg-surface/90 p-5 shadow-md sm:p-7">
          <div className="mb-6 flex items-center justify-between border-b border-line pb-4">
            <div className="h-3 w-36 rounded-full bg-surface-elevated animate-pulse motion-reduce:animate-none" />
            <div className="h-8 w-24 rounded-full bg-surface-elevated animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="grid gap-4 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center">
            <div className="h-28 rounded-2xl border border-line bg-surface-elevated/70 animate-pulse motion-reduce:animate-none" />
            <div className="hidden h-px w-8 bg-line md:block" />
            <div className="h-28 rounded-2xl border border-line bg-surface-elevated/70 animate-pulse motion-reduce:animate-none" />
            <div className="hidden h-px w-8 bg-line md:block" />
            <div className="h-28 rounded-2xl border border-line bg-surface-elevated/70 animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      </div>
    ),
  }
);

export default function WorkflowsPage() {
  return (
    <ClientModuleBoundary moduleName="Workflow builder">
      <WorkflowBuilderWorkspace />
    </ClientModuleBoundary>
  );
}
