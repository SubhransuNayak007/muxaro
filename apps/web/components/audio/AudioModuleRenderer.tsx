'use client';

import dynamic from 'next/dynamic';
import type { AudioPresetMode } from './AudioEditorWorkspace';

const AudioEditorWorkspace = dynamic(() => import('./AudioEditorWorkspace'), {
  ssr: false,
  loading: () => (
    <div className="max-w-5xl mx-auto p-6 text-sm text-content-secondary">
      Loading Audio Module…
    </div>
  ),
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
  return <AudioEditorWorkspace presetMode={mode} />;
}
