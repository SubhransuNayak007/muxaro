'use client';

import dynamic from 'next/dynamic';

const WorkflowBuilderWorkspace = dynamic(
  () => import('@/components/workspace/WorkflowBuilderWorkspace'),
  {
    ssr: false,
    loading: () => (
      <div className="max-w-6xl mx-auto p-6 text-sm text-content-secondary">
        Loading Workflow Builder…
      </div>
    ),
  }
);

export default function WorkflowsPage() {
  return <WorkflowBuilderWorkspace />;
}
