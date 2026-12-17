import type {
  AspectFitMode,
  AspectGuide,
  AudioEqPreset,
  CalloutOverlay,
  CaptionPosition,
  CaptionStylePreset,
  ClipAnimationConfig,
  ClipAnimationPhase,
  ClipTransitionConfig,
  ClipTransitionType,
  ColorAdjustments,
  ColorLutPreset,
  ColorPreset,
  KeyframeTransform,
  QuickMotionStyle,
  SpeedRampPreset,
  StickerBadgeKind,
  TimelineClip,
  TranscriptSegment,
  ViralityAuditResult,
  VisualFxStyle,
} from '@/components/video-v2/types';
import { getClipDurationSec } from './timeline-math.ts';

export const ANIMATION_PHASE_OPTIONS: ReadonlyArray<{ id: ClipAnimationPhase; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade' },
  { id: 'zoom-in', label: 'Zoom In' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'slide-left', label: 'Slide Left' },
  { id: 'slide-right', label: 'Slide Right' },
  { id: 'slide-up', label: 'Slide Up' },
  { id: 'slide-down', label: 'Slide Down' },
  { id: 'spring-pop', label: 'Spring Pop' },
  { id: 'spin-in', label: 'Spin In' },
  { id: 'blur-in', label: 'Focus Blur' },
  { id: 'glitch-in', label: 'Glitch In' },
];

export const QUICK_MOTION_OPTIONS: ReadonlyArray<{ id: QuickMotionStyle; label: string; hint: string }> = [
  { id: 'none', label: 'Static', hint: 'Original framing' },
  { id: 'punch', label: 'Punch Cut', hint: 'Beat-synced snap zooms' },
  { id: 'push', label: 'Slow Push', hint: 'Smooth 1.0x -> 1.18x creep' },
  { id: 'shake', label: 'Beat Shake', hint: 'Dynamic kinetic impact jolts' },
  { id: 'hype', label: 'Hype Reels', hint: 'Punch zoom + beat shake' },
  { id: 'smooth-zoom', label: 'Ease Breath', hint: 'Gentle zoom-in + zoom-out loop' },
  { id: 'handheld', label: 'Handheld', hint: 'Organic documentary micro-float' },
];

export const TRANSITION_OPTIONS: ReadonlyArray<{ id: ClipTransitionType; label: string; ffmpegXfade: string }> = [
  { id: 'none', label: 'Cut (None)', ffmpegXfade: '' },
  { id: 'fade', label: 'Crossfade', ffmpegXfade: 'fade' },
  { id: 'zoom', label: 'Zoom Smooth', ffmpegXfade: 'smoothleft' },
  { id: 'flash', label: 'White Flash', ffmpegXfade: 'fadewhite' },
  { id: 'wipe-left', label: 'Wipe Left', ffmpegXfade: 'wipeleft' },
  { id: 'wipe-right', label: 'Wipe Right', ffmpegXfade: 'wiperight' },
  { id: 'wipe-up', label: 'Wipe Up', ffmpegXfade: 'wipeup' },
  { id: 'blur', label: 'Dissolve Blur', ffmpegXfade: 'dissolve' },
  { id: 'split', label: 'Split Reveal', ffmpegXfade: 'horzopen' },
  { id: 'glitch', label: 'Glitch Cut', ffmpegXfade: 'pixelize' },
  { id: 'whip-pan', label: 'Whip Pan Blur', ffmpegXfade: 'slideleft' },
  { id: 'light-leak', label: 'Warm Light Leak', ffmpegXfade: 'radial' },
  { id: 'iris-glow', label: 'SDF Iris Reveal', ffmpegXfade: 'circleopen' },
  { id: 'swirl', label: 'Swirl Vortex', ffmpegXfade: 'squeezev' },
  { id: 'cinematic-zoom', label: 'Cinematic Zoom', ffmpegXfade: 'zoomin' },
];

export const VISUAL_FX_OPTIONS: ReadonlyArray<{ id: VisualFxStyle; label: string; category: 'atmosphere' | 'subject' | 'Optics' }> = [
  { id: 'none', label: 'Clean Original', category: 'atmosphere' },
  { id: 'vignette', label: 'Cinema Vignette', category: 'atmosphere' },
  { id: 'film-grain', label: '35mm Film Grain', category: 'atmosphere' },
  { id: 'bloom', label: 'Soft Bloom', category: 'Optics' },
  { id: 'chromatic-rgb', label: 'Chromatic RGB', category: 'Optics' },
  { id: 'halftone', label: 'Pop Halftone', category: 'atmosphere' },
  { id: 'light-leak-fx', label: 'Organic Light Leak', category: 'Optics' },
  { id: 'vhs-tape', label: 'VHS Playback', category: 'atmosphere' },
  { id: 'crt-scanlines', label: 'CRT Display Lines', category: 'atmosphere' },
  { id: 'pixelate', label: 'Privacy Pixelate', category: 'subject' },
  { id: 'neon-outline', label: 'Neon Rim Halo', category: 'subject' },
  { id: 'cyan-outline', label: 'Creator Edge Glow', category: 'subject' },
  { id: 'frosted-glass', label: 'Frosted Lens Frame', category: 'subject' },
  { id: 'ink-bleed', label: 'High-Contrast Ink', category: 'subject' },
  { id: 'cinematic-depth', label: 'Shallow Depth Pop', category: 'Optics' },
];

export const COLOR_LUT_OPTIONS: ReadonlyArray<{ id: ColorLutPreset; label: string }> = [
  { id: 'none', label: 'Default' },
  { id: 'teal-orange', label: 'Teal & Orange' },
  { id: 'kodachrome', label: 'Kodachrome 64' },
  { id: 'fuji-velvia', label: 'Fuji Velvia' },
  { id: 'cyberpunk', label: 'Cyberpunk Neon' },
  { id: 'editorial', label: 'Apple Editorial' },
  { id: 'bleach-bypass', label: 'Bleach Bypass' },
  { id: 'film-fade', label: '35mm Film Fade' },
  { id: 'warm-daylight', label: 'Warm Daylight' },
  { id: 'night-lift', label: 'Shadow Night Lift' },
];

export const SPEED_RAMP_OPTIONS: ReadonlyArray<{ id: SpeedRampPreset; label: string; hint: string }> = [
  { id: 'none', label: 'Constant', hint: 'Steady selected speed' },
  { id: 'hero-ramp', label: 'Hero Slow-Mo', hint: 'Fast entry -> 0.55x middle -> snap out' },
  { id: 'bullet-time', label: 'Bullet Time', hint: 'Extreme 0.35x dramatic focus window' },
  { id: 'fast-in-slow-out', label: 'Fast-In Ramp', hint: '2.2x rush decelerating smoothly' },
  { id: 'jump-pulse', label: 'Jump Pulse', hint: 'Rhythmic 1.7x / 0.8x creator cadence' },
];

export function resolveSpeedRampMultiplier(preset: SpeedRampPreset, progress01: number): number {
  const p = clamp(progress01, 0, 1);
  if (preset === 'none') return 1;
  if (preset === 'hero-ramp') {
    const dip = Math.exp(-Math.pow((p - 0.5) / 0.22, 2));
    return Number((1.75 - 1.2 * dip).toFixed(2));
  }
  if (preset === 'bullet-time') {
    const windowVal = Math.exp(-Math.pow((p - 0.5) / 0.18, 2));
    return Number((1.6 - 1.25 * windowVal).toFixed(2));
  }
  if (preset === 'fast-in-slow-out') {
    return Number((2.2 - 1.35 * easeOutCubic(p)).toFixed(2));
  }
  if (preset === 'jump-pulse') {
    return Number((1.25 + 0.5 * Math.sin(p * Math.PI * 6)).toFixed(2));
  }
  return 1;
}

export const DEFAULT_CLIP_ANIMATION: ClipAnimationConfig = {
  inId: 'none',
  inDurationSec: 0.5,
  outId: 'none',
  outDurationSec: 0.45,
  quickStyle: 'none',
};

export const DEFAULT_CLIP_TRANSITION: ClipTransitionConfig = {
  type: 'none',
  durationSec: 0.45,
};

const KEYFRAME_TOLERANCE_SEC = 0.04;

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp(t, 0, 1);
  return 1 - inv * inv * inv;
}

function easeOutBack(t: number): number {
  const x = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function normalizeKeyframes(keyframes: KeyframeTransform[] = []): KeyframeTransform[] {
  const sorted = keyframes
    .filter((k) => k && Number.isFinite(k.timeSec))
    .map((k) => ({ ...k, timeSec: Math.max(0, Number(k.timeSec)) }))
    .sort((a, b) => a.timeSec - b.timeSec);

  const merged: KeyframeTransform[] = [];
  for (const frame of sorted) {
    const prev = merged[merged.length - 1];
    if (!prev || Math.abs(prev.timeSec - frame.timeSec) > KEYFRAME_TOLERANCE_SEC) {
      merged.push(frame);
    } else {
      merged[merged.length - 1] = { ...prev, ...frame };
    }
  }
  return merged;
}

export function upsertKeyframeAtTime(
  keyframes: KeyframeTransform[],
  timeSec: number,
  patch: Omit<KeyframeTransform, 'timeSec'>
): KeyframeTransform[] {
  const safeT = Math.max(0, Number(timeSec.toFixed(2)));
  const cleaned = normalizeKeyframes(keyframes);
  const existing = cleaned.find((k) => Math.abs(k.timeSec - safeT) <= KEYFRAME_TOLERANCE_SEC);
  const filtered = cleaned.filter((k) => Math.abs(k.timeSec - safeT) > KEYFRAME_TOLERANCE_SEC);
  return normalizeKeyframes([...filtered, { ...(existing || {}), ...patch, timeSec: safeT }]);
}

export function removeKeyframeNearTime(keyframes: KeyframeTransform[], timeSec: number): KeyframeTransform[] {
  return normalizeKeyframes(keyframes).filter((k) => Math.abs(k.timeSec - timeSec) > 0.12);
}

export interface ResolvedVisualState {
  scale: number;
  xPct: number;
  yPct: number;
  rotationDeg: number;
  opacity: number;
  blurPx: number;
  glitchOffsetPx: number;
  flashOpacity: number;
  clipPath?: string;
}

const DEFAULT_RESOLVED: ResolvedVisualState = {
  scale: 1,
  xPct: 0,
  yPct: 0,
  rotationDeg: 0,
  opacity: 1,
  blurPx: 0,
  glitchOffsetPx: 0,
  flashOpacity: 0,
};

export function resolveTransformAtTime(
  keyframes: KeyframeTransform[] = [],
  localTimeSec = 0
): Omit<ResolvedVisualState, 'blurPx' | 'glitchOffsetPx' | 'flashOpacity' | 'clipPath'> {
  const t = Math.max(0, Number(localTimeSec) || 0);
  const norm = normalizeKeyframes(keyframes);
  const interp = (key: 'scale' | 'xPct' | 'yPct' | 'rotationDeg' | 'opacity', fallback: number): number => {
    const pts = norm
      .filter((f) => typeof f[key] === 'number' && Number.isFinite(f[key]))
      .map((f) => ({ t: f.timeSec, v: Number(f[key]) }));
    if (!pts.length) return fallback;
    if (t <= pts[0].t) return pts[0].t === 0 ? pts[0].v : fallback;
    if (t >= pts[pts.length - 1].t) return pts[pts.length - 1].v;
    const rightIdx = pts.findIndex((p) => p.t >= t);
    const left = pts[rightIdx - 1];
    const right = pts[rightIdx];
    const frac = (t - left.t) / Math.max(0.0001, right.t - left.t);
    return left.v + (right.v - left.v) * frac;
  };

  return {
    scale: clamp(interp('scale', 1), 0.2, 3.5),
    xPct: clamp(interp('xPct', 0), -80, 80),
    yPct: clamp(interp('yPct', 0), -80, 80),
    rotationDeg: clamp(interp('rotationDeg', 0), -180, 180),
    opacity: clamp(interp('opacity', 1), 0, 1),
  };
}

export function getBeatTimesForClip(durationSec: number, cueTimes: number[] = []): number[] {
  const d = Math.max(0.2, durationSec);
  const cues = cueTimes
    .map(Number)
    .filter((t) => Number.isFinite(t) && t > 0.25 && t < d - 0.25)
    .sort((a, b) => a - b);
  const base =
    cues.length >= 2
      ? cues
      : Array.from({ length: Math.max(1, Math.floor(d / 1.8)) }, (_, i) => Number(((i + 1) * 1.8).toFixed(2))).filter(
          (t) => t < d - 0.25
        );
  const spaced: number[] = [];
  for (const t of base) {
    if (!spaced.length || t - spaced[spaced.length - 1] >= 0.4) spaced.push(t);
  }
  return spaced;
}

export function buildQuickMotionKeyframes(
  style: QuickMotionStyle,
  durationSec: number,
  cueTimes: number[] = []
): KeyframeTransform[] {
  const d = Math.max(0.4, Number(durationSec) || 4);
  if (style === 'none') return [];
  if (style === 'push') {
    return [
      { timeSec: 0, scale: 1 },
      { timeSec: d, scale: 1.18 },
    ];
  }
  if (style === 'smooth-zoom') {
    return [
      { timeSec: 0, scale: 1 },
      { timeSec: Number((d * 0.5).toFixed(2)), scale: 1.12 },
      { timeSec: d, scale: 1 },
    ];
  }
  if (style === 'handheld') {
    const steps = Math.max(4, Math.min(18, Math.floor(d / 0.8)));
    const out: KeyframeTransform[] = [{ timeSec: 0, scale: 1.05, xPct: 0, yPct: 0, rotationDeg: 0 }];
    for (let i = 1; i <= steps; i += 1) {
      const t = Number(((i / steps) * d).toFixed(2));
      const angle = i * 1.7;
      out.push({
        timeSec: t,
        scale: 1.05,
        xPct: Number((Math.sin(angle) * 1.6).toFixed(2)),
        yPct: Number((Math.cos(angle * 1.3) * 1.3).toFixed(2)),
        rotationDeg: Number((Math.sin(angle * 0.9) * 0.9).toFixed(2)),
      });
    }
    return out;
  }

  const beats = getBeatTimesForClip(d, cueTimes);
  const punchFrames = (): KeyframeTransform[] => {
    const frames: KeyframeTransform[] = [{ timeSec: 0, scale: 1 }];
    let s = 1;
    for (const t of beats) {
      frames.push({ timeSec: t, scale: s });
      s = s === 1 ? 1.16 : 1;
      frames.push({ timeSec: Number((t + 0.07).toFixed(2)), scale: s });
    }
    return frames;
  };
  const shakeFrames = (): KeyframeTransform[] => {
    const jolt: Array<[number, number, number]> = [
      [0, 0, 0],
      [2.6, -1.8, 1.4],
      [-2.6, 1.8, -1.4],
      [1.6, 1.0, 0.8],
      [0, 0, 0],
    ];
    return [
      { timeSec: 0, xPct: 0, yPct: 0, rotationDeg: 0 },
      ...beats.flatMap((t) =>
        jolt.map(([xPct, yPct, rotationDeg], i) => ({
          timeSec: Number((t + 0.05 + i * 0.05).toFixed(2)),
          xPct,
          yPct,
          rotationDeg,
        }))
      ),
    ];
  };

  if (style === 'punch') return punchFrames();
  if (style === 'shake') return shakeFrames();
  if (style === 'hype') return normalizeKeyframes([...punchFrames(), ...shakeFrames()]);
  return [];
}

function evalPhaseTransform(
  phase: ClipAnimationPhase,
  progress: number
): Partial<ResolvedVisualState> {
  if (phase === 'none') return {};
  const eased = easeOutCubic(progress);
  const rem = 1 - eased;
  switch (phase) {
    case 'fade':
      return { opacity: eased };
    case 'zoom-in':
      return { scale: 0.82 + eased * 0.18, opacity: Math.min(1, eased * 1.4) };
    case 'zoom-out':
      return { scale: 1 + rem * 0.24, opacity: Math.min(1, eased * 1.4) };
    case 'slide-left':
      return { xPct: -24 * rem };
    case 'slide-right':
      return { xPct: 24 * rem };
    case 'slide-up':
      return { yPct: 24 * rem };
    case 'slide-down':
      return { yPct: -24 * rem };
    case 'spring-pop': {
      const back = easeOutBack(progress);
      return { scale: 0.72 + back * 0.28, opacity: Math.min(1, progress * 2.5) };
    }
    case 'spin-in':
      return { rotationDeg: -14 * rem, scale: 0.88 + eased * 0.12, opacity: eased };
    case 'blur-in':
      return { blurPx: rem * 12, scale: 1 + rem * 0.06, opacity: eased };
    case 'glitch-in':
      return {
        glitchOffsetPx: rem > 0.08 ? Math.sin(progress * 42) * 8 * rem : 0,
        opacity: progress < 0.15 ? 0.5 : 1,
      };
    default:
      return {};
  }
}

export function resolveClipAnimationTransform(
  animation: ClipAnimationConfig | undefined,
  localTimeSec: number,
  clipDurationSec: number
): ResolvedVisualState {
  const cfg = { ...DEFAULT_CLIP_ANIMATION, ...(animation || {}) };
  const dur = Math.max(0.05, clipDurationSec);
  const t = clamp(localTimeSec, 0, dur);
  const out: ResolvedVisualState = { ...DEFAULT_RESOLVED };

  if (cfg.inId !== 'none' && t < cfg.inDurationSec) {
    const p = t / Math.max(0.05, cfg.inDurationSec);
    const delta = evalPhaseTransform(cfg.inId, p);
    if (delta.scale !== undefined) out.scale *= delta.scale;
    if (delta.xPct !== undefined) out.xPct += delta.xPct;
    if (delta.yPct !== undefined) out.yPct += delta.yPct;
    if (delta.rotationDeg !== undefined) out.rotationDeg += delta.rotationDeg;
    if (delta.opacity !== undefined) out.opacity *= delta.opacity;
    if (delta.blurPx !== undefined) out.blurPx += delta.blurPx;
    if (delta.glitchOffsetPx !== undefined) out.glitchOffsetPx += delta.glitchOffsetPx;
  }

  if (cfg.outId !== 'none' && t > dur - cfg.outDurationSec) {
    const p = (dur - t) / Math.max(0.05, cfg.outDurationSec);
    const delta = evalPhaseTransform(cfg.outId, p);
    if (delta.scale !== undefined) out.scale *= delta.scale;
    if (delta.xPct !== undefined) out.xPct += delta.xPct;
    if (delta.yPct !== undefined) out.yPct += delta.yPct;
    if (delta.rotationDeg !== undefined) out.rotationDeg += delta.rotationDeg;
    if (delta.opacity !== undefined) out.opacity *= delta.opacity;
    if (delta.blurPx !== undefined) out.blurPx += delta.blurPx;
    if (delta.glitchOffsetPx !== undefined) out.glitchOffsetPx += delta.glitchOffsetPx;
  }

  return out;
}

export function resolveBoundaryTransitionState(
  transition: ClipTransitionConfig | undefined,
  timeUntilClipEndSec: number
): Partial<ResolvedVisualState> {
  if (!transition || transition.type === 'none') return {};
  const d = Math.max(0.1, transition.durationSec || 0.45);
  if (timeUntilClipEndSec < 0 || timeUntilClipEndSec > d) return {};
  const p = clamp(1 - timeUntilClipEndSec / d, 0, 1); // 0 -> 1 approaching clip end

  switch (transition.type) {
    case 'fade':
      return { opacity: 1 - p };
    case 'zoom':
      return { scale: 1 + p * 0.35, opacity: 1 - p * 0.85, blurPx: p * 4 };
    case 'flash':
      return { flashOpacity: Math.sin(p * Math.PI) * 0.92 };
    case 'wipe-left':
      return { clipPath: `inset(0 ${Math.round(p * 100)}% 0 0)` };
    case 'wipe-right':
      return { clipPath: `inset(0 0 0 ${Math.round(p * 100)}%)` };
    case 'wipe-up':
      return { clipPath: `inset(0 0 ${Math.round(p * 100)}% 0)` };
    case 'blur':
      return { blurPx: p * 16, opacity: 1 - p * 0.7 };
    case 'split': {
      const half = Math.round(p * 50);
      return { clipPath: `inset(${half}% 0 ${half}% 0)` };
    }
    case 'glitch':
      return { glitchOffsetPx: Math.sin(p * 50) * 14 * p, opacity: p > 0.88 ? 0.35 : 1 };
    case 'whip-pan':
      return { xPct: -p * 32, blurPx: Math.sin(p * Math.PI) * 14, opacity: 1 - p * 0.65 };
    case 'light-leak':
      return { flashOpacity: Math.sin(p * Math.PI) * 0.62, scale: 1 + p * 0.06, opacity: 1 - p * 0.55 };
    case 'iris-glow': {
      const rPct = Math.max(4, Math.round((1 - p) * 78));
      return { clipPath: `circle(${rPct}% at 50% 50%)` };
    }
    case 'swirl':
      return { rotationDeg: p * 18, scale: 1 - p * 0.25, blurPx: p * 8, opacity: 1 - p * 0.8 };
    case 'cinematic-zoom':
      return { scale: 1 + p * 0.55, blurPx: p * 10, opacity: 1 - p * 0.85 };
    default:
      return {};
  }
}

export function combineVisualStates(
  clips: TimelineClip[],
  activeClip: TimelineClip | null,
  currentTimeSec: number
): ResolvedVisualState {
  if (!activeClip) return { ...DEFAULT_RESOLVED };
  const clipStart = activeClip.timelineStartSec ?? 0;
  const clipDur = getClipDurationSec(activeClip);
  const localT = clamp(currentTimeSec - clipStart, 0, clipDur);
  const kf = resolveTransformAtTime(activeClip.keyframes, localT);
  const anim = resolveClipAnimationTransform(activeClip.animation, localT, clipDur);
  const timeLeft = clipStart + clipDur - currentTimeSec;
  const trans = resolveBoundaryTransitionState(activeClip.transitionOut, timeLeft);

  const orderedV1 = clips
    .filter((c) => c.keep && (c.trackId || 'V1') === 'V1')
    .sort((a, b) => (a.timelineStartSec ?? 0) - (b.timelineStartSec ?? 0));
  const idx = orderedV1.findIndex((c) => c.id === activeClip.id);
  const prevClip = idx > 0 ? orderedV1[idx - 1] : null;
  let enterTrans: Partial<ResolvedVisualState> = {};
  if (prevClip?.transitionOut && prevClip.transitionOut.type !== 'none' && localT < prevClip.transitionOut.durationSec) {
    const enterP = clamp(localT / Math.max(0.1, prevClip.transitionOut.durationSec), 0, 1);
    if (prevClip.transitionOut.type === 'fade' || prevClip.transitionOut.type === 'blur') {
      enterTrans = { opacity: enterP, blurPx: (1 - enterP) * 6 };
    } else if (prevClip.transitionOut.type === 'flash') {
      enterTrans = { flashOpacity: (1 - enterP) * 0.75 };
    }
  }

  return {
    scale: clamp(kf.scale * anim.scale * (trans.scale ?? 1), 0.2, 4),
    xPct: kf.xPct + anim.xPct,
    yPct: kf.yPct + anim.yPct,
    rotationDeg: kf.rotationDeg + anim.rotationDeg,
    opacity: clamp(kf.opacity * anim.opacity * (trans.opacity ?? 1) * (enterTrans.opacity ?? 1), 0, 1),
    blurPx: anim.blurPx + (trans.blurPx ?? 0) + (enterTrans.blurPx ?? 0),
    glitchOffsetPx: anim.glitchOffsetPx + (trans.glitchOffsetPx ?? 0),
    flashOpacity: Math.max(trans.flashOpacity ?? 0, enterTrans.flashOpacity ?? 0),
    clipPath: trans.clipPath,
  };
}

export function buildExtendedCssFilter(color: ColorAdjustments, extraBlurPx = 0): string | undefined {
  const parts: string[] = [];
  if (color.preset === 'bw') parts.push('grayscale(1)');
  else if (color.preset === 'vivid') parts.push('contrast(1.12) saturate(1.4)');
  else if (color.preset === 'warm') parts.push('sepia(0.18) saturate(1.18) brightness(1.03)');
  else if (color.preset === 'cinema') parts.push('contrast(1.16) brightness(0.98) saturate(0.92)');
  else if (color.preset === 'crisp') parts.push('contrast(1.07) saturate(1.06)');

  // LUT preset mapping for synchronized preview
  if (color.lutPreset === 'teal-orange') parts.push('contrast(1.14) saturate(1.22) sepia(0.12)');
  else if (color.lutPreset === 'kodachrome') parts.push('contrast(1.18) saturate(1.16) hue-rotate(-6deg)');
  else if (color.lutPreset === 'fuji-velvia') parts.push('contrast(1.1) saturate(1.36) brightness(1.02)');
  else if (color.lutPreset === 'cyberpunk') parts.push('contrast(1.22) saturate(1.45) hue-rotate(12deg)');
  else if (color.lutPreset === 'editorial') parts.push('contrast(1.05) saturate(0.95) brightness(1.02)');
  else if (color.lutPreset === 'bleach-bypass') parts.push('contrast(1.38) saturate(0.45) brightness(0.96)');
  else if (color.lutPreset === 'film-fade') parts.push('contrast(0.88) saturate(0.92) sepia(0.14) brightness(1.06)');
  else if (color.lutPreset === 'warm-daylight') parts.push('contrast(1.08) saturate(1.14) sepia(0.1) brightness(1.05)');
  else if (color.lutPreset === 'night-lift') parts.push('brightness(1.22) contrast(1.06) saturate(1.05)');

  const temp = Number(color.temperature) || 0;
  if (Math.abs(temp) > 0.02) {
    if (temp > 0) parts.push(`sepia(${(temp * 0.25).toFixed(2)}) saturate(${(1 + temp * 0.12).toFixed(2)})`);
    else parts.push(`hue-rotate(${(temp * 14).toFixed(1)}deg) saturate(${(1 - temp * 0.08).toFixed(2)})`);
  }

  const hi = Number(color.highlights) || 0;
  const sh = Number(color.shadows) || 0;
  const effBrightness = (color.brightness || 0) + sh * 0.14 + hi * 0.1;
  if (Math.abs(effBrightness) > 0.01) parts.push(`brightness(${clamp(1 + effBrightness, 0.5, 1.7).toFixed(2)})`);

  const effContrast = (color.contrast || 1) + (hi - sh) * 0.12;
  if (Math.abs(effContrast - 1) > 0.02) parts.push(`contrast(${clamp(effContrast, 0.5, 2.0).toFixed(2)})`);

  if (Math.abs((color.saturation ?? 1) - 1) > 0.02) {
    parts.push(`saturate(${clamp(color.saturation, 0, 2.2).toFixed(2)})`);
  }

  const fx = color.fxStyle || 'none';
  const fxInt = clamp(color.fxIntensity ?? 0.65, 0, 1);
  if (fx === 'ink-bleed') parts.push(`contrast(${(1.25 + fxInt * 0.45).toFixed(2)}) saturate(${(1 - fxInt * 0.45).toFixed(2)})`);
  else if (fx === 'halftone') parts.push(`contrast(${(1.2 + fxInt * 0.35).toFixed(2)}) saturate(${(1 + fxInt * 0.25).toFixed(2)})`);
  else if (fx === 'bloom') parts.push(`brightness(${(1 + fxInt * 0.09).toFixed(2)}) contrast(1.05)`);
  else if (fx === 'vhs-tape') parts.push(`contrast(${(1.08 + fxInt * 0.14).toFixed(2)}) saturate(${(0.88 + fxInt * 0.2).toFixed(2)}) sepia(0.12)`);
  else if (fx === 'pixelate') parts.push(`blur(${(2.5 + fxInt * 8).toFixed(1)}px)`);

  if (extraBlurPx > 0.2) parts.push(`blur(${extraBlurPx.toFixed(1)}px)`);
  return parts.length ? parts.join(' ') : undefined;
}

/**
 * Parses a standard Resolve/Adobe 3D .cube LUT file and derives calibrated tone/color adjustments
 * so uploaded LUTs reflect accurately in live preview and export filters.
 */
export function parseCubeLutSummary(text: string): {
  size: number;
  brightness: number;
  contrast: number;
  saturation: number;
  temperature: number;
} {
  let size = 0;
  const triples: Array<[number, number, number]> = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts[0] === 'LUT_3D_SIZE') {
      size = Number(parts[1]) || 0;
    } else if (/^[-+\d.]/.test(parts[0]) && parts.length >= 3) {
      const r = Number(parts[0]);
      const g = Number(parts[1]);
      const b = Number(parts[2]);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        triples.push([r, g, b]);
      }
    }
  }
  if (!size || triples.length < 8) {
    throw new Error('Invalid 3D .cube LUT file (missing LUT_3D_SIZE or color rows).');
  }
  let rBias = 0;
  let bBias = 0;
  let lumaShift = 0;
  let satBoost = 0;
  for (const [r, g, b] of triples) {
    rBias += r - b;
    bBias += g - (r + b) / 2;
    const avg = (r + g + b) / 3;
    lumaShift += avg - 0.5;
    satBoost += Math.max(r, g, b) - Math.min(r, g, b);
  }
  const n = triples.length;
  const meanR = rBias / n;
  const meanSat = satBoost / n;
  return {
    size,
    brightness: Number(clamp(lumaShift / n * 0.15, -0.2, 0.2).toFixed(2)),
    contrast: Number(clamp(1.06 + Math.abs(meanR) * 0.2, 0.85, 1.35).toFixed(2)),
    saturation: Number(clamp(0.85 + meanSat * 0.45, 0.5, 1.6).toFixed(2)),
    temperature: Number(clamp(meanR * 1.4, -0.6, 0.6).toFixed(2)),
  };
}

export interface DirectorEditPlan {
  summary: string;
  aspectGuide?: AspectGuide;
  aspectFitMode?: AspectFitMode;
  playbackSpeed?: number;
  quickMotion?: QuickMotionStyle;
  animationIn?: ClipAnimationPhase;
  animationOut?: ClipAnimationPhase;
  transitionOut?: ClipTransitionType;
  colorPreset?: ColorPreset;
  lutPreset?: ColorLutPreset;
  fxStyle?: VisualFxStyle;
  fxIntensity?: number;
  captionStyle?: CaptionStylePreset;
  captionPosition?: CaptionPosition;
  burnCaptions?: boolean;
  runMagicCut?: boolean;
  runTranscribe?: boolean;
  cleanAudio?: boolean;
  duckBgm?: boolean;
  speedRamp?: SpeedRampPreset;
  eqPreset?: AudioEqPreset;
  overlayText?: string;
  stickerBadge?: StickerBadgeKind;
  progressBarEnabled?: boolean;
  visualizerEnabled?: boolean;
  vignette?: number;
  grain?: number;
  callouts: CalloutOverlay[];
}

export function buildVideoDirectorSystemPrompt(durationSec: number): string {
  return [
    'You are MUXARO AI Video Director inside a timeline NLE studio.',
    `The active timeline is ${Math.max(1, durationSec).toFixed(1)} seconds long.`,
    'When the user asks to edit, animate, stylize, format, or transform the video, respond ONLY with valid JSON matching this exact schema (omit keys you do not want to change):',
    '{',
    '  "summary": "Short plain explanation of edits applied (<= 160 chars)",',
    '  "aspectGuide": "original" | "16:9" | "9:16" | "1:1" | "4:5" | "21:9",',
    '  "aspectFitMode": "crop" | "pad-dark" | "pad-blur",',
    '  "playbackSpeed": number (0.5 to 2.5),',
    '  "quickMotion": "none" | "punch" | "push" | "shake" | "hype" | "smooth-zoom" | "handheld",',
    '  "animationIn": "none" | "fade" | "zoom-in" | "zoom-out" | "slide-left" | "slide-up" | "spring-pop" | "spin-in" | "blur-in" | "glitch-in",',
    '  "animationOut": "none" | "fade" | "zoom-out" | "slide-left" | "blur-in",',
    '  "transitionOut": "none" | "fade" | "zoom" | "flash" | "wipe-left" | "wipe-up" | "blur" | "split" | "glitch" | "whip-pan" | "light-leak" | "iris-glow" | "swirl" | "cinematic-zoom",',
    '  "colorPreset": "none" | "cinema" | "vivid" | "warm" | "crisp" | "bw",',
    '  "lutPreset": "none" | "teal-orange" | "kodachrome" | "fuji-velvia" | "cyberpunk" | "editorial" | "bleach-bypass" | "film-fade" | "warm-daylight" | "night-lift",',
    '  "fxStyle": "none" | "vignette" | "film-grain" | "bloom" | "chromatic-rgb" | "halftone" | "light-leak-fx" | "vhs-tape" | "crt-scanlines" | "pixelate" | "neon-outline" | "cyan-outline" | "frosted-glass" | "ink-bleed" | "cinematic-depth",',
    '  "speedRamp": "none" | "hero-ramp" | "bullet-time" | "fast-in-slow-out" | "jump-pulse",',
    '  "fxIntensity": number (0.2 to 1.0),',
    '  "captionStyle": "classic" | "boxed" | "karaoke" | "minimal",',
    '  "captionPosition": "bottom" | "center" | "top",',
    '  "burnCaptions": boolean,',
    '  "runMagicCut": boolean,',
    '  "runTranscribe": boolean,',
    '  "cleanAudio": boolean,',
    '  "duckBgm": boolean,',
    '  "eqPreset": "flat" | "podcast-voice" | "warm-bass" | "crisp-treble",',
    '  "overlayText": string (optional lower-third banner <= 55 chars),',
    '  "stickerBadge": "none" | "rec" | "new" | "tip" | "verified" | "arrow-down",',
    '  "progressBarEnabled": boolean,',
    '  "visualizerEnabled": boolean,',
    '  "vignette": number (0 to 1),',
    '  "grain": number (0 to 1),',
    '  "callouts": [{ "startSec": number, "endSec": number, "text": "SHORT 2-4 WORDS", "style": "pill" | "neon" | "editorial" | "alert", "yPct": number (18..82) }]',
    '}',
  ].join('\n');
}

export function sanitizeAndNormalizeDirectorPlan(rawInput: unknown, durationSec: number): DirectorEditPlan | null {
  let obj: Record<string, unknown> | null = null;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const jsonCandidate = fence?.[1]?.trim() || trimmed.match(/\{[\s\S]*\}/)?.[0] || '';
    if (!jsonCandidate) return null;
    try {
      obj = JSON.parse(jsonCandidate) as Record<string, unknown>;
    } catch {
      return null;
    }
  } else if (rawInput && typeof rawInput === 'object') {
    obj = rawInput as Record<string, unknown>;
  }
  if (!obj) return null;

  const d = Math.max(0.5, Number(durationSec) || 10);
  const aspects = new Set<AspectGuide>(['original', '16:9', '9:16', '1:1', '4:5', '4:3', '2:3', '21:9']);
  const fits = new Set<AspectFitMode>(['crop', 'pad-dark', 'pad-blur']);
  const motions = new Set<QuickMotionStyle>(['none', 'punch', 'push', 'shake', 'hype', 'smooth-zoom', 'handheld']);
  const anims = new Set<ClipAnimationPhase>(ANIMATION_PHASE_OPTIONS.map((a) => a.id));
  const trans = new Set<ClipTransitionType>(TRANSITION_OPTIONS.map((t) => t.id));
  const colors = new Set<ColorPreset>(['none', 'cinema', 'vivid', 'warm', 'crisp', 'bw']);
  const luts = new Set<ColorLutPreset>(COLOR_LUT_OPTIONS.map((l) => l.id));
  const fxs = new Set<VisualFxStyle>(VISUAL_FX_OPTIONS.map((f) => f.id));
  const capStyles = new Set<CaptionStylePreset>(['classic', 'boxed', 'karaoke', 'minimal']);
  const capPos = new Set<CaptionPosition>(['bottom', 'center', 'top']);
  const eqs = new Set<AudioEqPreset>(['flat', 'podcast-voice', 'warm-bass', 'crisp-treble']);
  const speedRamps = new Set<SpeedRampPreset>(['none', 'hero-ramp', 'bullet-time', 'fast-in-slow-out', 'jump-pulse']);
  const stickers = new Set<StickerBadgeKind>(['none', 'rec', 'new', 'tip', 'verified', 'arrow-down']);

  const callouts: CalloutOverlay[] = [];
  if (Array.isArray(obj.callouts)) {
    for (let i = 0; i < Math.min(8, obj.callouts.length); i += 1) {
      const raw = obj.callouts[i] as Record<string, unknown>;
      if (!raw || typeof raw !== 'object') continue;
      const startSec = clamp(Number(raw.startSec), 0, Math.max(0, d - 0.6));
      const endSec = clamp(Number(raw.endSec) || startSec + 1.8, startSec + 0.6, d);
      const text = String(raw.text || '').trim().slice(0, 40);
      if (!text) continue;
      const styleRaw = String(raw.style || 'pill');
      const style = (['pill', 'neon', 'editorial', 'alert'].includes(styleRaw) ? styleRaw : 'pill') as CalloutOverlay['style'];
      callouts.push({
        id: `ai-call-${Date.now()}-${i}`,
        startSec: Number(startSec.toFixed(2)),
        endSec: Number(endSec.toFixed(2)),
        text,
        style,
        yPct: Math.round(clamp(Number(raw.yPct) || 24, 14, 82)),
      });
    }
  }

  return {
    summary: String(obj.summary || 'Applied AI Director video edit plan.').slice(0, 200),
    aspectGuide: aspects.has(obj.aspectGuide as AspectGuide) ? (obj.aspectGuide as AspectGuide) : undefined,
    aspectFitMode: fits.has(obj.aspectFitMode as AspectFitMode) ? (obj.aspectFitMode as AspectFitMode) : undefined,
    playbackSpeed: Number.isFinite(Number(obj.playbackSpeed)) ? clamp(Number(obj.playbackSpeed), 0.25, 4) : undefined,
    quickMotion: motions.has(obj.quickMotion as QuickMotionStyle) ? (obj.quickMotion as QuickMotionStyle) : undefined,
    animationIn: anims.has(obj.animationIn as ClipAnimationPhase) ? (obj.animationIn as ClipAnimationPhase) : undefined,
    animationOut: anims.has(obj.animationOut as ClipAnimationPhase) ? (obj.animationOut as ClipAnimationPhase) : undefined,
    transitionOut: trans.has(obj.transitionOut as ClipTransitionType) ? (obj.transitionOut as ClipTransitionType) : undefined,
    colorPreset: colors.has(obj.colorPreset as ColorPreset) ? (obj.colorPreset as ColorPreset) : undefined,
    lutPreset: luts.has(obj.lutPreset as ColorLutPreset) ? (obj.lutPreset as ColorLutPreset) : undefined,
    fxStyle: fxs.has(obj.fxStyle as VisualFxStyle) ? (obj.fxStyle as VisualFxStyle) : undefined,
    fxIntensity: Number.isFinite(Number(obj.fxIntensity)) ? clamp(Number(obj.fxIntensity), 0, 1) : undefined,
    captionStyle: capStyles.has(obj.captionStyle as CaptionStylePreset) ? (obj.captionStyle as CaptionStylePreset) : undefined,
    captionPosition: capPos.has(obj.captionPosition as CaptionPosition) ? (obj.captionPosition as CaptionPosition) : undefined,
    burnCaptions: typeof obj.burnCaptions === 'boolean' ? obj.burnCaptions : undefined,
    runMagicCut: typeof obj.runMagicCut === 'boolean' ? obj.runMagicCut : undefined,
    runTranscribe: typeof obj.runTranscribe === 'boolean' ? obj.runTranscribe : undefined,
    cleanAudio: typeof obj.cleanAudio === 'boolean' ? obj.cleanAudio : undefined,
    duckBgm: typeof obj.duckBgm === 'boolean' ? obj.duckBgm : undefined,
    speedRamp: speedRamps.has(obj.speedRamp as SpeedRampPreset) ? (obj.speedRamp as SpeedRampPreset) : undefined,
    eqPreset: eqs.has(obj.eqPreset as AudioEqPreset) ? (obj.eqPreset as AudioEqPreset) : undefined,
    overlayText: typeof obj.overlayText === 'string' && obj.overlayText.trim() ? obj.overlayText.trim().slice(0, 60) : undefined,
    stickerBadge: stickers.has(obj.stickerBadge as StickerBadgeKind) ? (obj.stickerBadge as StickerBadgeKind) : undefined,
    progressBarEnabled: typeof obj.progressBarEnabled === 'boolean' ? obj.progressBarEnabled : undefined,
    visualizerEnabled: typeof obj.visualizerEnabled === 'boolean' ? obj.visualizerEnabled : undefined,
    vignette: Number.isFinite(Number(obj.vignette)) ? clamp(Number(obj.vignette), 0, 1) : undefined,
    grain: Number.isFinite(Number(obj.grain)) ? clamp(Number(obj.grain), 0, 1) : undefined,
    callouts,
  };
}

export function buildDeterministicDirectorPlan(prompt: string, durationSec: number): DirectorEditPlan {
  const q = prompt.toLowerCase();
  const d = Math.max(2, Number(durationSec) || 10);
  const plan: DirectorEditPlan = {
    summary: 'Applied smart multi-pass edit rules locally.',
    callouts: [],
  };

  if (/\b(viral|crazy|hype|energy|mrbeast|hormozi|fast|punchy)\b/.test(q)) {
    plan.summary = 'Applied High-Energy Viral Shorts look (9:16, Punch + Shake, Karaoke Captions, Vignette)';
    plan.aspectGuide = '9:16';
    plan.aspectFitMode = 'crop';
    plan.quickMotion = 'hype';
    plan.animationIn = 'spring-pop';
    plan.transitionOut = 'flash';
    plan.captionStyle = 'karaoke';
    plan.captionPosition = 'center';
    plan.burnCaptions = true;
    plan.progressBarEnabled = true;
    plan.lutPreset = 'fuji-velvia';
    plan.cleanAudio = true;
    plan.runMagicCut = true;
    plan.callouts = [
      { id: `auto-1-${Date.now()}`, startSec: 0.4, endSec: Math.min(d, 2.4), text: 'WATCH THIS FIRST', style: 'alert', yPct: 22 },
    ];
  } else if (/\b(cinematic|film|movie|moody|dramatic|teal)\b/.test(q)) {
    plan.summary = 'Applied Cinematic look (Teal & Orange LUT, Slow Push, Vignette & Grain)';
    plan.quickMotion = 'push';
    plan.animationIn = 'fade';
    plan.animationOut = 'fade';
    plan.transitionOut = 'blur';
    plan.colorPreset = 'cinema';
    plan.lutPreset = 'teal-orange';
    plan.fxStyle = 'vignette';
    plan.vignette = 0.45;
    plan.grain = 0.22;
    plan.captionStyle = 'minimal';
  } else if (/\b(podcast|interview|talking|clean|minimal)\b/.test(q)) {
    plan.summary = 'Applied Podcast / Talking-Head clarity (Podcast EQ, Editorial Look, Boxed Captions)';
    plan.quickMotion = 'smooth-zoom';
    plan.animationIn = 'zoom-in';
    plan.transitionOut = 'zoom';
    plan.cleanAudio = true;
    plan.eqPreset = 'podcast-voice';
    plan.lutPreset = 'editorial';
    plan.captionStyle = 'boxed';
    plan.burnCaptions = true;
    plan.runMagicCut = true;
  } else if (/\b(cyber|glitch|neon|gaming|rgb)\b/.test(q)) {
    plan.summary = 'Applied Cyberpunk Glitch FX (RGB Shift, Neon Halo, Glitch Cut & Zoom)';
    plan.quickMotion = 'punch';
    plan.animationIn = 'glitch-in';
    plan.transitionOut = 'glitch';
    plan.lutPreset = 'cyberpunk';
    plan.fxStyle = 'chromatic-rgb';
    plan.fxIntensity = 0.72;
  }

  // Explicit keyword overrides so chat edits stack deterministically
  if (/\b(9:16|reels?|tiktok|shorts?)\b/.test(q)) plan.aspectGuide = '9:16';
  else if (/\b(16:9|youtube|landscape)\b/.test(q)) plan.aspectGuide = '16:9';
  else if (/\b(1:1|square)\b/.test(q)) plan.aspectGuide = '1:1';
  if (/\bpunch\b/.test(q)) plan.quickMotion = 'punch';
  if (/\bshake\b/.test(q)) plan.quickMotion = 'shake';
  if (/\bhype\b/.test(q)) plan.quickMotion = 'hype';
  if (/\bpush\b/.test(q)) plan.quickMotion = 'push';
  if (/\b(fade|dissolve)\b/.test(q)) plan.transitionOut = 'fade';
  if (/\b(wipe)\b/.test(q)) plan.transitionOut = 'wipe-left';
  if (/\b(flash)\b/.test(q)) plan.transitionOut = 'flash';
  if (/\b(glitch)\b/.test(q)) {
    plan.transitionOut = 'glitch';
    if (!plan.fxStyle) plan.fxStyle = 'chromatic-rgb';
  }
  if (/\b(zoom)\b/.test(q) && !plan.transitionOut) plan.transitionOut = 'zoom';
  if (/\b(teal)\b/.test(q)) plan.lutPreset = 'teal-orange';
  if (/\b(kodak|kodachrome)\b/.test(q)) plan.lutPreset = 'kodachrome';
  if (/\b(velvia|fuji)\b/.test(q)) plan.lutPreset = 'fuji-velvia';
  if (/\b(cyberpunk)\b/.test(q)) plan.lutPreset = 'cyberpunk';
  if (/\b(grain)\b/.test(q)) {
    plan.fxStyle = 'film-grain';
    plan.grain = 0.35;
  }
  if (/\b(bloom|glow)\b/.test(q)) plan.fxStyle = 'bloom';
  if (/\b(neon)\b/.test(q)) plan.fxStyle = 'neon-outline';
  if (/\b(whip|whip-pan)\b/.test(q)) plan.transitionOut = 'whip-pan';
  if (/\b(light\s*leak|flare)\b/.test(q)) {
    plan.transitionOut = 'light-leak';
    plan.fxStyle = 'light-leak-fx';
  }
  if (/\b(iris|circle)\b/.test(q)) plan.transitionOut = 'iris-glow';
  if (/\b(bleach|gritty)\b/.test(q)) plan.lutPreset = 'bleach-bypass';
  if (/\b(fade\s*film|vintage|wash)\b/.test(q)) plan.lutPreset = 'film-fade';
  if (/\b(daylight|brighten)\b/.test(q)) plan.lutPreset = 'warm-daylight';
  if (/\b(night|dark|shadows)\b/.test(q)) plan.lutPreset = 'night-lift';
  if (/\b(slow\s*mo|speed\s*ramp|bullet)\b/.test(q)) plan.speedRamp = /\bbullet\b/.test(q) ? 'bullet-time' : 'hero-ramp';
  if (/\b(duck|carve)\b/.test(q)) plan.duckBgm = true;
  if (/\b(crt|retro|vhs)\b/.test(q)) {
    plan.fxStyle = /\bvhs\b/.test(q) ? 'vhs-tape' : 'crt-scanlines';
    plan.grain = 0.25;
    if (!plan.lutPreset) plan.lutPreset = 'kodachrome';
  }
  if (/\b(pixelate|blur\s*video|censor)\b/.test(q)) plan.fxStyle = 'pixelate';
  if (/\b(karaoke)\b/.test(q)) plan.captionStyle = 'karaoke';

  return plan;
}

export function computeLocalViralityAudit(params: {
  durationSec: number;
  clips: TimelineClip[];
  transcriptLines: TranscriptSegment[];
  showCaptions: boolean;
  aspectGuide: AspectGuide;
  cleanAudio: boolean;
  progressBarEnabled: boolean;
}): ViralityAuditResult {
  const { durationSec, clips, transcriptLines, showCaptions, aspectGuide, cleanAudio, progressBarEnabled } = params;
  const kept = clips.filter((c) => c.keep);
  const avgClipSec = kept.length ? durationSec / kept.length : durationSec;
  const hasMotion = kept.some(
    (c) => (c.keyframes && c.keyframes.length > 0) || (c.animation && (c.animation.inId !== 'none' || c.animation.quickStyle !== 'none'))
  );
  const hasTransitions = kept.some((c) => c.transitionOut && c.transitionOut.type !== 'none');

  const hookScore = transcriptLines[0]?.text ? 82 : hasMotion ? 74 : 52;
  const pacingScore = avgClipSec <= 4.5 ? 88 : avgClipSec <= 8 ? 75 : 58;
  const captionScore = showCaptions && transcriptLines.length > 0 ? 90 : showCaptions ? 68 : 42;
  const visualScore = (hasMotion ? 28 : 0) + (hasTransitions ? 20 : 0) + (aspectGuide === '9:16' ? 24 : 14) + (progressBarEnabled ? 18 : 6);
  const audioScore = cleanAudio ? 88 : 66;

  const overall = Math.round((hookScore * 0.25 + pacingScore * 0.25 + captionScore * 0.2 + visualScore * 0.2 + audioScore * 0.1));
  const verdict = overall >= 82 ? 'Viral Ready' : overall >= 68 ? 'Strong' : overall >= 54 ? 'Promising' : 'Needs Energy';

  const strengths: string[] = [];
  const improvements: string[] = [];
  if (showCaptions && transcriptLines.length > 0) strengths.push('Synced captions boost silent-autoplay watch time.');
  else improvements.push('Generate Whisper captions and enable Karaoke highlighting.');

  if (hasMotion) strengths.push('Active keyframes / motion presets prevent static visual fatigue.');
  else improvements.push('Apply "Punch Cut" or "Spring Pop" motion on track V1.');

  if (cleanAudio) strengths.push('AI noise reduction & loudness normalization enabled.');
  else improvements.push('Enable AI Noise Suppress & Loudnorm for crisp voice clarity.');

  if (aspectGuide === '9:16') strengths.push('Formatted natively in 9:16 vertical Shorts/Reels frame.');
  else improvements.push('Switch aspect ratio to 9:16 for Reels, Shorts & TikTok reach.');

  return {
    overallScore: clamp(overall, 10, 99),
    verdict,
    summary: `Scored ${clamp(overall, 10, 99)}/100 (${verdict}) across hook, cut pacing, visual motion, and captions.`,
    dimensions: [
      { key: 'hook', label: 'Opening Hook (0-3s)', score: hookScore, note: hasMotion ? 'Dynamic entry motion' : 'Add fast opening zoom or callout' },
      { key: 'pacing', label: 'Cut & Beat Pacing', score: pacingScore, note: `Avg segment: ${avgClipSec.toFixed(1)}s` },
      { key: 'visual', label: 'Visual Motion & FX', score: clamp(visualScore, 20, 96), note: hasTransitions ? 'Motion + transitions active' : 'Add clip transitions or punch zooms' },
      { key: 'captions', label: 'Captions & Clarity', score: captionScore, note: transcriptLines.length ? `${transcriptLines.length} lines synced` : 'No transcript lines yet' },
      { key: 'audio', label: 'Audio Cleanliness', score: audioScore, note: cleanAudio ? 'Denoise + norm active' : 'Raw mic/source gain' },
    ],
    strengths,
    improvements,
    recommendedPrompt: 'Crazy viral edit: 9:16 vertical, Magic Cut silences, Punch + Shake beats, Karaoke captions, clean audio & retention bar',
  };
}
