'use client';

import dynamic from 'next/dynamic';

const SpeechStudioWorkspace = dynamic(
  () => import('@/components/audio/SpeechStudioWorkspace'),
  {
    ssr: false,
    loading: () => (
      <div className="max-w-5xl mx-auto p-6 text-sm text-content-secondary">
        Loading Speech Studio…
      </div>
    ),
  }
);

export default function SpeechStudioPage() {
  return <SpeechStudioWorkspace />;
}
