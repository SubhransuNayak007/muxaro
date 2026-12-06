'use client';

import React, { useState } from 'react';
import StudioToolShell, { type ProbedLocalMedia } from '@/components/tools/StudioToolShell';
import { runLocalStudioJobFallback } from '@/lib/tier1-local';

export default function VideoCropResizePage() {
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [targetHeight, setTargetHeight] = useState<number>(0);
  const [targetFps, setTargetFps] = useState<number>(0);
  const [cropEnabled, setCropEnabled] = useState(false);
  const [cropW, setCropW] = useState(1080);
  const [cropH, setCropH] = useState(1080);
  const [cropX, setCropX] = useState(0);
  const [cropY, setCropY] = useState(0);
  const [mediaInfo, setMediaInfo] = useState<ProbedLocalMedia | null>(null);

  const handleMediaLoaded = (info: ProbedLocalMedia | null) => {
    setMediaInfo(info);
    if (info && info.width > 0 && info.height > 0) {
      const side = Math.min(info.width, info.height);
      setCropW(Math.floor(side / 2) * 2);
      setCropH(Math.floor(side / 2) * 2);
      setCropX(Math.floor((info.width - side) / 2));
      setCropY(Math.floor((info.height - side) / 2));
    }
  };

  return (
    <StudioToolShell
      title="Video Crop, Rotate & Resize"
      description="Crop frame bounds, rotate 90°/180°/270°, flip orientation, and rescale video resolution or frame rate locally in your browser."
      badgeText="FFmpeg Local + Cloud"
      executionMode="hybrid"
      accept="video/*"
      submitLabel="Render Transformed Video"
      previewCommand={`ffmpeg -i input.mp4 -vf "${
        cropEnabled ? `crop=${cropW}:${cropH}:${cropX}:${cropY},` : ''
      }${rotateDeg === 90 ? 'transpose=1,' : rotateDeg === 180 ? 'transpose=1,transpose=1,' : rotateDeg === 270 ? 'transpose=2,' : ''}${
        flipH ? 'hflip,' : ''
      }${flipV ? 'vflip,' : ''}${targetHeight ? `scale=-2:${targetHeight}` : 'scale=trunc(iw/2)*2:trunc(ih/2)*2'}" output.mp4`}
      onMediaLoaded={handleMediaLoaded}
      onBuildJobParams={(src) => ({
        toolId: 'crop_resize',
        ...src,
        rotateDeg,
        flipH,
        flipV,
        targetHeight: targetHeight || undefined,
        targetFps: targetFps || undefined,
        cropW: cropEnabled ? cropW : undefined,
        cropH: cropEnabled ? cropH : undefined,
        cropX: cropEnabled ? cropX : undefined,
        cropY: cropEnabled ? cropY : undefined,
      })}
      localRunner={async (file, onProgress, signal) => {
        if (!file) return null;
        return runLocalStudioJobFallback(
          file,
          {
            tool: 'crop_resize',
            durationSec: mediaInfo?.durationSec,
            rotateDeg,
            flipH,
            flipV,
            targetHeight: targetHeight || undefined,
            targetFps: targetFps || undefined,
            cropW: cropEnabled ? cropW : undefined,
            cropH: cropEnabled ? cropH : undefined,
            cropX: cropEnabled ? cropX : undefined,
            cropY: cropEnabled ? cropY : undefined,
          },
          onProgress,
          signal
        );
      }}
    >
      <div className="p-5 rounded-2xl border border-line bg-surface space-y-4 text-xs">
        {mediaInfo && (
          <div className="font-mono text-content-secondary">
            Source detected: {mediaInfo.width}×{mediaInfo.height}px, {mediaInfo.durationSec.toFixed(1)}s
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <label className="space-y-1">
            <span className="font-semibold text-content block">Rotation</span>
            <select
              value={rotateDeg}
              onChange={(e) => setRotateDeg(Number(e.target.value) as 0 | 90 | 180 | 270)}
              className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <option value={0}>No Rotation</option>
              <option value={90}>90° Clockwise</option>
              <option value={180}>180° Upside Down</option>
              <option value={270}>90° Counter-Clockwise</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-content block">Target Resolution Height</span>
            <select
              value={targetHeight}
              onChange={(e) => setTargetHeight(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated font-medium"
            >
              <option value={0}>Keep Original Size</option>
              <option value={1080}>1080p Full HD</option>
              <option value={720}>720p HD</option>
              <option value={480}>480p Compact</option>
              <option value={360}>360p Light</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-content block">Frame Rate Cap</span>
            <select
              value={targetFps}
              onChange={(e) => setTargetFps(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated font-medium"
            >
              <option value={0}>Original FPS</option>
              <option value={60}>60 fps</option>
              <option value={30}>30 fps</option>
              <option value={24}>24 fps (Cinema)</option>
              <option value={15}>15 fps (Lightweight)</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-line">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={flipH} onChange={(e) => setFlipH(e.target.checked)} />
            <span className="font-medium text-content">Mirror Horizontal</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={flipV} onChange={(e) => setFlipV(e.target.checked)} />
            <span className="font-medium text-content">Flip Vertical</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={cropEnabled} onChange={(e) => setCropEnabled(e.target.checked)} />
            <span className="font-semibold text-brand">Enable Pixel Crop</span>
          </label>
        </div>

        {cropEnabled && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <label className="space-y-1">
              <span className="text-content-secondary block">Crop Width (px)</span>
              <input
                type="number"
                min={32}
                step={2}
                value={cropW}
                onChange={(e) => setCropW(Math.max(32, Number(e.target.value) || 32))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-content-secondary block">Crop Height (px)</span>
              <input
                type="number"
                min={32}
                step={2}
                value={cropH}
                onChange={(e) => setCropH(Math.max(32, Number(e.target.value) || 32))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-content-secondary block">Offset X (px)</span>
              <input
                type="number"
                min={0}
                value={cropX}
                onChange={(e) => setCropX(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-content-secondary block">Offset Y (px)</span>
              <input
                type="number"
                min={0}
                value={cropY}
                onChange={(e) => setCropY(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated font-mono"
              />
            </label>
          </div>
        )}
      </div>
    </StudioToolShell>
  );
}
