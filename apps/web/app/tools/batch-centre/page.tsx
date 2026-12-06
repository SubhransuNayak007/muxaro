'use client';

import dynamic from 'next/dynamic';

const BatchCentreWorkspace = dynamic(
  () => import('@/components/workspace/BatchCentreWorkspace'),
  {
    ssr: false,
    loading: () => (
      <div className="max-w-5xl mx-auto p-6 text-sm text-content-secondary">
        Loading Batch Processing Centre…
      </div>
    ),
  }
);

export default function BatchCentrePage() {
  return <BatchCentreWorkspace />;
}
