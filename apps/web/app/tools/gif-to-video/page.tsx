'use client';

import React, { useState } from 'react';
import StudioToolShell from '@/components/tools/StudioToolShell';
import { runLocalStudioJobFallback } from '@/lib/tier1-local';

export default function GifToVideoPage() {
  const [format, setFormat] = useState<'mp4' | 'webm'>('mp4');

  return (
    <StudioToolShell
      title="GIF / Animated Image to Video"
      description="Convert bloated .gif or animated .webp files into crisp H.264 MP4 or WebM video for social uploads and smaller file sizes."
      badgeText="FFmpeg Local + Cloud"
      executionMode="hybrid"
      accept="image/gif,.gif,image/webp,.webp"
      submitLabel={`Convert to ${format.toUpperCase()}`}
      previewCommand={`ffmpeg -i input.gif -movflags +faststart -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" output.${format}`}
      requiresVideo={false}
      onBuildJobParams={(src) => ({
        toolId: 'gif_to_video',
        ...src,
        format,
      })}
      localRunner={async (file, onProgress, signal) => {
        if (!file) return null;
        return runLocalStudioJobFallback(
          file,
          {
            tool: 'gif_to_video',
            targetFormat: format,
          },
          onProgress,
          signal
        );
      }}
    >
      <div className="p-5 rounded-2xl border border-line bg-surface space-y-3 text-xs">
        <span className="font-semibold text-content block">Output Video Container</span>
        <div className="flex gap-3">
          {(['mp4', 'webm'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setFormat(fmt)}
              className={`px-4 py-2 rounded-xl border font-semibold uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                format === fmt
                  ? 'bg-brand text-brand-fg border-brand'
                  : 'bg-surface-elevated border-line text-content-secondary'
              }`}
            >
              {fmt}
            </button>
          ))}
        </div>
      </div>
    </StudioToolShell>
  );
}
