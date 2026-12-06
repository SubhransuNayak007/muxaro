'use client';

import React, { useState } from 'react';
import StudioToolShell, { type ProbedLocalMedia } from '@/components/tools/StudioToolShell';
import { runLocalStudioJobFallback } from '@/lib/tier1-local';

export default function VideoSpeedReversePage() {
  const [speed, setSpeed] = useState(1.5);
  const [reverseVideo, setReverseVideo] = useState(false);
  const [muteAudio, setMuteAudio] = useState(false);
  const [mediaInfo, setMediaInfo] = useState<ProbedLocalMedia | null>(null);

  return (
    <StudioToolShell
      title="Video Speed & Reverse"
      description="Create crisp timelapses (up to 4x), smooth slow-motion (0.25x), or reverse playback with tempo-matched audio."
      badgeText="FFmpeg Local + Cloud"
      executionMode="hybrid"
      accept="video/*"
      submitLabel="Render Speed / Reverse"
      previewCommand={`ffmpeg -i input.mp4 ${reverseVideo ? '-vf reverse ' : ''}-filter:v "setpts=${(1 / speed).toFixed(3)}*PTS" ${
        muteAudio ? '-an' : `-af "${reverseVideo ? 'areverse,' : ''}atempo=${Math.min(2, Math.max(0.5, speed))}"`
      } output.mp4`}
      onMediaLoaded={setMediaInfo}
      onBuildJobParams={(src) => ({
        toolId: 'speed_reverse',
        ...src,
        speed,
        reverseVideo,
        muteAudio,
      })}
      localRunner={async (file, onProgress, signal) => {
        if (!file) return null;
        return runLocalStudioJobFallback(
          file,
          {
            tool: 'speed_reverse',
            durationSec: mediaInfo?.durationSec,
            speed,
            reverseVideo,
            muteAudio,
          },
          onProgress,
          signal
        );
      }}
    >
      <div className="p-5 rounded-2xl border border-line bg-surface space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-content">Playback Speed Preset</span>
          <span className="font-mono font-semibold text-brand">{speed.toFixed(2)}x</span>
        </div>

        <div className="flex flex-wrap gap-2">
          {[0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0, 4.0].map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => setSpeed(val)}
              className={`px-3 py-1.5 rounded-xl border font-mono font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                Math.abs(speed - val) < 0.01
                  ? 'bg-brand text-brand-fg border-brand'
                  : 'bg-surface-elevated border-line text-content-secondary hover:text-content'
              }`}
            >
              {val}x
            </button>
          ))}
        </div>

        <input
          type="range"
          min={0.25}
          max={4.0}
          step={0.05}
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
          className="w-full"
        />

        <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-line">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={reverseVideo}
              onChange={(e) => setReverseVideo(e.target.checked)}
            />
            <span className="font-semibold text-content">Reverse Video &amp; Audio Frames</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={muteAudio}
              onChange={(e) => setMuteAudio(e.target.checked)}
            />
            <span className="font-medium text-content">Mute Audio Track</span>
          </label>
        </div>
      </div>
    </StudioToolShell>
  );
}
