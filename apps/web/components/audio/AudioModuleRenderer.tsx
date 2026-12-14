'use client';

import dynamic from 'next/dynamic';
import type { AudioPresetMode } from './AudioEditorWorkspace';
import ClientModuleBoundary, { ClientModuleLoading } from '@/components/shared/ClientModuleBoundary';

const AudioEditorWorkspace = dynamic(() => import('./AudioEditorWorkspace'), {
  ssr: false,
  loading: () => <ClientModuleLoading moduleName="Audio module" />,
});

const VALID_PRESETS: ReadonlySet<AudioPresetMode> = new Set([
  'stem-splitter',
  'voice-denoise',
  'waveform-trimmer',
  'podcast-master',
]);

export default function AudioModuleRenderer({ tool }: { tool: string }) {
  const mode: AudioPresetMode = VALID_PRESETS.has(tool as AudioPresetMode)
    ? (tool as AudioPresetMode)
    : 'editor';
  return (
    <ClientModuleBoundary key={tool} moduleName="Audio tool">
      <AudioEditorWorkspace presetMode={mode} />
    </ClientModuleBoundary>
  );
}
