import AudioModuleRenderer from '@/components/audio/AudioModuleRenderer';
import ClientModuleBoundary from '@/components/shared/ClientModuleBoundary';

export function generateStaticParams() {
  return [
    { tool: 'stem-splitter' },
    { tool: 'voice-denoise' },
    { tool: 'waveform-trimmer' },
    { tool: 'podcast-master' },
  ];
}

export default async function AudioToolSlugPage({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const resolved = await params;
  return (
    <ClientModuleBoundary moduleName="Audio studio">
      <AudioModuleRenderer tool={resolved.tool} />
    </ClientModuleBoundary>
  );
}
