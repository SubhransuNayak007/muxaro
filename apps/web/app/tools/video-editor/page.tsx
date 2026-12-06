'use client';

import dynamic from 'next/dynamic';

const VideoStudioShell = dynamic(
  () => import('@/components/video-v2/VideoStudioShell'),
  {
    ssr: false,
    loading: () => (
      <div className="max-w-6xl mx-auto p-6 text-sm text-content-secondary">
        Loading Video Studio…
      </div>
    ),
  }
);

export default function VideoEditorPage() {
  return <VideoStudioShell />;
}
