'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Film,
  KeyRound,
  Minimize2,
  Monitor,
  Redo2,
  Scissors,
  Sparkles,
  Subtitles,
  Undo2,
  UploadCloud,
  Wand2,
} from 'lucide-react';
import { ArtifactResultCard, BottomSheet, ExecutionTimeline, TopBar } from '@/components/ds';
import { AdaptiveGlassButton } from '@/components/glass/AdaptiveGlass';
import {
  createStandaloneAudioBuffer,
  decodeAudioFile,
  detectAudioSilenceRegions,
} from '@/lib/audio/audio-engine';
import { executeUnifiedModelTurn, getSavedAiMode } from '@/lib/ai/model-router';
import { getBrowserOfflineWhisper } from '@/lib/ai/speech-engine';
import { FFmpegWorkerClient } from '@/lib/ffmpeg/ffmpeg-client';
import { assessDeviceMemoryGuardrail } from '@/lib/media/processing-capabilities';
import { removeBackgroundOp } from '@/lib/image/image-worker-ops';
import { saveOrShareArtifact } from '@/lib/native-bridge';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import { sanitizeFilenameStem } from '@/lib/pdf/errors';
import { saveWorkspaceOutput } from '@/lib/pdf/workspace';
import { parseSubtitlesToCues, probeLocalMediaDurationSec } from '@/lib/tier1-local';
import { probeVideoFileHasAudio } from '@/lib/video/speaker-coach';
import {
  computeTimelineDurationSec,
  DEFAULT_TIMELINE_TRACKS,
  ensureTimelinePlacements,
  getClipDurationSec,
  moveClipOnTimeline,
  razorSplitClipAtTime,
  rippleCloseTrackGaps,
  trimClipEdgeOnTimeline,
} from '@/lib/video/timeline-math';
import {
  buildKeepSpansFromSilences,
  buildStructuredFallbackScript,
  buildVideoStudioFfmpegArgs,
  computeAudioWaveformBars,
  computeViralHighlights,
  DEFAULT_BRAND_KIT,
  loadBrandKit,
  mapCaptionYExpr,
  parseAiEditPrompt,
  probeHardwareExportCapabilities,
  renderMotionGraphicCardWebm,
  renderOverlayCanvasPng,
  resolveStickerBadgeText,
  saveBrandKit,
  stripFillerPhrases,
  synthesizeRoyaltyFreeWav,
} from '@/lib/video/video-studio-engine';
import {
  buildDeterministicDirectorPlan,
  buildQuickMotionKeyframes,
  buildVideoDirectorSystemPrompt,
  computeLocalViralityAudit,
  DEFAULT_CLIP_ANIMATION,
  sanitizeAndNormalizeDirectorPlan,
  type DirectorEditPlan,
} from '@/lib/video/studio-effects-and-ai';
import MagneticTimeline, { type TimelineToolMode } from './MagneticTimeline';
import ProjectMediaBin from './ProjectMediaBin';
import StudioRecorderModal from './StudioRecorderModal';
import { STUDIO_TOOL_TABS } from './VideoBottomToolbar';
import VideoBottomToolbar from './VideoBottomToolbar';
import VideoPreviewStage from './VideoPreviewStage';
import VideoStudioPanelDeck from './VideoStudioPanelDeck';
import type {
  AiChatMessage,
  AspectFitMode,
  AspectGuide,
  AudioEqPreset,
  AudioTrackLayer,
  BrandKitConfig,
  CalloutOverlay,
  CaptionPosition,
  CaptionStylePreset,
  ChromaKeyConfig,
  ClipTransitionType,
  ColorAdjustments,
  CropMarginsPct,
  HardwareCodecCapability,
  MediaSourceAsset,
  MotionCardTemplate,
  PipOverlayLayer,
  SpeedRampPreset,
  StickerBadgeKind,
  TimelineClip,
  TimelineTrack,
  TranscriptSegment,
  VideoExportFormat,
  VideoRenderResult,
  VideoResolutionTier,
  VideoToolPanel,
  ViralityAuditResult,
  ViralHighlightCandidate,
} from './types';

const VIDEO_WORKFLOW_PILLS = [
  { href: '/tools/video-trimmer', label: 'Quick Trim', icon: Scissors },
  { href: '/tools/video-compressor', label: 'Compress Video', icon: Minimize2 },
  { href: '/tools/subtitle-burner', label: 'Burn Subtitles', icon: Subtitles },
  { href: '/tools/video-silence-remover', label: 'Silence Remover', icon: Sparkles },
  { href: '/tools/screen-recorder', label: 'Screen Recorder', icon: Monitor },
  { href: '/tools/video-to-gif', label: 'Video to GIF', icon: Film },
] as const;

async function resampleTo16kMono(audioBuf: AudioBuffer): Promise<Float32Array> {
  const off = new OfflineAudioContext(1, Math.max(1, Math.floor(audioBuf.duration * 16000)), 16000);
  const mono = createStandaloneAudioBuffer(1, audioBuf.length, audioBuf.sampleRate);
  const dst = mono.getChannelData(0);
  const srcChan = audioBuf.getChannelData(0);
  for (let s = 0; s < audioBuf.length; s += 1) dst[s] = srcChan[s];
  const src = off.createBufferSource();
  src.buffer = mono;
  src.connect(off.destination);
  src.start(0);
  const resampled = await off.startRendering();
  return resampled.getChannelData(0);
}

async function runStudioAiPrompt(systemPrompt: string, userPrompt: string): Promise<string> {
  const res = await executeUnifiedModelTurn({
    mode: getSavedAiMode(),
    systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
    tools: [],
  });
  return res.text?.trim() || '';
}

async function dataUrlToPngBlob(dataUrl: string): Promise<Blob | null> {
  try {
    const res = await fetch(dataUrl);
    return await res.blob();
  } catch {
    return null;
  }
}

export default function VideoStudioShell() {
  const { artifact, setArtifactFromFile } = useOpenedArtifact();
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoPickerRef = useRef<HTMLInputElement>(null);
  const activeUrlsRef = useRef<string[]>([]);

  // Premiere Multi-Track Media Bin & History
  const [sources, setSources] = useState<MediaSourceAsset[]>([]);
  const [sourceAudioFlags, setSourceAudioFlags] = useState<Record<string, boolean>>({});
  const [tracks, setTracks] = useState<TimelineTrack[]>(DEFAULT_TIMELINE_TRACKS);
  const [clips, setClips] = useState<TimelineClip[]>([]);
  const [clipUndoStack, setClipUndoStack] = useState<TimelineClip[][]>([]);
  const [clipRedoStack, setClipRedoStack] = useState<TimelineClip[][]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);

  // Premiere Timeline Mode
  const [toolMode, setToolMode] = useState<TimelineToolMode>('select');
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [memoryGuardrailMsg, setMemoryGuardrailMsg] = useState<string | null>(null);

  // Studio Inspector Active Panel
  const [activePanel, setActivePanel] = useState<VideoToolPanel>('agent');
  const [recorderOpen, setRecorderOpen] = useState(false);
  const [launchDragActive, setLaunchDragActive] = useState(false);

  // Transform, Crop, Speed & Ratio
  const [aspectGuide, setAspectGuide] = useState<AspectGuide>('original');
  const [aspectFitMode, setAspectFitMode] = useState<AspectFitMode>('crop');
  const [cropMargins, setCropMargins] = useState<CropMarginsPct>({ top: 0, bottom: 0, left: 0, right: 0 });
  const [rotateDeg, setRotateDeg] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [speedRamp, setSpeedRamp] = useState<SpeedRampPreset>('none');
  const [reverseClip, setReverseClip] = useState(false);
  const [targetFps, setTargetFps] = useState<0 | 24 | 30 | 60>(0);

  // Color & Chroma Key FX
  const [color, setColor] = useState<ColorAdjustments>({
    preset: 'none',
    brightness: 0,
    contrast: 1,
    saturation: 1,
    fadeSec: 0,
  });
  const [chromaKey, setChromaKey] = useState<ChromaKeyConfig>({
    enabled: false,
    hexColor: '#00FF00',
    similarity: 0.2,
    blend: 0.08,
  });

  // Graphics, PiP, Brand Kit
  const [overlayText, setOverlayText] = useState('');
  const [stickerBadge, setStickerBadge] = useState<StickerBadgeKind>('none');
  const [progressBarEnabled, setProgressBarEnabled] = useState(false);
  const [visualizerEnabled, setVisualizerEnabled] = useState(false);
  const [pipLayer, setPipLayer] = useState<PipOverlayLayer | null>(null);
  const [bgRemoveBusy, setBgRemoveBusy] = useState(false);
  const [brandKit, setBrandKit] = useState<BrandKitConfig>(DEFAULT_BRAND_KIT);

  // Audio, Silence & Waveform
  const [muteAudio, setMuteAudio] = useState(false);
  const [audioGain, setAudioGain] = useState(1.0);
  const [cleanAudio, setCleanAudio] = useState(false);
  const [duckBgmUnderVoice, setDuckBgmUnderVoice] = useState(true);
  const [eqPreset, setEqPreset] = useState<AudioEqPreset>('flat');
  const [motionCardBusy, setMotionCardBusy] = useState(false);
  const [hardwareCaps, setHardwareCaps] = useState<HardwareCodecCapability | null>(null);
  const [audioLayers, setAudioLayers] = useState<AudioTrackLayer[]>([]);
  const [synthBusy, setSynthBusy] = useState(false);
  const [waveformBars, setWaveformBars] = useState<number[]>([]);
  const [decodedAudioBuffer, setDecodedAudioBuffer] = useState<AudioBuffer | null>(null);
  const [silenceThresholdDb, setSilenceThresholdDb] = useState(-38);

  // Transcript / Captions / AI Agent
  const [transcriptLines, setTranscriptLines] = useState<TranscriptSegment[]>([]);
  const [transcribing, setTranscribing] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [burnCaptionsOnExport, setBurnCaptionsOnExport] = useState(true);
  const [captionStyle, setCaptionStyle] = useState<CaptionStylePreset>('boxed');
  const [captionPosition, setCaptionPosition] = useState<CaptionPosition>('bottom');

  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([]);
  const [aiLogs, setAiLogs] = useState<string[]>([]);
  const [calloutOverlays, setCalloutOverlays] = useState<CalloutOverlay[]>([]);
  const [viralityAudit, setViralityAudit] = useState<ViralityAuditResult | null>(null);
  const [viralityBusy, setViralityBusy] = useState(false);
  const [aiKeyGateOpen, setAiKeyGateOpen] = useState(false);
  const [aiConnectionLabel, setAiConnectionLabel] = useState('Offline Smart AI');
  const [aiSnapshotStack, setAiSnapshotStack] = useState<
    Array<{
      aspectGuide: AspectGuide;
      aspectFitMode: AspectFitMode;
      playbackSpeed: number;
      color: ColorAdjustments;
      showCaptions: boolean;
      burnCaptionsOnExport: boolean;
      captionStyle: CaptionStylePreset;
      captionPosition: CaptionPosition;
      overlayText: string;
      stickerBadge: StickerBadgeKind;
      progressBarEnabled: boolean;
      visualizerEnabled: boolean;
      cleanAudio: boolean;
      eqPreset: AudioEqPreset;
      clips: TimelineClip[];
      callouts: CalloutOverlay[];
    }>
  >([]);
  const [viralHighlights, setViralHighlights] = useState<ViralHighlightCandidate[]>([]);
  const [viralBusy, setViralBusy] = useState(false);
  const [generatedScript, setGeneratedScript] = useState('');
  const [scriptBusy, setScriptBusy] = useState(false);
  const [teleprompterScript, setTeleprompterScript] = useState('');

  // Export Modal & Progress
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<VideoExportFormat>('mp4');
  const [resolutionTier, setResolutionTier] = useState<VideoResolutionTier>('1080p');
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<VideoRenderResult | null>(null);

  useEffect(() => {
    setBrandKit(loadBrandKit());
    void probeHardwareExportCapabilities().then(setHardwareCaps).catch(() => {});
    return () => {
      for (const u of activeUrlsRef.current) {
        try {
          URL.revokeObjectURL(u);
        } catch {}
      }
      activeUrlsRef.current = [];
    };
  }, []);

  const placedClips = useMemo(() => ensureTimelinePlacements(clips), [clips]);
  const timelineTotalDuration = useMemo(
    () => computeTimelineDurationSec(placedClips, sources[0]?.durationSec || 6),
    [placedClips, sources]
  );

  // Resolve clip currently under the playhead (prioritizing non-hidden track clips)
  const activeMonitorClip = useMemo(() => {
    const visibleTrackIds = new Set(tracks.filter((t) => t.kind === 'video' && !t.hidden).map((t) => t.id));
    const matches = placedClips.filter((c) => {
      if (!c.keep || !visibleTrackIds.has(c.trackId || 'V1')) return false;
      const tStart = c.timelineStartSec ?? 0;
      const tEnd = tStart + getClipDurationSec(c);
      return currentTime >= tStart - 0.05 && currentTime <= tEnd + 0.05;
    });
    if (matches.length) {
      // Highest track priority (V2 above V1)
      return matches[matches.length - 1];
    }
    return placedClips.find((c) => c.id === selectedClipId) || placedClips[0] || null;
  }, [placedClips, tracks, currentTime, selectedClipId]);

  const primarySource = useMemo(() => {
    if (activeMonitorClip) {
      const found = sources.find((s) => s.id === activeMonitorClip.sourceId);
      if (found) return found;
    }
    return sources[0] || null;
  }, [activeMonitorClip, sources]);

  const keptClips = useMemo(() => placedClips.filter((c) => c.keep && c.endSec - c.startSec > 0.08), [placedClips]);
  const selectedClip = placedClips.find((c) => c.id === selectedClipId) || placedClips[0] || null;

  // Virtual image/still playback rAF clock (smoothly advances playhead for PNG slides or photo sequences)
  useEffect(() => {
    if (!playing || primarySource?.kind !== 'image') return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      setCurrentTime((prev) => {
        const next = prev + dt * playbackSpeed;
        if (next >= timelineTotalDuration) {
          setPlaying(false);
          return timelineTotalDuration;
        }
        return Number(next.toFixed(3));
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, primarySource?.kind, playbackSpeed, timelineTotalDuration]);

  const pushClipsWithUndo = (updater: (prev: TimelineClip[]) => TimelineClip[]) => {
    setClips((prev) => {
      setClipUndoStack((hist) => [...hist.slice(-24), prev]);
      setClipRedoStack([]);
      return updater(prev);
    });
  };

  const handleUndoClips = () => {
    setClipUndoStack((hist) => {
      if (!hist.length) return hist;
      const last = hist[hist.length - 1];
      setClipRedoStack((r) => [...r.slice(-24), clips]);
      setClips(last);
      return hist.slice(0, -1);
    });
  };

  const handleRedoClips = () => {
    setClipRedoStack((hist) => {
      if (!hist.length) return hist;
      const next = hist[hist.length - 1];
      setClipUndoStack((u) => [...u.slice(-24), clips]);
      setClips(next);
      return hist.slice(0, -1);
    });
  };

  const ingestFiles = async (fileList: FileList | File[], replaceExisting: boolean, autoCompose = false) => {
    const incoming = Array.from(fileList);
    if (!incoming.length) return;
    setErrorMsg(null);
    setResult(null);

    const incomingTotalBytes = incoming.reduce((sum, f) => sum + f.size, 0);
    const guardrail = assessDeviceMemoryGuardrail(incomingTotalBytes, 'ffmpeg');
    setMemoryGuardrailMsg(guardrail.level === 'warn' ? guardrail.message : null);

    const newAssets: MediaSourceAsset[] = [];
    const newAudioFlags: Record<string, boolean> = {};

    for (let i = 0; i < incoming.length; i += 1) {
      const f = incoming[i];
      const isImg = f.type.startsWith('image/');
      const url = URL.createObjectURL(f);
      activeUrlsRef.current.push(url);
      const id = `src-${Date.now()}-${i}`;
      let dur = isImg ? 4 : ((await probeLocalMediaDurationSec(f).catch(() => 10)) ?? 10);
      if (!Number.isFinite(dur) || dur <= 0.1) dur = 6;
      const safeDur = Number(dur.toFixed(2));
      const hasAud = isImg ? false : await probeVideoFileHasAudio(f);
      newAssets.push({
        id,
        name: f.name,
        file: f,
        url,
        kind: isImg ? 'image' : 'video',
        durationSec: safeDur,
        sizeBytes: f.size,
      });
      newAudioFlags[id] = hasAud;
    }

    const firstVideo = newAssets.find((a) => a.kind === 'video') || newAssets[0];
    if (firstVideo) {
      setArtifactFromFile(firstVideo.file, 'video', '/tools/video-editor');
    }

    if (replaceExisting) {
      setSources(newAssets);
      setSourceAudioFlags(newAudioFlags);
      setTracks(DEFAULT_TIMELINE_TRACKS);
      setTranscriptLines([]);
      setViralHighlights([]);
      setCurrentTime(0);
      setPlaying(false);
    } else {
      setSources((prev) => [...prev, ...newAssets]);
      setSourceAudioFlags((prev) => ({ ...prev, ...newAudioFlags }));
    }

    let cursor = replaceExisting
      ? 0
      : placedClips
          .filter((c) => (c.trackId || 'V1') === 'V1')
          .reduce((m, c) => Math.max(m, (c.timelineStartSec ?? 0) + getClipDurationSec(c)), 0);

    const createdClips: TimelineClip[] = newAssets.map((a, idx) => {
      const endSec = autoCompose && a.durationSec > 4.5 ? 3.5 : a.durationSec;
      const item: TimelineClip = {
        id: `clip-${Date.now()}-${idx}`,
        sourceId: a.id,
        trackId: 'V1',
        timelineStartSec: Number(cursor.toFixed(2)),
        label: a.name.replace(/\.[^.]+$/, '').slice(0, 20) || `Clip ${idx + 1}`,
        startSec: 0,
        endSec,
        keep: true,
      };
      cursor += endSec;
      return item;
    });

    if (replaceExisting) {
      setClips(createdClips);
      setClipUndoStack([]);
      setClipRedoStack([]);
      setSelectedClipId(createdClips[0]?.id || null);
    } else {
      pushClipsWithUndo((prev) => [...prev, ...createdClips]);
      if (createdClips[0]) setSelectedClipId(createdClips[0].id);
    }

    if (autoCompose) {
      setColor((c) => ({ ...c, preset: 'vivid', fadeSec: 0.4 }));
      setProgressBarEnabled(true);
      try {
        const bgTrack = await synthesizeRoyaltyFreeWav('upbeat-pulse');
        const audUrl = URL.createObjectURL(bgTrack);
        activeUrlsRef.current.push(audUrl);
        setAudioLayers((prev) => [
          ...prev,
          { id: `auto-${Date.now()}`, name: 'Auto-Compose Music Bed', file: bgTrack, url: audUrl, durationSec: 12, volume: 0.35, startOffsetSec: 0, loop: true },
        ]);
        setAiLogs((l) => [`Auto-Composed ${newAssets.length} clip(s) with transitions & music.`, ...l.slice(0, 5)]);
      } catch {}
    }

    if (firstVideo && firstVideo.kind === 'video' && firstVideo.sizeBytes <= 45 * 1024 * 1024) {
      void decodeAudioFile(firstVideo.file)
        .then((buf) => {
          setDecodedAudioBuffer(buf);
          setWaveformBars(computeAudioWaveformBars(buf, 96));
        })
        .catch(() => {
          setDecodedAudioBuffer(null);
          setWaveformBars([]);
        });
    } else {
      setDecodedAudioBuffer(null);
      setWaveformBars([]);
    }
  };

  useEffect(() => {
    if (sources.length === 0 && artifact?.file && artifact.domain === 'video') {
      void ingestFiles([artifact.file], true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  const seekTo = (sec: number) => {
    const safe = Math.max(0, Math.min(timelineTotalDuration || 9999, sec));
    setCurrentTime(safe);
    if (videoRef.current && primarySource?.kind === 'video') {
      const localOffset = activeMonitorClip
        ? Math.max(0, safe - (activeMonitorClip.timelineStartSec ?? 0) + activeMonitorClip.startSec)
        : safe;
      videoRef.current.currentTime = Math.min(primarySource.durationSec, localOffset);
    }
  };

  const togglePlay = () => {
    if (primarySource?.kind === 'image') {
      setPlaying((p) => !p);
      return;
    }
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  };

  const splitAtPlayhead = () => {
    const t = Number(currentTime.toFixed(2));
    const targetClip =
      placedClips.find((c) => {
        const s = c.timelineStartSec ?? 0;
        const e = s + getClipDurationSec(c);
        return t > s + 0.12 && t < e - 0.12 && (c.id === selectedClipId || true);
      }) || selectedClip;
    if (!targetClip) return;
    pushClipsWithUndo((prev) => {
      const res = razorSplitClipAtTime(prev, targetClip.id, t);
      if (res.selectedNewId) setSelectedClipId(res.selectedNewId);
      return res.nextClips;
    });
  };

  const handleDeleteClip = (clipId: string) => {
    if (placedClips.length <= 1) return;
    pushClipsWithUndo((prev) => prev.filter((c) => c.id !== clipId));
    if (selectedClipId === clipId) {
      const fallback = placedClips.find((c) => c.id !== clipId);
      setSelectedClipId(fallback?.id || null);
    }
  };

  // Global Premiere Keyboard Shortcuts
  useEffect(() => {
    if (!sources.length) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'v' || e.key === 'V') {
        setToolMode('select');
      } else if (e.key === 'c' || e.key === 'C') {
        setToolMode('razor');
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        splitAtPlayhead();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedClipId && placedClips.length > 1) {
          e.preventDefault();
          handleDeleteClip(selectedClipId);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleRedoClips();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedoClips();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndoClips();
      } else if (e.key === 'ArrowLeft' || e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        seekTo(currentTime - (e.key === 'ArrowLeft' ? 1 : 2));
      } else if (e.key === 'ArrowRight' || e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        seekTo(currentTime + (e.key === 'ArrowRight' ? 1 : 2));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources.length, currentTime, selectedClipId, placedClips.length, primarySource?.kind]);

  const handleSyncTranscript = async () => {
    const vidSrc = primarySource?.kind === 'video' ? primarySource : sources.find((s) => s.kind === 'video');
    if (!vidSrc || transcribing) return;
    setTranscribing(true);
    setErrorMsg(null);
    try {
      const buf = decodedAudioBuffer || (await decodeAudioFile(vidSrc.file));
      if (!decodedAudioBuffer) {
        setDecodedAudioBuffer(buf);
        setWaveformBars(computeAudioWaveformBars(buf, 96));
      }
      const pcm = await resampleTo16kMono(buf);
      const whisper = await getBrowserOfflineWhisper();
      if (!whisper) throw new Error('Offline Whisper model unavailable. Retry online once to cache weights.');

      const chunkSamples = 18 * 16000;
      const out: TranscriptSegment[] = [];
      for (let i = 0; i * chunkSamples < pcm.length; i += 1) {
        const start = i * chunkSamples;
        const end = Math.min(pcm.length, start + chunkSamples);
        const txt = await whisper(pcm.subarray(start, end));
        if (txt.trim()) {
          out.push({
            id: `tx-${i}-${Date.now()}`,
            startSec: Number((start / 16000).toFixed(2)),
            endSec: Number((end / 16000).toFixed(2)),
            text: txt.trim(),
          });
        }
      }
      setTranscriptLines(out);
      setShowCaptions(true);
      setAiLogs((l) => [`Transcribed ${out.length} caption segments cleanly.`, ...l.slice(0, 5)]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Transcript generation failed.');
    } finally {
      setTranscribing(false);
    }
  };

  const handleMagicCut = async () => {
    const vidSrc = primarySource?.kind === 'video' ? primarySource : sources.find((s) => s.kind === 'video');
    if (!vidSrc) return;
    setErrorMsg(null);
    try {
      const buf = decodedAudioBuffer || (await decodeAudioFile(vidSrc.file));
      if (!decodedAudioBuffer) {
        setDecodedAudioBuffer(buf);
        setWaveformBars(computeAudioWaveformBars(buf, 96));
      }
      const silences = detectAudioSilenceRegions(buf, { thresholdDb: silenceThresholdDb, minSilenceSec: 0.45 });
      if (!silences.length) {
        setAiLogs((l) => [`No silent gaps quieter than ${silenceThresholdDb} dB detected.`, ...l.slice(0, 5)]);
        return;
      }
      const spans = buildKeepSpansFromSilences(vidSrc.durationSec, silences, 0.08);
      let cursor = 0;
      pushClipsWithUndo(() =>
        spans.map((sp, i) => {
          const item: TimelineClip = {
            id: `mcut-${Date.now()}-${i}`,
            sourceId: vidSrc.id,
            trackId: 'V1',
            timelineStartSec: Number(cursor.toFixed(2)),
            label: `Spoken ${i + 1}`,
            startSec: sp.startSec,
            endSec: sp.endSec,
            keep: true,
          };
          cursor += sp.endSec - sp.startSec;
          return item;
        })
      );
      setAiLogs((l) => [`Magic Cut removed ${silences.length} silent pause(s) into ${spans.length} clean clips.`, ...l.slice(0, 5)]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Magic Cut could not decode audio.');
    }
  };

  const handleScanViralHighlights = async () => {
    const vidSrc = primarySource?.kind === 'video' ? primarySource : sources.find((s) => s.kind === 'video');
    if (!vidSrc || viralBusy) return;
    setViralBusy(true);
    setErrorMsg(null);
    try {
      const buf = decodedAudioBuffer || (await decodeAudioFile(vidSrc.file));
      const pcm = buf.getChannelData(0);
      const ranked = computeViralHighlights(pcm, buf.sampleRate, transcriptLines, 18);
      setViralHighlights(ranked);
      if (ranked.length) {
        setAiLogs((l) => [`Scored ${ranked.length} viral clip candidates (Top score ${ranked[0].score}/99).`, ...l.slice(0, 5)]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Viral clip analysis failed.');
    } finally {
      setViralBusy(false);
    }
  };

  const applyDirectorPlan = (plan: DirectorEditPlan): string[] => {
    setAiSnapshotStack((prev) => [
      ...prev.slice(-12),
      {
        aspectGuide,
        aspectFitMode,
        playbackSpeed,
        color,
        showCaptions,
        burnCaptionsOnExport,
        captionStyle,
        captionPosition,
        overlayText,
        stickerBadge,
        progressBarEnabled,
        visualizerEnabled,
        cleanAudio,
        eqPreset,
        clips,
        callouts: calloutOverlays,
      },
    ]);

    const actions: string[] = [];
    if (plan.aspectGuide) {
      setAspectGuide(plan.aspectGuide);
      actions.push(`Aspect ${plan.aspectGuide}`);
    }
    if (plan.aspectFitMode) {
      setAspectFitMode(plan.aspectFitMode);
    }
    if (plan.playbackSpeed) {
      setPlaybackSpeed(plan.playbackSpeed);
      actions.push(`Speed ${plan.playbackSpeed}x`);
    }
    if (plan.colorPreset || plan.lutPreset || plan.fxStyle || plan.vignette !== undefined || plan.grain !== undefined) {
      setColor((c) => ({
        ...c,
        ...(plan.colorPreset ? { preset: plan.colorPreset } : {}),
        ...(plan.lutPreset ? { lutPreset: plan.lutPreset, customLutName: undefined } : {}),
        ...(plan.fxStyle ? { fxStyle: plan.fxStyle } : {}),
        ...(plan.fxIntensity !== undefined ? { fxIntensity: plan.fxIntensity } : {}),
        ...(plan.vignette !== undefined ? { vignette: plan.vignette } : {}),
        ...(plan.grain !== undefined ? { grain: plan.grain } : {}),
      }));
      if (plan.lutPreset && plan.lutPreset !== 'none') actions.push(`LUT: ${plan.lutPreset}`);
      else if (plan.colorPreset && plan.colorPreset !== 'none') actions.push(`Look: ${plan.colorPreset}`);
      if (plan.fxStyle && plan.fxStyle !== 'none') actions.push(`FX: ${plan.fxStyle}`);
    }
    if (plan.captionStyle) {
      setCaptionStyle(plan.captionStyle);
      actions.push(`Captions: ${plan.captionStyle}`);
    }
    if (plan.captionPosition) setCaptionPosition(plan.captionPosition);
    if (plan.burnCaptions !== undefined) {
      setShowCaptions(plan.burnCaptions);
      setBurnCaptionsOnExport(plan.burnCaptions);
    }
    if (plan.cleanAudio !== undefined) {
      setCleanAudio(plan.cleanAudio);
      if (plan.cleanAudio) actions.push('Clean Audio');
    }
    if (plan.duckBgm !== undefined) {
      setDuckBgmUnderVoice(plan.duckBgm);
      if (plan.duckBgm) actions.push('Duck BGM');
    }
    if (plan.speedRamp) {
      setSpeedRamp(plan.speedRamp);
      actions.push(`Ramp: ${plan.speedRamp}`);
    }
    if (plan.eqPreset) setEqPreset(plan.eqPreset);
    if (plan.overlayText) {
      setOverlayText(plan.overlayText);
      actions.push('Banner Text');
    }
    if (plan.stickerBadge) setStickerBadge(plan.stickerBadge);
    if (plan.progressBarEnabled !== undefined) setProgressBarEnabled(plan.progressBarEnabled);
    if (plan.visualizerEnabled !== undefined) setVisualizerEnabled(plan.visualizerEnabled);
    if (plan.callouts.length > 0) {
      setCalloutOverlays(plan.callouts);
      actions.push(`${plan.callouts.length} Callout${plan.callouts.length === 1 ? '' : 's'}`);
    }

    if (plan.quickMotion || plan.animationIn || plan.animationOut || plan.transitionOut) {
      pushClipsWithUndo((prev) =>
        prev.map((clip, idx) => {
          const clipDur = getClipDurationSec(clip);
          const cueTimes = transcriptLines
            .filter((l) => !l.excluded && l.startSec >= (clip.timelineStartSec ?? 0))
            .map((l) => Number((l.startSec - (clip.timelineStartSec ?? 0)).toFixed(2)));
          const nextAnim = {
            ...DEFAULT_CLIP_ANIMATION,
            ...(clip.animation || {}),
            ...(plan.quickMotion ? { quickStyle: plan.quickMotion } : {}),
            ...(plan.animationIn ? { inId: plan.animationIn } : {}),
            ...(plan.animationOut ? { outId: plan.animationOut } : {}),
          };
          const nextKeyframes = plan.quickMotion
            ? buildQuickMotionKeyframes(plan.quickMotion, clipDur, cueTimes)
            : clip.keyframes;
          const nextTrans =
            plan.transitionOut && idx < prev.length - 1
              ? { type: plan.transitionOut, durationSec: clip.transitionOut?.durationSec || 0.45 }
              : clip.transitionOut;
          return {
            ...clip,
            animation: nextAnim,
            keyframes: nextKeyframes,
            transitionOut: nextTrans,
          };
        })
      );
      if (plan.quickMotion && plan.quickMotion !== 'none') actions.push(`Motion: ${plan.quickMotion}`);
      if (plan.animationIn && plan.animationIn !== 'none') actions.push(`In: ${plan.animationIn}`);
      if (plan.transitionOut && plan.transitionOut !== 'none') actions.push(`Trans: ${plan.transitionOut}`);
    }

    if (plan.runTranscribe) void handleSyncTranscript();
    if (plan.runMagicCut) {
      void handleMagicCut();
      actions.push('Magic Cut');
    }
    return actions;
  };

  const handleUndoAiEdit = () => {
    setAiSnapshotStack((prev) => {
      if (!prev.length) return prev;
      const snap = prev[prev.length - 1];
      setAspectGuide(snap.aspectGuide);
      setAspectFitMode(snap.aspectFitMode);
      setPlaybackSpeed(snap.playbackSpeed);
      setColor(snap.color);
      setShowCaptions(snap.showCaptions);
      setBurnCaptionsOnExport(snap.burnCaptionsOnExport);
      setCaptionStyle(snap.captionStyle);
      setCaptionPosition(snap.captionPosition);
      setOverlayText(snap.overlayText);
      setStickerBadge(snap.stickerBadge);
      setProgressBarEnabled(snap.progressBarEnabled);
      setVisualizerEnabled(snap.visualizerEnabled);
      setCleanAudio(snap.cleanAudio);
      setEqPreset(snap.eqPreset);
      setClips(snap.clips);
      setCalloutOverlays(snap.callouts);
      return prev.slice(0, -1);
    });
  };

  const handleRunViralityAudit = async () => {
    setViralityBusy(true);
    try {
      const local = computeLocalViralityAudit({
        durationSec: timelineTotalDuration,
        clips: placedClips,
        transcriptLines,
        showCaptions,
        aspectGuide,
        cleanAudio,
        progressBarEnabled,
      });
      setViralityAudit(local);

      if (getSavedAiMode() !== 'tier0-offline') {
        const snippet = transcriptLines
          .filter((l) => !l.excluded && l.text.trim())
          .slice(0, 8)
          .map((l) => `[${l.startSec.toFixed(1)}s] ${l.text}`)
          .join('\n');
        const reply = await runStudioAiPrompt(
          'Rate short-form retention briefly in 2 sharp bullet tips and return JSON {"verdict":"...","tips":["...","..."]} only.',
          `Duration: ${timelineTotalDuration.toFixed(1)}s, Aspect: ${aspectGuide}, Captions: ${transcriptLines.length}\nTranscript:\n${snippet || 'Visual-only video'}`
        ).catch(() => '');
        const match = reply.match(/\{[\s\S]*\}/);
        if (match) {
          try {
            const parsed = JSON.parse(match[0]) as { verdict?: string; tips?: string[] };
            setViralityAudit((prev) =>
              prev
                ? {
                    ...prev,
                    verdict: parsed.verdict ? String(parsed.verdict).slice(0, 32) : prev.verdict,
                    improvements: Array.isArray(parsed.tips) && parsed.tips.length ? parsed.tips.slice(0, 3) : prev.improvements,
                  }
                : prev
            );
          } catch {}
        }
      }
    } finally {
      setViralityBusy(false);
    }
  };

  const handleRunAiPrompt = async (prompt: string) => {
    setAiBusy(true);
    setErrorMsg(null);
    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: prompt,
      timestamp: Date.now(),
    };
    setAiMessages((prev) => [...prev.slice(-14), userMsg]);

    try {
      const hasLiveAi = getSavedAiMode() !== 'tier0-offline';
      let directorPlan: DirectorEditPlan | null = null;
      let rawModelNote = '';

      if (hasLiveAi) {
        try {
          const cuesContext = transcriptLines
            .filter((l) => !l.excluded && l.text.trim())
            .slice(0, 14)
            .map((l) => `[${l.startSec.toFixed(1)}-${l.endSec.toFixed(1)}s] ${l.text}`)
            .join('\n');
          const replyText = await runStudioAiPrompt(
            buildVideoDirectorSystemPrompt(timelineTotalDuration),
            `User edit request: "${prompt}"\nCurrent state: clips=${keptClips.length}, aspect=${aspectGuide}, speed=${playbackSpeed}x\nTranscript:\n${cuesContext || 'No speech transcript yet.'}`
          );
          if (replyText) {
            directorPlan = sanitizeAndNormalizeDirectorPlan(replyText, timelineTotalDuration);
            if (!directorPlan) rawModelNote = replyText;
          }
        } catch {
          // Graceful fallback to deterministic multi-pass engine below
        }
      }

      if (!directorPlan) {
        const deterministic = buildDeterministicDirectorPlan(prompt, timelineTotalDuration);
        const ruleActions = parseAiEditPrompt(prompt);
        const appliedRules: string[] = [];

        if (ruleActions.length > 0) {
          for (const act of ruleActions) {
            appliedRules.push(act.summary);
            if (act.type === 'set_aspect') deterministic.aspectGuide = act.value;
            else if (act.type === 'set_speed') deterministic.playbackSpeed = act.value;
            else if (act.type === 'set_mute') setMuteAudio(act.value);
            else if (act.type === 'set_color_preset') deterministic.colorPreset = act.value;
            else if (act.type === 'set_fade') setColor((c) => ({ ...c, fadeSec: act.value }));
            else if (act.type === 'set_progress_bar') deterministic.progressBarEnabled = act.value;
            else if (act.type === 'set_visualizer') deterministic.visualizerEnabled = act.value;
            else if (act.type === 'set_audio_clean') deterministic.cleanAudio = act.value;
            else if (act.type === 'set_burn_captions') deterministic.burnCaptions = act.value;
            else if (act.type === 'set_export_format') setExportFormat(act.value);
            else if (act.type === 'set_overlay') deterministic.overlayText = act.value;
            else if (act.type === 'run_transcribe') deterministic.runTranscribe = true;
            else if (act.type === 'run_magic_cut') deterministic.runMagicCut = true;
            else if (act.type === 'run_viral_highlights') void handleScanViralHighlights();
          }
        }

        const dirApplied = applyDirectorPlan(deterministic);
        const mergedBadges = Array.from(new Set([...dirApplied, ...appliedRules]));
        const assistantText =
          rawModelNote && !mergedBadges.length
            ? rawModelNote.slice(0, 260)
            : mergedBadges.length
              ? deterministic.summary
              : 'No direct parameter changed. Try "Crazy viral edit", "Teal & Orange LUT", "Glitch transition", or add an AI API key above.';

        setAiMessages((prev) => [
          ...prev.slice(-14),
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: assistantText,
            appliedActions: mergedBadges,
            timestamp: Date.now(),
          },
        ]);
        if (mergedBadges.length) setAiLogs((l) => [...mergedBadges, ...l.slice(0, 6)]);
        return;
      }

      const appliedBadges = applyDirectorPlan(directorPlan);
      setAiMessages((prev) => [
        ...prev.slice(-14),
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: directorPlan!.summary,
          appliedActions: appliedBadges,
          timestamp: Date.now(),
        },
      ]);
      setAiLogs((l) => [directorPlan!.summary, ...l.slice(0, 6)]);
    } finally {
      setAiBusy(false);
    }
  };

  const handleGenerateScript = async (topic: string, dur: number) => {
    setScriptBusy(true);
    try {
      const replyText = await runStudioAiPrompt(
        'You write crisp, conversion-focused short video scripts with [HOOK], [BODY], and [CTA] timestamps under 90 words.',
        `Write a ${dur}-second video script about: ${topic || 'creating engaging tutorials in MUXARO'}.`
      );
      if (replyText) {
        setGeneratedScript(replyText);
        return;
      }
      setGeneratedScript(buildStructuredFallbackScript(topic, dur));
    } catch {
      setGeneratedScript(buildStructuredFallbackScript(topic, dur));
    } finally {
      setScriptBusy(false);
    }
  };

  const handleTranslateLines = async (targetLang: string) => {
    if (!transcriptLines.length || translating) return;
    setTranslating(true);
    setErrorMsg(null);
    try {
      const numbered = transcriptLines.map((l, i) => `${i + 1}|${l.text}`).join('\n');
      const replyText = await runStudioAiPrompt(
        'Translate subtitle lines accurately while preserving the exact "index|translated text" line format with no extra commentary.',
        `Translate into ${targetLang}:\n${numbered}`
      );
      if (!replyText) {
        throw new Error('Configure an AI API key or local Ollama/WebGPU model in AI Settings to translate captions.');
      }
      const mapped = new Map<number, string>();
      for (const row of replyText.split('\n')) {
        const bar = row.indexOf('|');
        if (bar > 0) {
          const idx = Number(row.slice(0, bar).trim()) - 1;
          const text = row.slice(bar + 1).trim();
          if (Number.isInteger(idx) && text) mapped.set(idx, text);
        }
      }
      if (mapped.size === 0) {
        throw new Error('Translation model returned unexpected format. Check AI provider configuration.');
      }
      setTranscriptLines((prev) =>
        prev.map((l, idx) => (mapped.has(idx) ? { ...l, text: mapped.get(idx)! } : l))
      );
      setAiLogs((l) => [`Translated ${mapped.size} caption line(s) to ${targetLang}.`, ...l.slice(0, 5)]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Configure a local or cloud AI model in AI Settings to run translation.'
      );
    } finally {
      setTranslating(false);
    }
  };

  const handleCutTranscriptSegment = (idx: number) => {
    const seg = transcriptLines[idx];
    if (!seg || !primarySource) return;
    const nextExcluded = !seg.excluded;
    setTranscriptLines((prev) => prev.map((l, i) => (i === idx ? { ...l, excluded: nextExcluded } : l)));

    pushClipsWithUndo((prev) => {
      let current = ensureTimelinePlacements(prev);
      for (const cutT of [seg.startSec, seg.endSec]) {
        const hit = current.find((c) => {
          const s = c.timelineStartSec ?? 0;
          const e = s + getClipDurationSec(c);
          return cutT > s + 0.08 && cutT < e - 0.08;
        });
        if (hit) {
          current = razorSplitClipAtTime(current, hit.id, cutT).nextClips;
        }
      }
      return current.map((c) => {
        const s = c.timelineStartSec ?? 0;
        const mid = s + getClipDurationSec(c) / 2;
        if (mid >= seg.startSec && mid <= seg.endSec) {
          return { ...c, keep: !nextExcluded };
        }
        return c;
      });
    });
  };

  const handleRemoveImageBgAsPip = async (imgFile: File) => {
    setBgRemoveBusy(true);
    setErrorMsg(null);
    try {
      const cutout = await removeBackgroundOp(imgFile, imgFile.name, imgFile.size, {
        engine: 'ai-neural',
        backdropMode: 'transparent',
      });
      const cutoutFile = new File([cutout.bytes], `${sanitizeFilenameStem(imgFile.name)}-cutout.png`, {
        type: cutout.mimeType || 'image/png',
      });
      const url = URL.createObjectURL(cutoutFile);
      activeUrlsRef.current.push(url);
      setPipLayer({
        file: cutoutFile,
        url,
        name: cutoutFile.name,
        kind: 'image',
        corner: 'br',
        scalePct: 28,
        opacity: 1,
        startSec: 0,
        endSec: timelineTotalDuration || 30,
      });
      setAiLogs((l) => [`Removed background from ${imgFile.name} & added transparent PiP layer.`, ...l.slice(0, 5)]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Background removal failed.');
    } finally {
      setBgRemoveBusy(false);
    }
  };

  const handleDropSourceAsset = (sourceId: string, trackId: string, timelineSec: number) => {
    const src = sources.find((s) => s.id === sourceId);
    if (!src) return;
    const id = `drop-${Date.now()}`;
    pushClipsWithUndo((prev) => [
      ...prev,
      {
        id,
        sourceId: src.id,
        trackId,
        timelineStartSec: Math.max(0, Number(timelineSec.toFixed(2))),
        label: src.name.replace(/\.[^.]+$/, '').slice(0, 20),
        startSec: 0,
        endSec: src.durationSec,
        keep: true,
      },
    ]);
    setSelectedClipId(id);
  };

  const handleExportProject = async () => {
    if (!sources.length || !keptClips.length || rendering) return;
    setExportOpen(true);
    setRendering(true);
    setProgress(8);
    setErrorMsg(null);
    const t0 = performance.now();

    try {
      const client = FFmpegWorkerClient.getInstance();
      await client.init();

      const stem = sanitizeFilenameStem(sources[0].name);
      const extOut = exportFormat;
      const outName = `${stem}-studio.${extOut}`;
      const mimeOut =
        extOut === 'gif'
          ? 'image/gif'
          : extOut === 'mp3'
            ? 'audio/mpeg'
            : extOut === 'webm'
              ? 'video/webm'
              : extOut === 'mov'
                ? 'video/quicktime'
                : 'video/mp4';

      const sourceInputs = sources.map((s, idx) => {
        const ext = s.name.split('.').pop()?.toLowerCase() || (s.kind === 'image' ? 'png' : 'mp4');
        return {
          id: s.id,
          inputName: `src_${idx}.${ext}`,
          kind: s.kind,
          hasAudio: Boolean(sourceAudioFlags[s.id]),
          file: s.file,
        };
      });

      const inputFiles: Array<{ name: string; data: File | Blob }> = sourceInputs.map((s) => ({
        name: s.inputName,
        data: s.file,
      }));

      for (const layer of audioLayers) {
        inputFiles.push({ name: `aud_${layer.id}.wav`, data: layer.file });
      }
      if (pipLayer) {
        inputFiles.push({
          name: `pip_${pipLayer.kind === 'image' ? 'img.png' : 'vid.mp4'}`,
          data: pipLayer.file,
        });
      }

      const badgeText = resolveStickerBadgeText(stickerBadge);
      const hasBannerPng = Boolean(overlayText.trim() || badgeText);
      if (hasBannerPng) {
        const banPng = await renderOverlayCanvasPng({
          width: 1280,
          height: 150,
          text: overlayText.trim(),
          position: 'bottom',
          stylePreset: 'boxed',
          accentColor: brandKit.primaryColor,
          badgeText,
        });
        inputFiles.push({ name: 'banner.png', data: banPng });
      }

      let hasBrandLogoPng = false;
      if (brandKit.watermarkEnabled && brandKit.logoDataUrl) {
        const logoBlob = await dataUrlToPngBlob(brandKit.logoDataUrl);
        if (logoBlob) {
          inputFiles.push({ name: 'brand_logo.png', data: logoBlob });
          hasBrandLogoPng = true;
        }
      }

      const activeCues =
        showCaptions && burnCaptionsOnExport && exportFormat !== 'mp3'
          ? transcriptLines.filter((c) => !c.excluded && c.text.trim()).slice(0, 24)
          : [];
      const captionOverlays: Array<{ inputIndex: number; startSec: number; endSec: number; yExpr: string }> = [];
      const baseNextInputIdx = inputFiles.length;

      for (let i = 0; i < activeCues.length; i += 1) {
        const cue = activeCues[i];
        const png = await renderOverlayCanvasPng({
          width: 1280,
          height: 130,
          text: cue.text,
          position: captionPosition,
          stylePreset: captionStyle,
          accentColor: brandKit.primaryColor,
        });
        const inputIndex = baseNextInputIdx + i;
        inputFiles.push({ name: `cap_${inputIndex}.png`, data: png });
        captionOverlays.push({
          inputIndex,
          startSec: cue.startSec,
          endSec: Math.max(cue.startSec + 0.25, cue.endSec),
          yExpr: mapCaptionYExpr(captionPosition),
        });
      }

      const sortedKeptClips = [...keptClips].sort(
        (a, b) => (a.timelineStartSec ?? 0) - (b.timelineStartSec ?? 0)
      );

      const { args, totalOutputDurationSec } = buildVideoStudioFfmpegArgs({
        sources: sourceInputs,
        clips: sortedKeptClips,
        aspectGuide,
        aspectFitMode,
        cropMargins,
        rotateDeg,
        flipH,
        flipV,
        playbackSpeed,
        reverseClip,
        fps: targetFps,
        color,
        chromaKey,
        muteAudio,
        audioGain,
        cleanAudio,
        duckBgmUnderVoice,
        eqPreset,
        audioLayers,
        pipLayer,
        hasBannerPng,
        captionOverlays,
        progressBarEnabled,
        brandKit,
        hasBrandLogoPng,
        exportFormat,
        resolutionTier,
        outputFileName: outName,
      });

      const ffmpegRes = await client.runTask({
        action: 'exec',
        inputFiles,
        args,
        outputFileName: outName,
        outputMimeType: mimeOut,
        durationSec: totalOutputDurationSec,
        onProgress: (p) => setProgress(Math.min(98, 12 + Math.round(p.percent * 0.86))),
      });

      const outFile = new File([ffmpegRes.blob], outName, { type: mimeOut });
      if (exportFormat === 'mp4' || exportFormat === 'webm' || exportFormat === 'mov') {
        setArtifactFromFile(outFile, 'video', '/tools/video-editor');
      }
      await saveWorkspaceOutput({
        fileName: outName,
        toolName: 'Video Studio',
        toolHref: '/tools/video-editor',
        domain: exportFormat === 'mp3' ? 'audio' : 'video',
        mimeType: mimeOut,
        sizeBytes: ffmpegRes.sizeBytes,
        blob: ffmpegRes.blob,
      }).catch(() => {});

      setResult({
        blob: ffmpegRes.blob,
        url: ffmpegRes.url,
        fileName: outName,
        mimeType: mimeOut,
        sizeBytes: ffmpegRes.sizeBytes,
        elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
        summary: `Exported ${outName} (${sortedKeptClips.length} clip segment(s), ${totalOutputDurationSec.toFixed(1)}s${
          aspectGuide !== 'original' ? `, ${aspectGuide}` : ''
        }${activeCues.length ? `, ${activeCues.length} captions` : ''}).`,
      });
      setProgress(100);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Video render failed.');
    } finally {
      setRendering(false);
    }
  };

  const activeTranscriptLine = useMemo(
    () =>
      transcriptLines.find(
        (l) => !l.excluded && currentTime >= l.startSec && currentTime <= l.endSec + 0.15
      ) || null,
    [transcriptLines, currentTime]
  );

  const panelDeckProps = {
    activePanel,
    sources,
    clips: placedClips,
    selectedClip,
    durationSec: primarySource?.durationSec || timelineTotalDuration,
    onUpdateClip: (id: string, patch: Partial<TimelineClip>) =>
      pushClipsWithUndo((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c))),
    onDeleteClip: handleDeleteClip,
    onAddSourceFiles: (fl: FileList | File[], autoComp?: boolean) =>
      void ingestFiles(fl, sources.length === 0, Boolean(autoComp)),
    onAppendSourceToTimeline: (srcId: string) => handleDropSourceAsset(srcId, 'V1', currentTime),
    currentTime,
    aiBusy,
    aiMessages,
    aiLogs,
    canUndoAi: aiSnapshotStack.length > 0,
    onUndoAi: handleUndoAiEdit,
    onRunAiPrompt: (p: string) => void handleRunAiPrompt(p),
    viralityAudit,
    viralityBusy,
    onRunViralityAudit: () => void handleRunViralityAudit(),
    onAiConnectionChange: setAiConnectionLabel,
    forceShowKeyGate: aiKeyGateOpen,
    onCloseKeyGate: () => setAiKeyGateOpen(false),
    onApplyTransitionToAllClips: (type: ClipTransitionType, durationSec: number) =>
      pushClipsWithUndo((prev) =>
        prev.map((c, idx) => (idx < prev.length - 1 ? { ...c, transitionOut: { type, durationSec } } : c))
      ),
    callouts: calloutOverlays,
    onRemoveCallout: (id: string) => setCalloutOverlays((prev) => prev.filter((c) => c.id !== id)),
    silenceThresholdDb,
    onChangeSilenceThresholdDb: setSilenceThresholdDb,
    onRunMagicCut: () => void handleMagicCut(),
    viralHighlights,
    viralBusy,
    onScanViralHighlights: () => void handleScanViralHighlights(),
    onApplyViralHighlight: (hl: ViralHighlightCandidate) => {
      if (!primarySource) return;
      setAspectGuide('9:16');
      pushClipsWithUndo(() => [
        {
          id: `viral-${hl.id}`,
          sourceId: primarySource.id,
          trackId: 'V1',
          timelineStartSec: 0,
          label: `${hl.label} (${hl.score})`,
          startSec: hl.startSec,
          endSec: hl.endSec,
          keep: true,
        },
      ]);
      seekTo(hl.startSec);
    },
    generatedScript,
    scriptBusy,
    onGenerateScript: (topic: string, dur: number) => void handleGenerateScript(topic, dur),
    onSendScriptToTeleprompter: (script: string) => {
      setTeleprompterScript(script);
      setRecorderOpen(true);
    },
    cropMargins,
    onChangeCropMargins: setCropMargins,
    rotateDeg,
    onChangeRotateDeg: setRotateDeg,
    flipH,
    onToggleFlipH: () => setFlipH((v) => !v),
    flipV,
    onToggleFlipV: () => setFlipV((v) => !v),
    aspectGuide,
    aspectFitMode,
    onChangeAspectGuide: setAspectGuide,
    onChangeAspectFitMode: setAspectFitMode,
    playbackSpeed,
    onChangePlaybackSpeed: setPlaybackSpeed,
    speedRamp,
    onChangeSpeedRamp: setSpeedRamp,
    reverseClip,
    onToggleReverseClip: () => setReverseClip((v) => !v),
    targetFps,
    onChangeTargetFps: setTargetFps,
    color,
    onChangeColor: setColor,
    chromaKey,
    onChangeChromaKey: setChromaKey,
    overlayText,
    onChangeOverlayText: setOverlayText,
    stickerBadge,
    onChangeStickerBadge: setStickerBadge,
    progressBarEnabled,
    onToggleProgressBar: () => setProgressBarEnabled((v) => !v),
    visualizerEnabled,
    onToggleVisualizer: () => setVisualizerEnabled((v) => !v),
    pipLayer,
    onSetPipFile: (f: File) => {
      const url = URL.createObjectURL(f);
      activeUrlsRef.current.push(url);
      setPipLayer({
        file: f,
        url,
        name: f.name,
        kind: f.type.startsWith('image/') ? 'image' : 'video',
        corner: 'br',
        scalePct: 26,
        opacity: 1,
        startSec: 0,
        endSec: timelineTotalDuration || 30,
      });
    },
    onUpdatePipLayer: (patch: Partial<PipOverlayLayer>) =>
      setPipLayer((prev) => (prev ? { ...prev, ...patch } : prev)),
    onClearPipLayer: () => setPipLayer(null),
    bgRemoveBusy,
    onRemoveImageBgAsPip: (f: File) => void handleRemoveImageBgAsPip(f),
    muteAudio,
    onToggleMute: () => setMuteAudio((m) => !m),
    audioGain,
    onChangeAudioGain: setAudioGain,
    cleanAudio,
    onToggleCleanAudio: () => setCleanAudio((v) => !v),
    duckBgmUnderVoice,
    onToggleDuckBgm: () => setDuckBgmUnderVoice((v) => !v),
    eqPreset,
    onChangeEqPreset: setEqPreset,
    motionCardBusy,
    onGenerateMotionCard: async (template: MotionCardTemplate, headline: string, subtitle: string) => {
      setMotionCardBusy(true);
      setErrorMsg(null);
      try {
        const cardFile = await renderMotionGraphicCardWebm({
          template,
          headline,
          subtitle,
          accentColor: brandKit.primaryColor,
        });
        await ingestFiles([cardFile], sources.length === 0);
        setAiLogs((l) => [`Inserted animated 2.2s ${template} motion card.`, ...l.slice(0, 5)]);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Motion card synthesis failed.');
      } finally {
        setMotionCardBusy(false);
      }
    },
    audioLayers,
    onAddAudioFiles: (fl: FileList | File[]) => {
      for (const f of Array.from(fl)) {
        const url = URL.createObjectURL(f);
        activeUrlsRef.current.push(url);
        setAudioLayers((prev) => [
          ...prev,
          { id: `aud-${Date.now()}-${prev.length}`, name: f.name, file: f, url, durationSec: 30, volume: 0.45, startOffsetSec: 0, loop: false },
        ]);
      }
    },
    onGenerateRoyaltyFreeAudio: async (
      preset: 'lofi-beat' | 'ambient-pad' | 'upbeat-pulse' | 'cinematic-swell' | 'sfx-whoosh' | 'sfx-pop' | 'sfx-chime'
    ) => {
      setSynthBusy(true);
      try {
        const f = await synthesizeRoyaltyFreeWav(preset);
        const url = URL.createObjectURL(f);
        activeUrlsRef.current.push(url);
        setAudioLayers((prev) => [
          ...prev,
          {
            id: `rf-${Date.now()}-${prev.length}`,
            name: f.name,
            file: f,
            url,
            durationSec: preset.startsWith('sfx-') ? 1.4 : 12,
            volume: preset.startsWith('sfx-') ? 0.75 : 0.35,
            startOffsetSec: preset.startsWith('sfx-') ? Number(currentTime.toFixed(1)) : 0,
            loop: !preset.startsWith('sfx-'),
          },
        ]);
      } finally {
        setSynthBusy(false);
      }
    },
    synthBusy,
    onUpdateAudioLayerVolume: (id: string, volume: number) =>
      setAudioLayers((prev) => prev.map((a) => (a.id === id ? { ...a, volume } : a))),
    onRemoveAudioLayer: (id: string) => setAudioLayers((prev) => prev.filter((a) => a.id !== id)),
    onOpenRecorder: () => setRecorderOpen(true),
    transcriptLines,
    transcribing,
    translating,
    showCaptions,
    burnCaptionsOnExport,
    captionStyle,
    captionPosition,
    onToggleShowCaptions: () => setShowCaptions((v) => !v),
    onToggleBurnCaptions: () => setBurnCaptionsOnExport((v) => !v),
    onChangeCaptionStyle: setCaptionStyle,
    onChangeCaptionPosition: setCaptionPosition,
    onSyncTranscript: () => void handleSyncTranscript(),
    onImportSubtitleText: (raw: string) => {
      const cues = parseSubtitlesToCues(raw, 0);
      if (cues.length) {
        setTranscriptLines(
          cues.map((c, idx) => ({
            id: `imp-${idx}`,
            startSec: Number((c.startMs / 1000).toFixed(2)),
            endSec: Number((c.endMs / 1000).toFixed(2)),
            text: c.body,
          }))
        );
        setShowCaptions(true);
      }
    },
    onEditLineText: (idx: number, nextText: string) =>
      setTranscriptLines((prev) => prev.map((l, i) => (i === idx ? { ...l, text: nextText } : l))),
    onCutTranscriptSegment: handleCutTranscriptSegment,
    onStripAllFillers: () =>
      setTranscriptLines((prev) =>
        prev.map((l) => {
          const cleaned = stripFillerPhrases(l.text);
          return cleaned ? { ...l, text: cleaned } : { ...l, excluded: true };
        })
      ),
    onTranslateLines: (lang: string) => void handleTranslateLines(lang),
    onSeekTo: seekTo,
    onAddTranscriptSegment: (line: TranscriptSegment, i: number) => {
      if (!primarySource) return;
      const id = `tx-${i}-${Date.now()}`;
      pushClipsWithUndo((prev) => [
        ...prev,
        {
          id,
          sourceId: primarySource.id,
          trackId: 'V1',
          timelineStartSec: Number(currentTime.toFixed(2)),
          label: `Quote ${i + 1}`,
          startSec: line.startSec,
          endSec: line.endSec,
          keep: true,
        },
      ]);
      setSelectedClipId(id);
    },
    brandKit,
    onChangeBrandKit: (next: BrandKitConfig) => {
      setBrandKit(next);
      saveBrandKit(next);
    },
  };

  if (!primarySource) {
    return (
      <div className="min-h-[calc(100dvh-4.5rem)] w-full bg-base flex flex-col">
        <TopBar
          left={
            <Link
              href="/tools"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Studio</span>
            </Link>
          }
          center={<span className="text-xs font-semibold text-content">Muxaro Video Studio</span>}
          right={
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setActivePanel('agent');
                  setAiKeyGateOpen(true);
                }}
                title={`Configure AI API Key (${aiConnectionLabel})`}
                className="h-8 px-2.5 rounded-lg border border-line bg-surface-elevated text-xs font-medium text-content inline-flex items-center gap-1 hover:border-brand"
              >
                <KeyRound className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                <span className="hidden md:inline truncate max-w-[125px]">{aiConnectionLabel}</span>
                <span className="md:hidden">AI Key</span>
              </button>

              <button
                type="button"
                onClick={() => setRecorderOpen(true)}
                className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated text-xs font-semibold text-content inline-flex items-center gap-1.5 hover:border-brand"
              >
                <Camera className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                <span>Record</span>
              </button>
            </div>
          }
        />

        <div className="flex-1 flex items-center justify-center p-4 py-8 sm:p-8">
          <div
            onDragOver={(e) => {
              if (e.dataTransfer?.types?.includes('Files')) {
                e.preventDefault();
                setLaunchDragActive(true);
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setLaunchDragActive(false);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              setLaunchDragActive(false);
              if (e.dataTransfer?.files?.length) {
                void ingestFiles(e.dataTransfer.files, true);
              }
            }}
            className={`muxaro-stage-enter max-w-2xl w-full rounded-[28px] border bg-surface p-6 sm:p-10 space-y-6 shadow-workbench transition-[border-color,box-shadow] duration-200 ${
              launchDragActive ? 'border-brand ring-4 ring-brand/15' : 'border-line'
            }`}
          >
            <div className="w-12 h-12 rounded-2xl bg-brand/12 border border-brand/25 flex items-center justify-center">
              <Film className="w-6 h-6 text-brand" aria-hidden="true" />
            </div>
            <div className="space-y-2.5 max-w-xl">
              <p className="text-xs font-medium text-content-secondary">Watermark-free HD &amp; 4K studio</p>
              <h1 className="text-3xl sm:text-[42px] font-serif font-normal leading-[1.08] tracking-[-0.025em] text-content text-balance">
                Edit, subtitle, and export privately.
              </h1>
              <p className="text-sm sm:text-[15px] text-content-secondary leading-relaxed">
                Drop a clip or screen recording to trim on a clean timeline, cut silent pauses automatically, add crisp captions, and save directly to your device.
              </p>
            </div>

            <input
              ref={videoPickerRef}
              type="file"
              multiple
              accept="video/*,image/*"
              className="sr-only"
              onChange={(e) => {
                if (e.target.files?.length) void ingestFiles(e.target.files, true);
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl border border-dashed border-line hover:border-brand/50 bg-surface-elevated/40 p-4 space-y-3 transition-colors duration-200">
                <div>
                  <p className="text-sm font-semibold text-content">Open Video or Photos</p>
                  <p className="mt-0.5 text-xs text-content-secondary">Drop here or browse MP4, MOV, MKV</p>
                </div>
                <AdaptiveGlassButton
                  size="lg"
                  material="tinted"
                  onClick={() => videoPickerRef.current?.click()}
                  icon={<UploadCloud aria-hidden="true" />}
                  iconPosition="start"
                  className="w-full bg-brand text-white"
                >
                  <span>Choose media</span>
                </AdaptiveGlassButton>
              </div>

              <div className="rounded-2xl border border-line hover:border-line-hover bg-surface-elevated/40 p-4 space-y-3 transition-colors duration-200">
                <div>
                  <p className="text-sm font-semibold text-content">Record Camera or Screen</p>
                  <p className="mt-0.5 text-xs text-content-secondary">Built-in teleprompter &amp; pacing coach</p>
                </div>
                <AdaptiveGlassButton
                  size="lg"
                  material="clear"
                  onClick={() => setRecorderOpen(true)}
                  icon={<Camera className="text-brand" aria-hidden="true" />}
                  iconPosition="start"
                  className="w-full"
                >
                  <span>Open Studio Recorder</span>
                </AdaptiveGlassButton>
              </div>
            </div>

            <div className="pt-4 border-t border-line-subtle space-y-2.5">
              <p className="text-xs font-medium text-content-secondary">Dedicated standalone tools</p>
              <div className="flex flex-wrap gap-2">
                {VIDEO_WORKFLOW_PILLS.map((wp) => {
                  const Icon = wp.icon;
                  return (
                    <AdaptiveGlassButton key={wp.href} asChild size="sm" material="clear" className="!px-3 text-xs">
                      <Link href={wp.href}>
                        <Icon className="text-brand" aria-hidden="true" />
                        <span>{wp.label}</span>
                      </Link>
                    </AdaptiveGlassButton>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <StudioRecorderModal
          open={recorderOpen}
          initialScript={teleprompterScript}
          onClose={() => setRecorderOpen(false)}
          onInsertMainClip={(f) => void ingestFiles([f], true)}
          onInsertPipLayer={(f) => panelDeckProps.onSetPipFile(f)}
          onInsertAudioLayer={(f) => panelDeckProps.onAddAudioFiles([f])}
        />

        <BottomSheet
          overlayId="video-ai-key-sheet"
          open={aiKeyGateOpen}
          onClose={() => setAiKeyGateOpen(false)}
          title="Connect AI Studio API Key"
        >
          <div className="p-3">
            <VideoStudioPanelDeck {...panelDeckProps} activePanel="agent" />
          </div>
        </BottomSheet>
      </div>
    );
  }

  return (
    <div className="h-[calc(100dvh-72px)] w-full bg-base flex flex-col overflow-hidden">
      <TopBar
        sticky={false}
        left={
          <div className="flex items-center gap-2 min-w-0">
            <AdaptiveGlassButton
              asChild
              size="sm"
              material="clear"
              aria-label="Back to tools"
              className="w-8 !px-0 shrink-0"
            >
              <Link href="/tools">
                <ArrowLeft aria-hidden="true" />
              </Link>
            </AdaptiveGlassButton>
            <span className="text-xs font-semibold text-content truncate max-w-[120px] sm:max-w-xs">
              {primarySource.name}
            </span>
            <span className="hidden md:inline-block px-2 py-0.5 rounded-md bg-surface-elevated border border-line text-[10px] font-mono text-content-secondary">
              {keptClips.length} clip{keptClips.length === 1 ? '' : 's'}
            </span>
          </div>
        }
        right={
          <div className="flex items-center gap-1.5">
            <input
              ref={videoPickerRef}
              type="file"
              multiple
              accept="video/*,image/*"
              className="sr-only"
              onChange={(e) => {
                if (e.target.files?.length) void ingestFiles(e.target.files, true);
              }}
            />

            {clipUndoStack.length > 0 && (
              <button
                type="button"
                onClick={handleUndoClips}
                title="Undo timeline edit (Ctrl+Z)"
                aria-label="Undo last timeline edit"
                className="h-8 px-2 rounded-lg border border-line bg-surface-elevated text-xs text-content-secondary hover:text-content inline-flex items-center gap-1"
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {clipRedoStack.length > 0 && (
              <button
                type="button"
                onClick={handleRedoClips}
                title="Redo timeline edit (Ctrl+Shift+Z)"
                aria-label="Redo timeline edit"
                className="h-8 px-2 rounded-lg border border-line bg-surface-elevated text-xs text-content-secondary hover:text-content inline-flex items-center gap-1"
              >
                <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setActivePanel('agent');
                setAiKeyGateOpen(true);
              }}
              title={`Configure AI API Key (${aiConnectionLabel})`}
              className="h-8 px-2.5 rounded-lg border border-line bg-surface-elevated text-xs font-medium text-content inline-flex items-center gap-1 hover:border-brand"
            >
              <KeyRound className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span className="hidden md:inline whitespace-nowrap">{aiConnectionLabel}</span>
              <span className="md:hidden">AI Key</span>
            </button>

            <button
              type="button"
              onClick={() => setRecorderOpen(true)}
              className="h-8 px-2.5 rounded-lg border border-line bg-surface-elevated text-xs font-medium text-content inline-flex items-center gap-1 hover:border-brand"
            >
              <Camera className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span className="hidden sm:inline">Record</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setSources([]);
                setClips([]);
                setAudioLayers([]);
                setTranscriptLines([]);
                setCalloutOverlays([]);
                setViralityAudit(null);
                setErrorMsg(null);
              }}
              className="hidden sm:inline-flex h-8 px-2.5 rounded-lg border border-line bg-surface-elevated text-xs font-medium text-content-secondary hover:text-content items-center gap-1"
              title="Clear workspace and start a blank project"
            >
              <span>New</span>
            </button>

            <AdaptiveGlassButton
              size="sm"
              material="clear"
              onClick={() => videoPickerRef.current?.click()}
              className="hidden sm:inline-flex !px-2.5 text-xs"
            >
              <span>Replace</span>
            </AdaptiveGlassButton>

            <AdaptiveGlassButton
              size="sm"
              material="tinted"
              disabled={!keptClips.length}
              onClick={() => {
                setExportOpen(true);
              }}
              className="bg-brand text-white"
            >
              <CheckCircle2 aria-hidden="true" />
              <span>Export</span>
            </AdaptiveGlassButton>
          </div>
        }
      />

      {/* Premiere Pro 4-Quadrant Upper Studio + Full-Width Lower Multi-Track Timeline */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden border-t border-line/70 bg-surface-elevated/20">
        {memoryGuardrailMsg && (
          <div
            role="status"
            className="mx-3 mt-2 rounded-xl border border-warning/30 bg-warning-bg px-3.5 py-2 text-xs text-warning flex items-center justify-between gap-3 shrink-0"
          >
            <span>{memoryGuardrailMsg}</span>
            <button
              type="button"
              onClick={() => setMemoryGuardrailMsg(null)}
              className="font-semibold hover:underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
        {/* Upper Studio Quadrant Row */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Desktop Vertical Icon Navigation Rail */}
          <nav
            aria-label="Studio editing categories"
            className="hidden lg:flex w-[64px] shrink-0 border-r border-line/80 bg-surface py-1.5 px-1 flex-col gap-0.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {STUDIO_TOOL_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activePanel === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActivePanel(tab.id)}
                  className={`py-1 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    active
                      ? 'bg-brand/12 text-brand'
                      : 'text-content-secondary hover:text-content hover:bg-surface-elevated'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="text-center leading-tight">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Desktop Left Quadrant: Draggable Project Media Bin */}
          <aside className="hidden xl:flex w-[248px] shrink-0 border-r border-line/80 bg-surface flex-col min-h-0">
            <ProjectMediaBin
              sources={sources}
              activeSourceId={primarySource.id}
              onImportFiles={(fl) => void ingestFiles(fl, false)}
              onAppendSourceToTimeline={(srcId) => handleDropSourceAsset(srcId, 'V1', currentTime)}
              onRemoveSourceAsset={(srcId) => {
                if (sources.length <= 1) return;
                setSources((prev) => prev.filter((s) => s.id !== srcId));
                pushClipsWithUndo((prev) => prev.filter((c) => c.sourceId !== srcId));
              }}
            />
          </aside>

          {/* Center Quadrant: Cinema Program Monitor */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-base/40">
            <VideoPreviewStage
              videoRef={videoRef}
              videoUrl={primarySource.url}
              sourceKind={primarySource.kind}
              playing={playing}
              currentTime={currentTime}
              durationSec={timelineTotalDuration}
              clips={placedClips}
              activeClip={activeMonitorClip}
              callouts={calloutOverlays}
              aspectGuide={aspectGuide}
              aspectFitMode={aspectFitMode}
              cropMargins={cropMargins}
              rotateDeg={rotateDeg}
              flipH={flipH}
              flipV={flipV}
              color={color}
              chromaKey={chromaKey}
              overlayText={overlayText}
              stickerBadge={stickerBadge}
              showCaptions={showCaptions}
              captionStyle={captionStyle}
              captionPosition={captionPosition}
              activeTranscriptLine={activeTranscriptLine}
              progressBarEnabled={progressBarEnabled}
              visualizerEnabled={visualizerEnabled}
              waveformBars={waveformBars}
              pipLayer={pipLayer}
              brandKit={brandKit}
              playbackSpeed={playbackSpeed}
              speedRamp={speedRamp}
              muteAudio={muteAudio}
              onToggleMute={() => setMuteAudio((m) => !m)}
              onTogglePlay={togglePlay}
              onSeekBy={(delta) => seekTo(currentTime + delta)}
              onSeekTo={seekTo}
              onLoadedDuration={(d) => {
                if (Number.isFinite(d) && d > 0) {
                  const safeDur = Number(d.toFixed(2));
                  setSources((prev) =>
                    prev.map((s) => (s.id === primarySource.id ? { ...s, durationSec: safeDur } : s))
                  );
                  setClips((prev) =>
                    prev.length === 1 && prev[0].sourceId === primarySource.id
                      ? [{ ...prev[0], endSec: safeDur }]
                      : prev
                  );
                }
              }}
              onTimeUpdate={setCurrentTime}
              onPlayingChange={setPlaying}
            />
          </div>

          {/* Desktop Right Quadrant: Effect Controls & AI Inspector */}
          <aside className="hidden lg:flex w-[320px] xl:w-[335px] shrink-0 border-l border-line/80 bg-surface p-3 flex-col overflow-y-auto">
            <VideoStudioPanelDeck {...panelDeckProps} />
          </aside>
        </div>

        {/* Full-Width Multi-Track Premiere Timeline */}
        <MagneticTimeline
          durationSec={timelineTotalDuration}
          currentTime={currentTime}
          tracks={tracks}
          clips={placedClips}
          selectedClipId={selectedClipId}
          waveformBars={waveformBars}
          audioLayers={audioLayers}
          pipLayer={pipLayer}
          transcriptLines={transcriptLines}
          toolMode={toolMode}
          snapEnabled={snapEnabled}
          onChangeToolMode={setToolMode}
          onToggleSnap={() => setSnapEnabled((s) => !s)}
          onSelectClip={setSelectedClipId}
          onSeekTo={seekTo}
          onSplitAtPlayhead={splitAtPlayhead}
          onRazorSplitClip={(clipId, hitSec) => {
            pushClipsWithUndo((prev) => {
              const res = razorSplitClipAtTime(prev, clipId, hitSec);
              if (res.selectedNewId) setSelectedClipId(res.selectedNewId);
              return res.nextClips;
            });
          }}
          onMoveClip={(clipId, newStart, newTrackId) =>
            setClips((prev) => moveClipOnTimeline(prev, clipId, newStart, newTrackId))
          }
          onTrimClipEdge={(clipId, edge, deltaSec) =>
            setClips((prev) =>
              trimClipEdgeOnTimeline(prev, clipId, edge, deltaSec, primarySource?.durationSec || 60)
            )
          }
          onDeleteClip={handleDeleteClip}
          onAddSegmentAtPlayhead={() => {
            const id = `clip-${Date.now()}`;
            pushClipsWithUndo((prev) => [
              ...prev,
              {
                id,
                sourceId: primarySource.id,
                trackId: 'V1',
                timelineStartSec: Number(currentTime.toFixed(2)),
                label: `Segment ${prev.length + 1}`,
                startSec: 0,
                endSec: Math.min(primarySource.durationSec, 4),
                keep: true,
              },
            ]);
            setSelectedClipId(id);
          }}
          onDuplicateClip={(id) => {
            pushClipsWithUndo((prev) => {
              const placed = ensureTimelinePlacements(prev);
              const idx = placed.findIndex((c) => c.id === id);
              if (idx < 0) return prev;
              const srcClip = placed[idx];
              const dup: TimelineClip = {
                ...srcClip,
                id: `${srcClip.id}-dup-${Date.now()}`,
                label: `${srcClip.label} Copy`,
                timelineStartSec: Number(((srcClip.timelineStartSec ?? 0) + getClipDurationSec(srcClip)).toFixed(2)),
              };
              const next = [...placed];
              next.splice(idx + 1, 0, dup);
              return next;
            });
          }}
          onCloseGaps={() => pushClipsWithUndo((prev) => rippleCloseTrackGaps(prev, 'V1'))}
          onToggleKeepClip={(id) =>
            pushClipsWithUndo((prev) => prev.map((c) => (c.id === id ? { ...c, keep: !c.keep } : c)))
          }
          onAddTrack={(kind) => {
            setTracks((prev) => {
              const num = prev.filter((t) => t.kind === kind).length + 1;
              const prefix = kind === 'video' ? 'V' : 'A';
              const id = `${prefix}${num}`;
              return [
                ...prev,
                {
                  id,
                  label: `${kind === 'video' ? 'Video' : 'Audio'} ${num}`,
                  kind,
                  muted: false,
                  locked: false,
                  hidden: false,
                },
              ];
            });
          }}
          onToggleTrackFlag={(trackId, flag) =>
            setTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, [flag]: !t[flag] } : t)))
          }
          onDeleteTrack={(trackId) => {
            if (trackId === 'V1') return;
            setTracks((prev) => prev.filter((t) => t.id !== trackId));
            pushClipsWithUndo((prev) => prev.filter((c) => (c.trackId || 'V1') !== trackId));
          }}
          onDropSourceAsset={handleDropSourceAsset}
        />

        {/* Mobile Bottom Contextual Drawer + Rail */}
        <VideoBottomToolbar {...panelDeckProps} onSelectPanel={setActivePanel} />
      </div>

      {/* Pro Multi-Format Exporter Sheet */}
      <BottomSheet
        open={exportOpen}
        onClose={() => {
          if (!rendering) setExportOpen(false);
        }}
        overlayId="v2-video-export-sheet"
        title="Export Video Project"
        subtitle="Watermark-free local FFmpeg render"
      >
        <div className="space-y-4">
          {!rendering && !result && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(
                  [
                    { id: 'mp4', label: 'MP4 (H.264)' },
                    { id: 'mov', label: 'MOV' },
                    { id: 'webm', label: 'WebM (VP9)' },
                    { id: 'gif', label: 'Animated GIF' },
                    { id: 'mp3', label: 'MP3 Audio' },
                  ] as Array<{ id: VideoExportFormat; label: string }>
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setExportFormat(fmt.id)}
                    className={`py-2 px-2.5 rounded-xl border font-semibold ${
                      exportFormat === fmt.id ? 'border-brand bg-brand text-brand-fg' : 'border-line bg-surface-elevated'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>

              {exportFormat !== 'mp3' && exportFormat !== 'gif' && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-line bg-surface-elevated">
                  <div>
                    <span className="font-semibold block">Quality &amp; Resolution</span>
                    {hardwareCaps && (
                      <span className="text-[10px] text-content-secondary font-mono">
                        {hardwareCaps.h264Hardware
                          ? 'WebCodecs H.264 GPU Ready'
                          : hardwareCaps.webCodecsAvailable
                            ? 'WebCodecs + WASM H.264 Ready'
                            : 'WASM H.264 Ready'}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    {(['original', '720p', '1080p', '4k'] as const).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setResolutionTier(tier)}
                        className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] ${
                          resolutionTier === tier ? 'border-brand bg-brand text-brand-fg' : 'border-line bg-surface'
                        }`}
                      >
                        {tier}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={!keptClips.length}
                onClick={() => void handleExportProject()}
                className="w-full py-2.5 px-4 rounded-xl bg-brand text-brand-fg font-semibold text-sm inline-flex items-center justify-center gap-2"
              >
                <Wand2 className="w-4 h-4" aria-hidden="true" />
                <span>Render {exportFormat.toUpperCase()} Now</span>
              </button>
            </div>
          )}

          {rendering && (
            <ExecutionTimeline
              running
              title={`Rendering ${exportFormat.toUpperCase()} locally`}
              progressPct={progress}
              steps={[
                { id: 'ff-init', label: 'Initialized FFmpeg WebAssembly engine', status: 'done' },
                {
                  id: 'ff-exec',
                  label: `Compositing ${keptClips.length} clip(s) & tracks (${progress}%)`,
                  status: 'active',
                },
              ]}
            />
          )}

          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl border border-error/30 bg-error-bg text-error text-xs">
              {errorMsg}
            </div>
          )}

          {result && (
            <ArtifactResultCard
              fileName={result.fileName}
              sizeBytes={result.sizeBytes}
              elapsedMs={result.elapsedMs}
              summary={result.summary}
              statusLabel="Watermark-Free Studio Export"
              onDownload={(name) => void saveOrShareArtifact(result.blob, name, name)}
              onReset={() => {
                setResult(null);
              }}
              chainTargets={[
                { href: '/tools/video-compressor', label: 'Compress Size' },
                { href: '/tools/subtitle-burner', label: 'Subtitle Tool' },
                { href: '/tools/audio-extractor', label: 'Audio Studio' },
                { href: '/tools/batch-centre', label: 'Batch Queue' },
              ]}
            />
          )}
        </div>
      </BottomSheet>

      <StudioRecorderModal
        open={recorderOpen}
        initialScript={teleprompterScript || generatedScript}
        onClose={() => setRecorderOpen(false)}
        onInsertMainClip={(f) => void ingestFiles([f], false)}
        onInsertPipLayer={(f) => panelDeckProps.onSetPipFile(f)}
        onInsertAudioLayer={(f) => panelDeckProps.onAddAudioFiles([f])}
      />
    </div>
  );
}
