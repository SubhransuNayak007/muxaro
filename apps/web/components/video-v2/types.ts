'use client';

export type AspectGuide = 'original' | '9:16' | '16:9' | '1:1';
export type VideoToolPanel = 'trim' | 'text' | 'audio' | 'ratio' | 'speed' | 'transcript';

export interface TimelineClip {
  id: string;
  label: string;
  startSec: number;
  endSec: number;
  keep: boolean;
}

export interface TranscriptSegment {
  startSec: number;
  endSec: number;
  text: string;
}

export interface VideoRenderResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  elapsedMs: number;
  summary: string;
}
