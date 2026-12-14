'use client';

import dynamic from 'next/dynamic';
import ClientModuleBoundary, { ClientModuleLoading } from '@/components/shared/ClientModuleBoundary';

const AudioEditorWorkspace = dynamic(
  () => import('@/components/audio/AudioEditorWorkspace'),
  {
    ssr: false,
    loading: () => <ClientModuleLoading moduleName="Audio workstation" />,
  }
);

export default function AudioEditorPage() {
  return (
    <ClientModuleBoundary moduleName="Audio editor">
      <AudioEditorWorkspace presetMode="editor" />
    </ClientModuleBoundary>
  );
}
