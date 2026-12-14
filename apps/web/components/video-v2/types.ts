'use client';

export type AspectGuide =
  | 'original'
  | '16:9'
  | '9:16'
  | '1:1'
  | '4:5'
  | '4:3'
  | '2:3'
  | '21:9';

export type AspectFitMode = 'crop' | 'pad-dark' | 'pad-blur';

export type VideoToolPanel =
  | 'agent'
  | 'trim'
  | 'media'
  | 'text'
  | 'captions'
  | 'audio'
  | 'effects'
  | 'ratio'
  | 'speed'
  | 'brand';

export type ColorPreset = 'none' | 'cinema' | 'vivid' | 'warm' | 'crisp' | 'bw';

export type CaptionStylePreset = 'classic' | 'boxed' | 'karaoke' | 'minimal';
export type CaptionPosition = 'bottom' | 'center' | 'top';

export type VideoExportFormat = 'mp4' | 'webm' | 'mov' | 'gif' | 'mp3';
export type VideoResolutionTier = 'original' | '720p' | '1080p' | '4k';

export type StickerBadgeKind = 'none' | 'rec' | 'new' | 'tip' | 'verified' | 'arrow-down';

export type ClipMotionPreset = 'none' | 'ken-burns-in' | 'ken-burns-out' | 'pan-left' | 'pan-right';

export type AudioEqPreset = 'flat' | 'podcast-voice' | 'warm-bass' | 'crisp-treble';

export type MotionCardTemplate = 'editorial-intro' | 'social-hook' | 'end-cta';

export interface HardwareCodecCapability {
  h264Hardware: boolean;
  vp9Supported: boolean;
  av1Supported: boolean;
  webCodecsAvailable: boolean;
}

export interface MediaSourceAsset {
  id: string;
  name: string;
  file: File;
  url: string;
  kind: 'video' | 'image';
  durationSec: number;
  sizeBytes: number;
}

export type TimelineTrackKind = 'video' | 'audio';

export interface TimelineTrack {
  id: string;
  label: string;
  kind: TimelineTrackKind;
  muted?: boolean;
  locked?: boolean;
  hidden?: boolean;
}

export interface TimelineClip {
  id: string;
  sourceId: string;
  trackId?: string;
  timelineStartSec?: number;
  label: string;
  startSec: number;
  endSec: number;
  keep: boolean;
  speed?: number;
  motion?: ClipMotionPreset;
}

export interface PipOverlayLayer {
  file: File;
  url: string;
  name: string;
  kind: 'image' | 'video';
  corner: 'br' | 'bl' | 'tr' | 'tl' | 'center';
  scalePct: number;
  opacity: number;
  startSec: number;
  endSec: number;
}

export interface AudioTrackLayer {
  id: string;
  name: string;
  file: File;
  url: string;
  durationSec: number;
  volume: number;
  startOffsetSec: number;
  loop: boolean;
}

export interface TranscriptSegment {
  id?: string;
  startSec: number;
  endSec: number;
  text: string;
  excluded?: boolean;
  hasFiller?: boolean;
}

export interface CropMarginsPct {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface ColorAdjustments {
  preset: ColorPreset;
  brightness: number; // -0.35..0.35
  contrast: number;   // 0.6..1.6
  saturation: number; // 0..2.0
  fadeSec: number;    // 0..2.0
}

export interface ChromaKeyConfig {
  enabled: boolean;
  hexColor: string;
  similarity: number; // 0.05..0.45
  blend: number;      // 0.0..0.35
}

export interface BrandKitConfig {
  brandName: string;
  primaryColor: string;
  accentColor: string;
  watermarkEnabled: boolean;
  watermarkPosition: 'tr' | 'tl' | 'br' | 'bl';
  watermarkOpacity: number;
  logoDataUrl: string | null;
}

export interface ViralHighlightCandidate {
  id: string;
  label: string;
  startSec: number;
  endSec: number;
  score: number;
  energyScore: number;
  paceScore: number;
  hookScore: number;
  previewText: string;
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
