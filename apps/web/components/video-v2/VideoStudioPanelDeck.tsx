'use client';

import React, { useEffect, useState } from 'react';
import {
  Bot,
  Camera,
  Check,
  FlipHorizontal,
  FlipVertical,
  Flame,
  Loader2,
  Mic,
  Music,
  Palette,
  Plus,
  RotateCw,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { AdaptiveGlassButton, AdaptiveGlassTabs, AdaptiveRangeSlider } from '@/components/glass/AdaptiveGlass';
import TranscriptEditPane from './TranscriptEditPane';
import type {
  AspectFitMode,
  AspectGuide,
  AudioEqPreset,
  AudioTrackLayer,
  BrandKitConfig,
  CaptionPosition,
  CaptionStylePreset,
  ChromaKeyConfig,
  ClipMotionPreset,
  ColorAdjustments,
  ColorPreset,
  CropMarginsPct,
  MediaSourceAsset,
  MotionCardTemplate,
  PipOverlayLayer,
  StickerBadgeKind,
  TimelineClip,
  TranscriptSegment,
  VideoToolPanel,
  ViralHighlightCandidate,
} from './types';

export interface VideoStudioPanelDeckProps {
  activePanel: VideoToolPanel;
  // Project & clips
  sources: MediaSourceAsset[];
  clips: TimelineClip[];
  selectedClip: TimelineClip | null;
  durationSec: number;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>) => void;
  onDeleteClip: (id: string) => void;
  onAddSourceFiles: (files: FileList | File[], autoCompose?: boolean) => void;
  onAppendSourceToTimeline?: (sourceId: string) => void;
  // AI Agent + Magic Cut + Viral + Script
  aiBusy: boolean;
  aiLogs: string[];
  onRunAiPrompt: (prompt: string) => void;
  silenceThresholdDb: number;
  onChangeSilenceThresholdDb: (db: number) => void;
  onRunMagicCut: () => void;
  viralHighlights: ViralHighlightCandidate[];
  viralBusy: boolean;
  onScanViralHighlights: () => void;
  onApplyViralHighlight: (item: ViralHighlightCandidate) => void;
  generatedScript: string;
  scriptBusy: boolean;
  onGenerateScript: (topic: string, durationSec: number) => void;
  onSendScriptToTeleprompter: (script: string) => void;
  // Transform & Crop
  cropMargins: CropMarginsPct;
  onChangeCropMargins: (next: CropMarginsPct) => void;
  rotateDeg: number;
  onChangeRotateDeg: (deg: number) => void;
  flipH: boolean;
  onToggleFlipH: () => void;
  flipV: boolean;
  onToggleFlipV: () => void;
  // Aspect Ratio
  aspectGuide: AspectGuide;
  aspectFitMode: AspectFitMode;
  onChangeAspectGuide: (g: AspectGuide) => void;
  onChangeAspectFitMode: (m: AspectFitMode) => void;
  // Speed & FPS
  playbackSpeed: number;
  onChangePlaybackSpeed: (s: number) => void;
  reverseClip: boolean;
  onToggleReverseClip: () => void;
  targetFps: 0 | 24 | 30 | 60;
  onChangeTargetFps: (fps: 0 | 24 | 30 | 60) => void;
  // Effects & Chroma
  color: ColorAdjustments;
  onChangeColor: (next: ColorAdjustments) => void;
  chromaKey: ChromaKeyConfig;
  onChangeChromaKey: (next: ChromaKeyConfig) => void;
  // Graphics / Text / Stickers
  overlayText: string;
  onChangeOverlayText: (txt: string) => void;
  stickerBadge: StickerBadgeKind;
  onChangeStickerBadge: (s: StickerBadgeKind) => void;
  progressBarEnabled: boolean;
  onToggleProgressBar: () => void;
  visualizerEnabled: boolean;
  onToggleVisualizer: () => void;
  // Media / PiP / BG Removal
  pipLayer: PipOverlayLayer | null;
  onSetPipFile: (file: File) => void;
  onUpdatePipLayer: (patch: Partial<PipOverlayLayer>) => void;
  onClearPipLayer: () => void;
  bgRemoveBusy: boolean;
  onRemoveImageBgAsPip: (file: File) => void;
  // Audio / TTS / Royalty-free music
  muteAudio: boolean;
  onToggleMute: () => void;
  audioGain: number;
  onChangeAudioGain: (gain: number) => void;
  cleanAudio: boolean;
  onToggleCleanAudio: () => void;
  eqPreset: AudioEqPreset;
  onChangeEqPreset: (eq: AudioEqPreset) => void;
  motionCardBusy: boolean;
  onGenerateMotionCard: (template: MotionCardTemplate, headline: string, subtitle: string) => void;
  audioLayers: AudioTrackLayer[];
  onAddAudioFiles: (files: FileList | File[]) => void;
  onGenerateRoyaltyFreeAudio: (
    preset: 'lofi-beat' | 'ambient-pad' | 'upbeat-pulse' | 'cinematic-swell' | 'sfx-whoosh' | 'sfx-pop' | 'sfx-chime'
  ) => void;
  synthBusy: boolean;
  onUpdateAudioLayerVolume: (id: string, volume: number) => void;
  onRemoveAudioLayer: (id: string) => void;
  onOpenRecorder: () => void;
  // Captions / Transcript
  transcriptLines: TranscriptSegment[];
  transcribing: boolean;
  translating: boolean;
  showCaptions: boolean;
  burnCaptionsOnExport: boolean;
  captionStyle: CaptionStylePreset;
  captionPosition: CaptionPosition;
  onToggleShowCaptions: () => void;
  onToggleBurnCaptions: () => void;
  onChangeCaptionStyle: (s: CaptionStylePreset) => void;
  onChangeCaptionPosition: (p: CaptionPosition) => void;
  onSyncTranscript: () => void;
  onImportSubtitleText: (raw: string) => void;
  onEditLineText: (idx: number, next: string) => void;
  onCutTranscriptSegment: (idx: number) => void;
  onStripAllFillers: () => void;
  onTranslateLines: (lang: string) => void;
  onSeekTo: (sec: number) => void;
  onAddTranscriptSegment: (seg: TranscriptSegment, idx: number) => void;
  // Brand Kit
  brandKit: BrandKitConfig;
  onChangeBrandKit: (next: BrandKitConfig) => void;
}

const ROYALTY_FREE_PRESETS = [
  { id: 'lofi-beat', label: 'Lo-Fi Chill Beat (12s)' },
  { id: 'upbeat-pulse', label: 'Upbeat Tech Pulse (12s)' },
  { id: 'ambient-pad', label: 'Ambient Story Pad (12s)' },
  { id: 'cinematic-swell', label: 'Cinema Swell (12s)' },
  { id: 'sfx-whoosh', label: 'Transition Whoosh' },
  { id: 'sfx-pop', label: 'UI Pop SFX' },
  { id: 'sfx-chime', label: 'Success Chime SFX' },
] as const;

export default function VideoStudioPanelDeck(props: VideoStudioPanelDeckProps) {
  const { activePanel } = props;
  const [aiCommand, setAiCommand] = useState('');
  const [scriptTopic, setScriptTopic] = useState('');
  const [cardTemplate, setCardTemplate] = useState<MotionCardTemplate>('editorial-intro');
  const [cardHeadline, setCardHeadline] = useState('Chapter 01');
  const [cardSubtitle, setCardSubtitle] = useState('Edited locally in MUXARO Studio');
  const [ttsText, setTtsText] = useState('Welcome to MUXARO Studio — fast, private video editing in your browser.');
  const [ttsVoices, setTtsVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState('');
  const [ttsRate, setTtsRate] = useState(1.0);
  const [ttsPitch, setTtsPitch] = useState(1.0);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setTtsVoices(list);
      if (list.length > 0 && !selectedVoiceUri) {
        setSelectedVoiceUri(list[0].voiceURI);
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [selectedVoiceUri]);

  const handleAuditionTts = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !ttsText.trim()) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(ttsText.trim());
    const found = ttsVoices.find((v) => v.voiceURI === selectedVoiceUri);
    if (found) utter.voice = found;
    utter.rate = ttsRate;
    utter.pitch = ttsPitch;
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="space-y-3.5 text-xs text-content">
      {/* 1. AI EDITING AGENT, MAGIC CUT, VIRAL CLIPS & SCRIPT */}
      {activePanel === 'agent' && (
        <div className="space-y-3.5">
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-content">
              <Bot className="w-4 h-4 text-brand" aria-hidden="true" />
              <span>AI Editing Agent</span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!aiCommand.trim()) return;
                props.onRunAiPrompt(aiCommand.trim());
                setAiCommand('');
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={aiCommand}
                onChange={(e) => setAiCommand(e.target.value)}
                placeholder='e.g. "Add subtitles and format for Reels"'
                className="flex-1 min-w-0 px-2.5 py-2 rounded-xl border border-line bg-surface text-xs text-content focus:outline-none focus:border-brand"
              />
              <button
                type="submit"
                disabled={props.aiBusy || !aiCommand.trim()}
                className="px-3 py-2 rounded-xl bg-brand text-brand-fg font-semibold disabled:opacity-45 shrink-0"
              >
                {props.aiBusy ? <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" /> : 'Apply'}
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {[
                'Add subtitles & format for Reels',
                'Magic cut silence & clean audio',
                'Cinema look & speed 1.25x',
                'Find viral highlights',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => props.onRunAiPrompt(preset)}
                  className="px-2 py-1 rounded-lg border border-line bg-surface-elevated text-[11px] text-content-secondary hover:text-content hover:border-brand"
                >
                  {preset}
                </button>
              ))}
            </div>

            {props.aiLogs.length > 0 && (
              <div className="p-2 rounded-xl border border-line bg-surface-elevated space-y-1 text-[11px] text-content-secondary max-h-24 overflow-y-auto">
                {props.aiLogs.map((log, i) => (
                  <div key={i} className="flex items-start gap-1.5">
                    <Check className="w-3 h-3 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{log}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Magic Cut (Silence & Dead Air Removal) */}
          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold inline-flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                Magic Cut (Dead Air Removal)
              </span>
              <span className="font-mono text-[11px] text-content-secondary">{props.silenceThresholdDb} dB</span>
            </div>
            <input
              type="range"
              aria-label="Silence detection dB threshold"
              min={-55}
              max={-20}
              step={1}
              value={props.silenceThresholdDb}
              onChange={(e) => props.onChangeSilenceThresholdDb(Number(e.target.value))}
              className="w-full accent-brand"
            />
            <button
              type="button"
              onClick={props.onRunMagicCut}
              className="w-full py-2 rounded-xl bg-surface border border-line hover:border-brand font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>Auto-Cut Silent Pauses Now</span>
            </button>
          </div>

          {/* Viral Clip Finder */}
          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold inline-flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                Viral Clip Finder
              </span>
              <button
                type="button"
                disabled={props.viralBusy}
                onClick={props.onScanViralHighlights}
                className="px-2.5 py-1 rounded-lg bg-brand text-brand-fg text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
              >
                {props.viralBusy && <Loader2 className="w-3 h-3 motion-safe:animate-spin" />}
                <span>{props.viralBusy ? 'Scoring…' : 'Score Moments'}</span>
              </button>
            </div>
            {props.viralHighlights.length > 0 ? (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {props.viralHighlights.map((hl) => (
                  <div key={hl.id} className="p-2 rounded-lg border border-line bg-surface space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-content-secondary">
                        {hl.startSec}s–{hl.endSec}s
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-brand/15 text-brand font-mono text-[10px] font-bold">
                        Score {hl.score}/99
                      </span>
                    </div>
                    <p className="text-[11px] text-content line-clamp-2">{hl.previewText}</p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] text-content-secondary">
                        Energy {hl.energyScore} · Pace {hl.paceScore} · Hook {hl.hookScore}
                      </span>
                      <button
                        type="button"
                        onClick={() => props.onApplyViralHighlight(hl)}
                        className="px-2 py-0.5 rounded-md bg-brand text-brand-fg text-[10px] font-semibold"
                      >
                        Clip 9:16
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-content-secondary">
                Scans real audio energy peaks, speech tempo, and hook phrases to isolate top short-form highlights.
              </p>
            )}
          </div>

          {/* AI Script Writer */}
          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <span className="font-semibold block">AI Video Script Generator</span>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={scriptTopic}
                onChange={(e) => setScriptTopic(e.target.value)}
                placeholder="Topic or product pitch…"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-line bg-surface text-xs"
              />
              <button
                type="button"
                disabled={props.scriptBusy}
                onClick={() => props.onGenerateScript(scriptTopic, 30)}
                className="px-2.5 py-1.5 rounded-lg border border-line bg-surface font-semibold hover:border-brand"
              >
                {props.scriptBusy ? 'Writing…' : 'Draft'}
              </button>
            </div>
            {props.generatedScript && (
              <div className="space-y-1.5">
                <textarea
                  readOnly
                  value={props.generatedScript}
                  rows={4}
                  className="w-full p-2 rounded-lg border border-line bg-surface text-[11px] text-content leading-relaxed"
                />
                <button
                  type="button"
                  onClick={() => props.onSendScriptToTeleprompter(props.generatedScript)}
                  className="w-full py-1.5 rounded-lg bg-brand/12 border border-brand/30 text-brand font-semibold text-[11px]"
                >
                  Load into Studio Teleprompter
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. CLIP TRIM, FREEHAND CROP, 360° ROTATE & FLIP */}
      {activePanel === 'trim' && (
        <div className="space-y-3">
          {props.selectedClip ? (
            <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold truncate">{props.selectedClip.label}</span>
                {props.clips.length > 1 && (
                  <button
                    type="button"
                    onClick={() => props.onDeleteClip(props.selectedClip!.id)}
                    className="px-2 py-1 rounded-lg border border-line text-error hover:bg-error/10 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1 text-[11px] text-content-secondary">
                  <span>In (sec)</span>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={Math.max(0.1, props.selectedClip.endSec - 0.1)}
                    value={props.selectedClip.startSec}
                    onChange={(e) =>
                      props.onUpdateClip(props.selectedClip!.id, {
                        startSec: Math.max(0, Math.min(props.selectedClip!.endSec - 0.1, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface font-mono"
                  />
                </label>
                <label className="space-y-1 text-[11px] text-content-secondary">
                  <span>Out (sec)</span>
                  <input
                    type="number"
                    step="0.1"
                    min={props.selectedClip.startSec + 0.1}
                    max={props.durationSec || 9999}
                    value={props.selectedClip.endSec}
                    onChange={(e) =>
                      props.onUpdateClip(props.selectedClip!.id, {
                        endSec: Math.min(props.durationSec || 9999, Math.max(props.selectedClip!.startSec + 0.1, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface font-mono"
                  />
                </label>
              </div>
              <label className="block space-y-1 text-[11px] text-content-secondary">
                <span>Keyframe Camera Motion</span>
                <select
                  value={props.selectedClip.motion || 'none'}
                  onChange={(e) =>
                    props.onUpdateClip(props.selectedClip!.id, { motion: e.target.value as ClipMotionPreset })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface text-xs text-content"
                >
                  <option value="none">Static Camera (No Zoom)</option>
                  <option value="ken-burns-in">Ken Burns Zoom-In</option>
                  <option value="ken-burns-out">Ken Burns Zoom-Out</option>
                  <option value="pan-left">Slow Pan Left</option>
                  <option value="pan-right">Slow Pan Right</option>
                </select>
              </label>
            </div>
          ) : (
            <p className="text-content-secondary">Select any segment on the timeline to trim bounds.</p>
          )}

          {/* 360 Rotation & Mirror Flip */}
          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold">360° Rotate &amp; Flip</span>
              <span className="font-mono text-[11px] text-content-secondary">{props.rotateDeg}°</span>
            </div>
            <input
              type="range"
              aria-label="Rotation degrees"
              min={0}
              max={360}
              step={1}
              value={props.rotateDeg}
              onChange={(e) => props.onChangeRotateDeg(Number(e.target.value))}
              className="w-full accent-brand"
            />
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => props.onChangeRotateDeg((props.rotateDeg + 90) % 360)}
                className="px-2.5 py-1 rounded-lg border border-line bg-surface inline-flex items-center gap-1"
              >
                <RotateCw className="w-3 h-3" />
                <span>+90°</span>
              </button>
              <button
                type="button"
                onClick={props.onToggleFlipH}
                className={`px-2.5 py-1 rounded-lg border inline-flex items-center gap-1 ${
                  props.flipH ? 'border-brand bg-brand/12 text-brand' : 'border-line bg-surface'
                }`}
              >
                <FlipHorizontal className="w-3 h-3" />
                <span>Flip H</span>
              </button>
              <button
                type="button"
                onClick={props.onToggleFlipV}
                className={`px-2.5 py-1 rounded-lg border inline-flex items-center gap-1 ${
                  props.flipV ? 'border-brand bg-brand/12 text-brand' : 'border-line bg-surface'
                }`}
              >
                <FlipVertical className="w-3 h-3" />
                <span>Flip V</span>
              </button>
              {(props.rotateDeg !== 0 || props.flipH || props.flipV) && (
                <button
                  type="button"
                  onClick={() => props.onChangeRotateDeg(0)}
                  className="px-2 py-1 rounded-lg border border-line text-content-secondary"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Freehand Crop Insets */}
          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Freehand Frame Crop (%)</span>
              <button
                type="button"
                onClick={() => props.onChangeCropMargins({ top: 0, bottom: 0, left: 0, right: 0 })}
                className="text-[11px] text-brand hover:underline"
              >
                Reset
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['top', 'bottom', 'left', 'right'] as const).map((edge) => (
                <label key={edge} className="space-y-0.5 text-[11px] text-content-secondary capitalize">
                  <span>
                    {edge}: {props.cropMargins[edge]}%
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={35}
                    value={props.cropMargins[edge]}
                    onChange={(e) =>
                      props.onChangeCropMargins({ ...props.cropMargins, [edge]: Number(e.target.value) })
                    }
                    className="w-full accent-brand"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. MULTI-CLIP MEDIA, AUTO COMPOSE, PIP OVERLAY & AI BG REMOVER */}
      {activePanel === 'media' && (
        <div className="space-y-3">
          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Multi-Clip Project &amp; Auto-Compose</span>
              <span className="text-[11px] text-content-secondary">{props.sources.length} asset(s)</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="py-2 px-2.5 rounded-xl border border-line bg-surface hover:border-brand text-center font-semibold cursor-pointer inline-flex items-center justify-center gap-1">
                <Plus className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                <span>Add Clips / Photos</span>
                <input
                  type="file"
                  multiple
                  accept="video/*,image/*"
                  className="sr-only"
                  onChange={(e) => {
                    if (e.target.files?.length) props.onAddSourceFiles(e.target.files, false);
                    e.currentTarget.value = '';
                  }}
                />
              </label>

              <label className="py-2 px-2.5 rounded-xl bg-brand text-brand-fg text-center font-semibold cursor-pointer inline-flex items-center justify-center gap-1">
                <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>AI Auto Compose</span>
                <input
                  type="file"
                  multiple
                  accept="video/*,image/*"
                  className="sr-only"
                  onChange={(e) => {
                    if (e.target.files?.length) props.onAddSourceFiles(e.target.files, true);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
            </div>
            <p className="text-[11px] text-content-secondary">
              Auto Compose arranges multiple videos/photos with rhythmic fades and adds a royalty-free music bed automatically.
            </p>

            {props.sources.length > 0 && props.onAppendSourceToTimeline && (
              <div className="space-y-1.5 pt-1 border-t border-line-subtle">
                <span className="text-[10px] font-semibold text-content-secondary uppercase tracking-wider block">
                  Project Assets
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {props.sources.map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => props.onAppendSourceToTimeline?.(src.id)}
                      className="px-2 py-1 rounded-lg border border-line bg-surface hover:border-brand text-[11px] font-medium inline-flex items-center gap-1 max-w-full"
                    >
                      <Plus className="w-3 h-3 text-brand shrink-0" aria-hidden="true" />
                      <span className="truncate max-w-[140px]">{src.name}</span>
                      <span className="font-mono text-[10px] text-content-tertiary shrink-0">
                        {src.durationSec.toFixed(0)}s
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Picture-in-Picture / Logo Overlay */}
          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Picture-in-Picture (PiP) Overlay</span>
              {props.pipLayer && (
                <button type="button" onClick={props.onClearPipLayer} className="text-[11px] text-error hover:underline">
                  Remove PiP
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="py-2 px-2 rounded-lg border border-line bg-surface text-center font-medium cursor-pointer inline-flex items-center justify-center gap-1">
                <Upload className="w-3.5 h-3.5 text-brand" />
                <span>Upload PiP Media</span>
                <input
                  type="file"
                  accept="video/*,image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) props.onSetPipFile(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              <label className="py-2 px-2 rounded-lg border border-line bg-surface text-center font-medium cursor-pointer inline-flex items-center justify-center gap-1">
                {props.bgRemoveBusy ? (
                  <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin text-brand" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-brand" />
                )}
                <span>AI BG Remove Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={props.bgRemoveBusy}
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) props.onRemoveImageBgAsPip(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
            </div>

            {props.pipLayer && (
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap gap-1">
                  {(['tl', 'tr', 'bl', 'br', 'center'] as const).map((corner) => (
                    <button
                      key={corner}
                      type="button"
                      onClick={() => props.onUpdatePipLayer({ corner })}
                      className={`px-2 py-1 rounded-md border text-[10px] font-mono uppercase ${
                        props.pipLayer?.corner === corner ? 'border-brand bg-brand/15 text-brand' : 'border-line bg-surface'
                      }`}
                    >
                      {corner}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-content-secondary">
                  <label>
                    Scale ({props.pipLayer.scalePct}%)
                    <input
                      type="range"
                      min={15}
                      max={50}
                      value={props.pipLayer.scalePct}
                      onChange={(e) => props.onUpdatePipLayer({ scalePct: Number(e.target.value) })}
                      className="w-full accent-brand"
                    />
                  </label>
                  <label>
                    Opacity ({Math.round(props.pipLayer.opacity * 100)}%)
                    <input
                      type="range"
                      min={20}
                      max={100}
                      value={Math.round(props.pipLayer.opacity * 100)}
                      onChange={(e) => props.onUpdatePipLayer({ opacity: Number(e.target.value) / 100 })}
                      className="w-full accent-brand"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. TEXT, LOWER-THIRDS, STICKERS, PROGRESS BAR & AUDIO VISUALIZER */}
      {activePanel === 'text' && (
        <div className="space-y-3">
          <label className="block font-semibold text-content">
            Lower-Third Headline Banner
            <input
              type="text"
              value={props.overlayText}
              onChange={(e) => props.onChangeOverlayText(e.target.value)}
              placeholder="e.g. Step 1: Remove pauses in 1 click"
              className="mt-1.5 w-full px-3 py-2 rounded-xl border border-line bg-surface text-xs text-content focus:outline-none focus:border-brand"
            />
          </label>

          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2.5">
            <span className="font-semibold block">Motion &amp; Creator Overlays</span>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Top Reading Progress Bar</span>
              <input
                type="checkbox"
                checked={props.progressBarEnabled}
                onChange={props.onToggleProgressBar}
                className="accent-brand"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Live Audio Waveform Visualizer</span>
              <input
                type="checkbox"
                checked={props.visualizerEnabled}
                onChange={props.onToggleVisualizer}
                className="accent-brand"
              />
            </label>
          </div>

          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <span className="font-semibold block">Animated Intro / Outro Motion Card</span>
            <select
              aria-label="Motion card template"
              value={cardTemplate}
              onChange={(e) => setCardTemplate(e.target.value as MotionCardTemplate)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface text-xs"
            >
              <option value="editorial-intro">Editorial Intro Title (2.2s)</option>
              <option value="social-hook">Social Hook Card (2.2s)</option>
              <option value="end-cta">Subscribe / Next CTA Card (2.2s)</option>
            </select>
            <input
              type="text"
              value={cardHeadline}
              onChange={(e) => setCardHeadline(e.target.value)}
              placeholder="Card headline"
              className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface text-xs"
            />
            <input
              type="text"
              value={cardSubtitle}
              onChange={(e) => setCardSubtitle(e.target.value)}
              placeholder="Card subtitle"
              className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface text-xs"
            />
            <button
              type="button"
              disabled={props.motionCardBusy}
              onClick={() => props.onGenerateMotionCard(cardTemplate, cardHeadline, cardSubtitle)}
              className="w-full py-2 rounded-xl bg-brand text-brand-fg font-semibold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {props.motionCardBusy && <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" />}
              <span>{props.motionCardBusy ? 'Rendering Card…' : 'Insert Animated Title Clip'}</span>
            </button>
          </div>

          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <span className="font-semibold block">Corner Sticker Badge</span>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'none', label: 'None' },
                  { id: 'rec', label: 'REC LIVE' },
                  { id: 'new', label: 'NEW' },
                  { id: 'tip', label: 'PRO TIP' },
                  { id: 'verified', label: 'VERIFIED' },
                  { id: 'arrow-down', label: 'WATCH BELOW' },
                ] as const
              ).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => props.onChangeStickerBadge(b.id)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                    props.stickerBadge === b.id ? 'border-brand bg-brand text-brand-fg' : 'border-line bg-surface'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. CAPTIONS & TRANSCRIPT EDITING */}
      {activePanel === 'captions' && (
        <TranscriptEditPane
          lines={props.transcriptLines}
          transcribing={props.transcribing}
          translating={props.translating}
          showCaptions={props.showCaptions}
          burnCaptionsOnExport={props.burnCaptionsOnExport}
          captionStyle={props.captionStyle}
          captionPosition={props.captionPosition}
          onToggleShowCaptions={props.onToggleShowCaptions}
          onToggleBurnCaptions={props.onToggleBurnCaptions}
          onChangeCaptionStyle={props.onChangeCaptionStyle}
          onChangeCaptionPosition={props.onChangeCaptionPosition}
          onSyncTranscript={props.onSyncTranscript}
          onImportSubtitleText={props.onImportSubtitleText}
          onEditLineText={props.onEditLineText}
          onCutTranscriptSegment={props.onCutTranscriptSegment}
          onStripAllFillers={props.onStripAllFillers}
          onTranslateLines={props.onTranslateLines}
          onSeekTo={props.onSeekTo}
          onAddSegment={props.onAddTranscriptSegment}
        />
      )}

      {/* 6. AUDIO MIXER, CLEANER, VOICEOVER TTS & ROYALTY-FREE TRACKS */}
      {activePanel === 'audio' && (
        <div className="space-y-3">
          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <AdaptiveGlassButton
                size="sm"
                material={props.muteAudio ? 'tinted' : 'clear'}
                onClick={props.onToggleMute}
                icon={props.muteAudio ? <VolumeX aria-hidden="true" /> : <Volume2 className="text-brand" aria-hidden="true" />}
                iconPosition="start"
                className={props.muteAudio ? 'bg-rose-600/15 text-rose-600 dark:text-rose-400 border border-rose-500/30' : ''}
              >
                <span>{props.muteAudio ? 'Main Audio Muted' : 'Main Audio On'}</span>
              </AdaptiveGlassButton>

              <span className="font-mono text-content tabular-nums">{props.audioGain.toFixed(2)}x</span>
            </div>

            {!props.muteAudio && (
              <AdaptiveRangeSlider
                min={0.2}
                max={2.4}
                step={0.1}
                value={props.audioGain}
                onChange={props.onChangeAudioGain}
                size="sm"
                showValue={false}
              />
            )}

            <label className="flex items-center justify-between pt-1 cursor-pointer">
              <span className="font-medium">AI Noise Suppress &amp; Loudnorm</span>
              <input
                type="checkbox"
                checked={props.cleanAudio}
                onChange={props.onToggleCleanAudio}
                className="accent-brand"
              />
            </label>

            <label className="flex items-center justify-between gap-2 pt-1">
              <span className="font-medium">Audio Equalizer Preset</span>
              <select
                aria-label="Audio EQ preset"
                value={props.eqPreset}
                onChange={(e) => props.onChangeEqPreset(e.target.value as AudioEqPreset)}
                className="px-2 py-1 rounded-lg border border-line bg-surface text-[11px]"
              >
                <option value="flat">Flat (Original)</option>
                <option value="podcast-voice">Podcast Voice Clarity</option>
                <option value="warm-bass">Warm Bass Cinema</option>
                <option value="crisp-treble">Bright Crisp Hook</option>
              </select>
            </label>
          </div>

          {/* Add Music / Voiceover / Royalty-Free Synth */}
          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold inline-flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5 text-brand" />
                Background Music &amp; Voiceover
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={props.onOpenRecorder}
                  className="px-2 py-1 rounded-lg bg-brand text-brand-fg text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Camera className="w-3 h-3" />
                  <span>Record Voice</span>
                </button>
                <label className="px-2 py-1 rounded-lg border border-line bg-surface text-[11px] font-medium cursor-pointer inline-flex items-center gap-1">
                  <Upload className="w-3 h-3" />
                  <span>Upload MP3/WAV</span>
                  <input
                    type="file"
                    accept="audio/*"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      if (e.target.files?.length) props.onAddAudioFiles(e.target.files);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {ROYALTY_FREE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={props.synthBusy}
                  onClick={() => props.onGenerateRoyaltyFreeAudio(p.id)}
                  className="px-2 py-1 rounded-lg border border-line bg-surface hover:border-brand text-[11px] inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3 text-brand" />
                  <span>{p.label}</span>
                </button>
              ))}
            </div>

            {props.audioLayers.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {props.audioLayers.map((layer) => (
                  <div key={layer.id} className="p-2 rounded-lg border border-line bg-surface flex items-center gap-2">
                    <span className="text-[11px] font-medium truncate flex-1">{layer.name}</span>
                    <input
                      type="range"
                      aria-label={`Volume for ${layer.name}`}
                      min={0.05}
                      max={1.5}
                      step={0.05}
                      value={layer.volume}
                      onChange={(e) => props.onUpdateAudioLayerVolume(layer.id, Number(e.target.value))}
                      className="w-20 accent-brand"
                    />
                    <button
                      type="button"
                      onClick={() => props.onRemoveAudioLayer(layer.id)}
                      aria-label={`Remove ${layer.name}`}
                      className="text-error p-1"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Native Multi-Voice TTS Audition Studio */}
          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <span className="font-semibold flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5 text-brand" />
              Text-to-Speech Voiceover Preview ({ttsVoices.length} OS voices)
            </span>
            <textarea
              rows={2}
              value={ttsText}
              onChange={(e) => setTtsText(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface text-[11px]"
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select TTS voice"
                value={selectedVoiceUri}
                onChange={(e) => setSelectedVoiceUri(e.target.value)}
                className="flex-1 min-w-[140px] px-2 py-1.5 rounded-lg border border-line bg-surface text-[11px]"
              >
                {ttsVoices.length === 0 ? (
                  <option value="">System Default Voice</option>
                ) : (
                  ttsVoices.slice(0, 45).map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                onClick={handleAuditionTts}
                className="px-2.5 py-1.5 rounded-lg bg-brand text-brand-fg font-semibold text-[11px]"
              >
                Speak
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-content-secondary">
              <label>
                Pace ({ttsRate.toFixed(1)}x)
                <input
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.1}
                  value={ttsRate}
                  onChange={(e) => setTtsRate(Number(e.target.value))}
                  className="w-full accent-brand"
                />
              </label>
              <label>
                Pitch ({ttsPitch.toFixed(1)})
                <input
                  type="range"
                  min={0.6}
                  max={1.5}
                  step={0.1}
                  value={ttsPitch}
                  onChange={(e) => setTtsPitch(Number(e.target.value))}
                  className="w-full accent-brand"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* 7. EFFECTS, COLOR GRADE & CHROMA KEY */}
      {activePanel === 'effects' && (
        <div className="space-y-3">
          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <span className="font-semibold block">Color Filters &amp; AI Enhancer</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'none', label: 'Natural' },
                  { id: 'cinema', label: 'Cinema' },
                  { id: 'vivid', label: 'Vivid' },
                  { id: 'warm', label: 'Warm' },
                  { id: 'crisp', label: 'Crisp HD' },
                  { id: 'bw', label: 'Noir B&W' },
                ] as Array<{ id: ColorPreset; label: string }>
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => props.onChangeColor({ ...props.color, preset: preset.id })}
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold ${
                    props.color.preset === preset.id
                      ? 'border-brand bg-brand text-brand-fg'
                      : 'border-line bg-surface'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1 text-[11px] text-content-secondary">
              <label>
                Brightness ({props.color.brightness.toFixed(2)})
                <input
                  type="range"
                  min={-0.3}
                  max={0.3}
                  step={0.02}
                  value={props.color.brightness}
                  onChange={(e) => props.onChangeColor({ ...props.color, brightness: Number(e.target.value) })}
                  className="w-full accent-brand"
                />
              </label>
              <label>
                Contrast ({props.color.contrast.toFixed(2)})
                <input
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.04}
                  value={props.color.contrast}
                  onChange={(e) => props.onChangeColor({ ...props.color, contrast: Number(e.target.value) })}
                  className="w-full accent-brand"
                />
              </label>
              <label>
                Saturation ({props.color.saturation.toFixed(2)})
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={props.color.saturation}
                  onChange={(e) => props.onChangeColor({ ...props.color, saturation: Number(e.target.value) })}
                  className="w-full accent-brand"
                />
              </label>
              <label>
                Fade In/Out ({props.color.fadeSec.toFixed(1)}s)
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.1}
                  value={props.color.fadeSec}
                  onChange={(e) => props.onChangeColor({ ...props.color, fadeSec: Number(e.target.value) })}
                  className="w-full accent-brand"
                />
              </label>
            </div>
          </div>

          {/* Green Screen Chroma Key */}
          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <label className="flex items-center justify-between font-semibold cursor-pointer">
              <span>Chroma Key (Green / Blue Screen)</span>
              <input
                type="checkbox"
                checked={props.chromaKey.enabled}
                onChange={() => props.onChangeChromaKey({ ...props.chromaKey, enabled: !props.chromaKey.enabled })}
                className="accent-brand"
              />
            </label>
            {props.chromaKey.enabled && (
              <div className="space-y-2 pt-1 text-[11px] text-content-secondary">
                <div className="flex items-center gap-2">
                  <span>Key Color</span>
                  <input
                    type="color"
                    value={props.chromaKey.hexColor}
                    onChange={(e) => props.onChangeChromaKey({ ...props.chromaKey, hexColor: e.target.value })}
                    className="w-7 h-6 rounded border border-line cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => props.onChangeChromaKey({ ...props.chromaKey, hexColor: '#00FF00' })}
                    className="px-2 py-0.5 rounded border border-line bg-surface"
                  >
                    Green
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onChangeChromaKey({ ...props.chromaKey, hexColor: '#0044FF' })}
                    className="px-2 py-0.5 rounded border border-line bg-surface"
                  >
                    Blue
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label>
                    Similarity ({props.chromaKey.similarity.toFixed(2)})
                    <input
                      type="range"
                      min={0.05}
                      max={0.45}
                      step={0.02}
                      value={props.chromaKey.similarity}
                      onChange={(e) => props.onChangeChromaKey({ ...props.chromaKey, similarity: Number(e.target.value) })}
                      className="w-full accent-brand"
                    />
                  </label>
                  <label>
                    Blend ({props.chromaKey.blend.toFixed(2)})
                    <input
                      type="range"
                      min={0}
                      max={0.35}
                      step={0.02}
                      value={props.chromaKey.blend}
                      onChange={(e) => props.onChangeChromaKey({ ...props.chromaKey, blend: Number(e.target.value) })}
                      className="w-full accent-brand"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 8. ASPECT RATIO PRESETS */}
      {activePanel === 'ratio' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {(
              [
                { id: 'original', label: 'Original' },
                { id: '9:16', label: '9:16 Reels' },
                { id: '16:9', label: '16:9 YouTube' },
                { id: '1:1', label: '1:1 Square' },
                { id: '4:5', label: '4:5 IG Feed' },
                { id: '4:3', label: '4:3 Classic' },
                { id: '2:3', label: '2:3 Pin' },
                { id: '21:9', label: '21:9 Cinema' },
              ] as Array<{ id: AspectGuide; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => props.onChangeAspectGuide(opt.id)}
                className={`py-2 px-2 rounded-lg border text-[11px] font-semibold ${
                  props.aspectGuide === opt.id ? 'border-brand bg-brand text-brand-fg' : 'border-line bg-surface-elevated'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <span className="font-semibold block">Framing Fit Mode</span>
            <AdaptiveGlassTabs<AspectFitMode>
              aria-label="Aspect framing mode"
              size="sm"
              value={props.aspectFitMode}
              onValueChange={props.onChangeAspectFitMode}
              highlightClassName="bg-white dark:bg-zinc-800 shadow-sm"
              options={[
                { value: 'crop', label: 'Crop to Fill' },
                { value: 'pad-dark', label: 'Fit (Cinema Pad)' },
                { value: 'pad-blur', label: 'Blur Pad' },
              ]}
            />
          </div>
        </div>
      )}

      {/* 9. SPEED, REVERSE & FPS */}
      {activePanel === 'speed' && (
        <div className="space-y-3">
          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Playback Speed</span>
              <span className="font-mono text-brand font-bold">{props.playbackSpeed}x</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => props.onChangePlaybackSpeed(sp)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-semibold ${
                    Math.abs(props.playbackSpeed - sp) < 0.02
                      ? 'border-brand bg-brand text-brand-fg'
                      : 'border-line bg-surface'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2.5">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="font-medium">Reverse Video &amp; Audio</span>
              <input
                type="checkbox"
                checked={props.reverseClip}
                onChange={props.onToggleReverseClip}
                className="accent-brand"
              />
            </label>

            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">Target Frame Rate</span>
              <div className="flex gap-1">
                {([0, 24, 30, 60] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => props.onChangeTargetFps(f)}
                    className={`px-2 py-1 rounded-md border text-[11px] font-mono ${
                      props.targetFps === f ? 'border-brand bg-brand text-brand-fg' : 'border-line bg-surface'
                    }`}
                  >
                    {f === 0 ? 'Src' : `${f}fps`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 10. BRAND KIT */}
      {activePanel === 'brand' && (
        <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2.5">
          <div className="flex items-center gap-1.5 font-semibold">
            <Palette className="w-4 h-4 text-brand" />
            <span>Team &amp; Creator Brand Kit</span>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] text-content-secondary">Brand Name</span>
            <input
              type="text"
              value={props.brandKit.brandName}
              onChange={(e) => props.onChangeBrandKit({ ...props.brandKit, brandName: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface text-xs"
            />
          </label>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <label className="flex items-center gap-2">
              <input
                type="color"
                value={props.brandKit.primaryColor}
                onChange={(e) => props.onChangeBrandKit({ ...props.brandKit, primaryColor: e.target.value })}
                className="w-7 h-6 rounded border border-line cursor-pointer"
              />
              <span>Primary Accent</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="color"
                value={props.brandKit.accentColor}
                onChange={(e) => props.onChangeBrandKit({ ...props.brandKit, accentColor: e.target.value })}
                className="w-7 h-6 rounded border border-line cursor-pointer"
              />
              <span>Secondary Color</span>
            </label>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={props.brandKit.watermarkEnabled}
                onChange={(e) => props.onChangeBrandKit({ ...props.brandKit, watermarkEnabled: e.target.checked })}
                className="accent-brand"
              />
              <span>Show Corner Watermark</span>
            </label>

            <label className="px-2.5 py-1 rounded-lg border border-line bg-surface text-[11px] cursor-pointer hover:border-brand">
              <span>Upload Logo</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      props.onChangeBrandKit({ ...props.brandKit, logoDataUrl: reader.result, watermarkEnabled: true });
                    }
                  };
                  reader.readAsDataURL(f);
                }}
              />
            </label>
          </div>

          {props.brandKit.watermarkEnabled && (
            <div className="grid grid-cols-2 gap-2 text-[11px] text-content-secondary">
              <select
                value={props.brandKit.watermarkPosition}
                onChange={(e) =>
                  props.onChangeBrandKit({
                    ...props.brandKit,
                    watermarkPosition: e.target.value as BrandKitConfig['watermarkPosition'],
                  })
                }
                className="px-2 py-1 rounded-lg border border-line bg-surface"
              >
                <option value="tr">Top Right</option>
                <option value="tl">Top Left</option>
                <option value="br">Bottom Right</option>
                <option value="bl">Bottom Left</option>
              </select>
              <label>
                Opacity ({Math.round(props.brandKit.watermarkOpacity * 100)}%)
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={Math.round(props.brandKit.watermarkOpacity * 100)}
                  onChange={(e) =>
                    props.onChangeBrandKit({ ...props.brandKit, watermarkOpacity: Number(e.target.value) / 100 })
                  }
                  className="w-full accent-brand"
                />
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
