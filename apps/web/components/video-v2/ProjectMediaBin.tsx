'use client';

import React from 'react';
import { Film, Image as ImageIcon, Plus, Trash2, Upload } from 'lucide-react';
import { formatBytes } from '@/lib/formatters';
import type { MediaSourceAsset } from './types';

export interface ProjectMediaBinProps {
  sources: MediaSourceAsset[];
  activeSourceId: string | null;
  onImportFiles: (files: FileList | File[]) => void;
  onAppendSourceToTimeline: (sourceId: string) => void;
  onRemoveSourceAsset: (sourceId: string) => void;
}

const ProjectMediaBin = React.memo(function ProjectMediaBin({
  sources,
  activeSourceId,
  onImportFiles,
  onAppendSourceToTimeline,
  onRemoveSourceAsset,
}: ProjectMediaBinProps) {
  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-3 py-2 border-b border-line-subtle flex items-center justify-between gap-2 bg-surface-elevated/40 shrink-0">
        <span className="text-[11px] font-semibold text-content">Project Media Bin ({sources.length})</span>
        <label className="px-2 py-1 rounded-lg border border-line bg-surface text-[11px] font-medium text-content cursor-pointer hover:border-brand inline-flex items-center gap-1">
          <Upload className="w-3 h-3 text-brand" aria-hidden="true" />
          <span>Import</span>
          <input
            type="file"
            multiple
            accept="video/*,image/*"
            className="sr-only"
            onChange={(e) => {
              if (e.target.files?.length) onImportFiles(e.target.files);
              e.currentTarget.value = '';
            }}
          />
        </label>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {sources.map((asset) => {
          const isActive = asset.id === activeSourceId;
          return (
            <div
              key={asset.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/muxaro-source-id', asset.id);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              title="Drag onto any timeline track or click + to insert at playhead"
              className={`group rounded-xl border p-2 flex items-center gap-2.5 cursor-grab active:cursor-grabbing transition-colors ${
                isActive ? 'border-brand/60 bg-brand/6' : 'border-line bg-surface-elevated/50 hover:border-brand/40'
              }`}
            >
              <div className="w-14 h-10 rounded-lg bg-cinema-canvas border border-line overflow-hidden shrink-0 flex items-center justify-center relative">
                {asset.kind === 'image' ? (
                  <img src={asset.url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <video
                    src={asset.url}
                    poster="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3Crect width='16' height='9' fill='%230B0D12'/%3E%3C/svg%3E"
                    muted
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                )}
                <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/75 text-[9px] font-mono text-white">
                  {asset.durationSec.toFixed(1)}s
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-semibold text-content truncate">{asset.name}</p>
                <p className="text-[10px] text-content-secondary flex items-center gap-1 font-mono">
                  {asset.kind === 'image' ? (
                    <ImageIcon className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Film className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{formatBytes(asset.sizeBytes)}</span>
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onAppendSourceToTimeline(asset.id)}
                  title="Insert clip onto timeline at playhead"
                  aria-label={`Add ${asset.name} to timeline`}
                  className="w-7 h-7 rounded-lg border border-line bg-surface hover:border-brand text-brand flex items-center justify-center"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {sources.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveSourceAsset(asset.id)}
                    title={`Delete ${asset.name} from project bin`}
                    aria-label={`Remove ${asset.name}`}
                    className="w-7 h-7 rounded-lg border border-line bg-surface text-content-tertiary hover:text-error flex items-center justify-center"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        <p className="text-[10px] text-content-tertiary leading-snug pt-1">
          Tip: Drag any media item straight onto Track V1 or V2 below, or switch to Razor (C) to slice at any frame.
        </p>
      </div>
    </div>
  );
});

export default ProjectMediaBin;
