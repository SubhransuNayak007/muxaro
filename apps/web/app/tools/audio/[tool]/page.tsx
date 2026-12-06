import AudioModuleRenderer from '@/components/audio/AudioModuleRenderer';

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
  return <AudioModuleRenderer tool={resolved.tool} />;
}
