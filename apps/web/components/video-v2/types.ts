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
  | 'animate'
  | 'effects'
  | 'ratio'
  | 'speed'
  | 'brand';

export type ColorPreset = 'none' | 'cinema' | 'vivid' | 'warm' | 'crisp' | 'bw';

export type ColorLutPreset =
  | 'none'
  | 'teal-orange'
  | 'kodachrome'
  | 'fuji-velvia'
  | 'cyberpunk'
  | 'editorial'
  | 'bleach-bypass'
  | 'film-fade'
  | 'warm-daylight'
  | 'night-lift';

export type VisualFxStyle =
  | 'none'
  | 'vignette'
  | 'film-grain'
  | 'bloom'
  | 'chromatic-rgb'
  | 'halftone'
  | 'neon-outline'
  | 'cyan-outline'
  | 'frosted-glass'
  | 'ink-bleed'
  | 'cinematic-depth'
  | 'light-leak-fx'
  | 'vhs-tape'
  | 'crt-scanlines'
  | 'pixelate';

export type ClipAnimationPhase =
  | 'none'
  | 'fade'
  | 'zoom-in'
  | 'zoom-out'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'spring-pop'
  | 'spin-in'
  | 'blur-in'
  | 'glitch-in';

export type QuickMotionStyle = 'none' | 'punch' | 'push' | 'shake' | 'hype' | 'smooth-zoom' | 'handheld';

export type ClipTransitionType =
  | 'none'
  | 'fade'
  | 'zoom'
  | 'flash'
  | 'wipe-left'
  | 'wipe-right'
  | 'wipe-up'
  | 'blur'
  | 'split'
  | 'glitch'
  | 'whip-pan'
  | 'light-leak'
  | 'iris-glow'
  | 'swirl'
  | 'cinematic-zoom';

export type SpeedRampPreset = 'none' | 'hero-ramp' | 'bullet-time' | 'fast-in-slow-out' | 'jump-pulse';

export interface KeyframeTransform {
  timeSec: number;
  scale?: number;
  xPct?: number;
  yPct?: number;
  rotationDeg?: number;
  opacity?: number;
}

export interface ClipAnimationConfig {
  inId: ClipAnimationPhase;
  inDurationSec: number;
  outId: ClipAnimationPhase;
  outDurationSec: number;
  quickStyle: QuickMotionStyle;
}

export interface ClipTransitionConfig {
  type: ClipTransitionType;
  durationSec: number;
}

export interface CalloutOverlay {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  style: 'pill' | 'neon' | 'editorial' | 'alert';
  yPct: number;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  appliedActions?: string[];
  timestamp: number;
}

export interface ViralityDimensionScore {
  key: string;
  label: string;
  score: number;
  note: string;
}

export interface ViralityAuditResult {
  overallScore: number;
  verdict: string;
  summary: string;
  dimensions: ViralityDimensionScore[];
  strengths: string[];
  improvements: string[];
  recommendedPrompt?: string;
}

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
  keyframes?: KeyframeTransform[];
  animation?: ClipAnimationConfig;
  transitionOut?: ClipTransitionConfig;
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
  temperature?: number; // -1..1
  tint?: number;        // -1..1
  highlights?: number;  // -1..1
  shadows?: number;     // -1..1
  vignette?: number;    // 0..1
  grain?: number;       // 0..1
  sharpness?: number;   // 0..2
  fxStyle?: VisualFxStyle;
  fxIntensity?: number; // 0..1
  lutPreset?: ColorLutPreset;
  customLutName?: string;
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
