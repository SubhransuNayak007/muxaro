'use client';

import dynamic from 'next/dynamic';

const AudioEditorWorkspace = dynamic(
  () => import('@/components/audio/AudioEditorWorkspace'),
  {
    ssr: false,
    loading: () => (
      <div className="max-w-5xl mx-auto p-6 text-sm text-content-secondary">
        Loading Audio Workstation…
      </div>
    ),
  }
);

export default function AudioEditorPage() {
  return <AudioEditorWorkspace presetMode="editor" />;
}
