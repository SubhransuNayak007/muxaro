'use client';

import React, { useState } from 'react';
import { Diamond, Film, Layers, Plus, RotateCcw, Sparkles, Trash2, Upload, Zap } from 'lucide-react';
import {
  ANIMATION_PHASE_OPTIONS,
  buildQuickMotionKeyframes,
  COLOR_LUT_OPTIONS,
  DEFAULT_CLIP_ANIMATION,
  DEFAULT_CLIP_TRANSITION,
  parseCubeLutSummary,
  QUICK_MOTION_OPTIONS,
  removeKeyframeNearTime,
  resolveTransformAtTime,
  TRANSITION_OPTIONS,
  upsertKeyframeAtTime,
  VISUAL_FX_OPTIONS,
} from '@/lib/video/studio-effects-and-ai';
import { getClipDurationSec } from '@/lib/video/timeline-math';
import type {
  ChromaKeyConfig,
  ClipAnimationPhase,
  ClipTransitionType,
  ColorAdjustments,
  ColorPreset,
  QuickMotionStyle,
  TimelineClip,
  TranscriptSegment,
  VisualFxStyle,
} from './types';

export interface MotionEffectsInspectorProps {
  mode: 'animate' | 'effects';
  currentTime: number;
  selectedClip: TimelineClip | null;
  clips: TimelineClip[];
  transcriptLines: TranscriptSegment[];
  onUpdateClip: (id: string, patch: Partial<TimelineClip>) => void;
  onApplyTransitionToAllClips: (type: ClipTransitionType, durationSec: number) => void;
  onSeekTo: (sec: number) => void;
  color: ColorAdjustments;
  onChangeColor: (next: ColorAdjustments) => void;
  chromaKey: ChromaKeyConfig;
  onChangeChromaKey: (next: ChromaKeyConfig) => void;
}

export default function MotionEffectsInspector({
  mode,
  currentTime,
  selectedClip,
  transcriptLines,
  onUpdateClip,
  onApplyTransitionToAllClips,
  onSeekTo,
  color,
  onChangeColor,
  chromaKey,
  onChangeChromaKey,
}: MotionEffectsInspectorProps) {
  const [lutError, setLutError] = useState<string | null>(null);

  const clipAnim = { ...DEFAULT_CLIP_ANIMATION, ...(selectedClip?.animation || {}) };
  const clipTrans = { ...DEFAULT_CLIP_TRANSITION, ...(selectedClip?.transitionOut || {}) };
  const clipDur = selectedClip ? getClipDurationSec(selectedClip) : 4;
  const clipLocalTime = selectedClip
    ? Math.max(0, Math.min(clipDur, currentTime - (selectedClip.timelineStartSec ?? 0)))
    : 0;
  const currentKfTransform = selectedClip ? resolveTransformAtTime(selectedClip.keyframes, clipLocalTime) : null;

  const [kfScale, setKfScale] = useState(1.12);
  const [kfXPct, setKfXPct] = useState(0);
  const [kfYPct, setKfYPct] = useState(0);
  const [kfRot, setKfRot] = useState(0);

  const cueTimes = transcriptLines
    .filter((l) => !l.excluded && selectedClip && l.startSec >= (selectedClip.timelineStartSec ?? 0))
    .map((l) => Number((l.startSec - (selectedClip?.timelineStartSec ?? 0)).toFixed(2)));

  const handleApplyQuickMotion = (style: QuickMotionStyle) => {
    if (!selectedClip) return;
    const keyframes = buildQuickMotionKeyframes(style, clipDur, cueTimes);
    onUpdateClip(selectedClip.id, {
      animation: { ...clipAnim, quickStyle: style },
      keyframes,
    });
  };

  const handleAddPlayheadKeyframe = () => {
    if (!selectedClip) return;
    const nextKf = upsertKeyframeAtTime(selectedClip.keyframes || [], clipLocalTime, {
      scale: kfScale,
      xPct: kfXPct,
      yPct: kfYPct,
      rotationDeg: kfRot,
      opacity: 1,
    });
    onUpdateClip(selectedClip.id, { keyframes: nextKf });
  };

  if (mode === 'animate') {
    return (
      <div className="space-y-3 text-xs text-content">
        {!selectedClip ? (
          <div className="p-3 rounded-xl border border-line bg-surface-elevated text-content-secondary text-[11px]">
            Select any clip on the timeline to customize beat motion, animations, keyframes, and transitions.
          </div>
        ) : (
          <>
            {/* 1. One-Click Beat-Synced Quick Motion */}
            <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold inline-flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-brand" />
                  Beat-Synced Motion Styles
                </span>
                <span className="text-[10px] font-mono text-content-secondary truncate max-w-[110px]">
                  {selectedClip.label}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {QUICK_MOTION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.hint}
                    onClick={() => handleApplyQuickMotion(opt.id)}
                    className={`p-2 rounded-lg border text-left ${
                      clipAnim.quickStyle === opt.id
                        ? 'border-brand bg-brand/15 text-brand font-semibold'
                        : 'border-line bg-surface text-content hover:border-brand/60'
                    }`}
                  >
                    <div className="text-[11px] font-semibold">{opt.label}</div>
                    <div className="text-[9px] text-content-secondary truncate">{opt.hint}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Custom In & Out Clip Animations */}
            <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2.5">
              <span className="font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-brand" />
                Custom Entrance &amp; Exit Animations
              </span>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[10px] text-content-secondary">In Animation</span>
                  <select
                    aria-label="In animation"
                    value={clipAnim.inId}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, {
                        animation: { ...clipAnim, inId: e.target.value as ClipAnimationPhase },
                      })
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-line bg-surface text-[11px]"
                  >
                    {ANIMATION_PHASE_OPTIONS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] text-content-secondary">Out Animation</span>
                  <select
                    aria-label="Out animation"
                    value={clipAnim.outId}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, {
                        animation: { ...clipAnim, outId: e.target.value as ClipAnimationPhase },
                      })
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-line bg-surface text-[11px]"
                  >
                    {ANIMATION_PHASE_OPTIONS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px] text-content-secondary">
                <label>
                  In Dur ({clipAnim.inDurationSec.toFixed(2)}s)
                  <input
                    type="range"
                    min={0.15}
                    max={2.0}
                    step={0.05}
                    value={clipAnim.inDurationSec}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, {
                        animation: { ...clipAnim, inDurationSec: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-brand"
                  />
                </label>
                <label>
                  Out Dur ({clipAnim.outDurationSec.toFixed(2)}s)
                  <input
                    type="range"
                    min={0.15}
                    max={2.0}
                    step={0.05}
                    value={clipAnim.outDurationSec}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, {
                        animation: { ...clipAnim, outDurationSec: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-brand"
                  />
                </label>
              </div>
            </div>

            {/* 3. Boundary Transitions Between Clips */}
            <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-brand" />
                  Clip Exit Transition
                </span>
                <button
                  type="button"
                  onClick={() => onApplyTransitionToAllClips(clipTrans.type, clipTrans.durationSec)}
                  className="text-[10px] font-semibold text-brand hover:underline"
                >
                  Apply to All Cuts
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {TRANSITION_OPTIONS.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() =>
                      onUpdateClip(selectedClip.id, {
                        transitionOut: { type: tr.id, durationSec: clipTrans.durationSec },
                      })
                    }
                    className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium truncate ${
                      clipTrans.type === tr.id
                        ? 'border-brand bg-brand text-brand-fg font-semibold'
                        : 'border-line bg-surface hover:border-brand/60'
                    }`}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>
              {clipTrans.type !== 'none' && (
                <label className="block text-[10px] text-content-secondary pt-1">
                  Transition Duration ({clipTrans.durationSec.toFixed(2)}s)
                  <input
                    type="range"
                    min={0.15}
                    max={1.2}
                    step={0.05}
                    value={clipTrans.durationSec}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, {
                        transitionOut: { type: clipTrans.type, durationSec: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-brand"
                  />
                </label>
              )}
            </div>

            {/* 4. Custom Keyframe Inspector */}
            <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold inline-flex items-center gap-1.5">
                  <Diamond className="w-3.5 h-3.5 text-amber-500" />
                  Keyframes @ {clipLocalTime.toFixed(2)}s
                </span>
                {selectedClip.keyframes && selectedClip.keyframes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onUpdateClip(selectedClip.id, { keyframes: [] })}
                    className="text-[10px] text-error font-semibold"
                  >
                    Clear All
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-[10px] text-content-secondary">
                <label>
                  Scale ({kfScale.toFixed(2)}x)
                  <input
                    type="range"
                    min={0.6}
                    max={2.0}
                    step={0.02}
                    value={kfScale}
                    onChange={(e) => setKfScale(Number(e.target.value))}
                    className="w-full accent-brand"
                  />
                </label>
                <label>
                  Rotation ({kfRot}°)
                  <input
                    type="range"
                    min={-25}
                    max={25}
                    step={1}
                    value={kfRot}
                    onChange={(e) => setKfRot(Number(e.target.value))}
                    className="w-full accent-brand"
                  />
                </label>
                <label>
                  Pan X ({kfXPct}%)
                  <input
                    type="range"
                    min={-25}
                    max={25}
                    step={1}
                    value={kfXPct}
                    onChange={(e) => setKfXPct(Number(e.target.value))}
                    className="w-full accent-brand"
                  />
                </label>
                <label>
                  Pan Y ({kfYPct}%)
                  <input
                    type="range"
                    min={-25}
                    max={25}
                    step={1}
                    value={kfYPct}
                    onChange={(e) => setKfYPct(Number(e.target.value))}
                    className="w-full accent-brand"
                  />
                </label>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAddPlayheadKeyframe}
                  className="flex-1 py-1.5 rounded-lg bg-brand text-brand-fg font-semibold text-[11px] inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Set Keyframe Here</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(selectedClip.id, {
                      keyframes: removeKeyframeNearTime(selectedClip.keyframes || [], clipLocalTime),
                    })
                  }
                  title="Delete keyframe near playhead"
                  className="p-1.5 rounded-lg border border-line bg-surface text-content-secondary hover:text-error"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {currentKfTransform && selectedClip.keyframes && selectedClip.keyframes.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {selectedClip.keyframes.map((kf, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSeekTo((selectedClip.timelineStartSec ?? 0) + kf.timeSec)}
                      className="px-1.5 py-0.5 rounded bg-surface border border-line text-[10px] font-mono hover:border-brand"
                    >
                      ◆ {kf.timeSec.toFixed(1)}s {kf.scale ? `${kf.scale.toFixed(2)}x` : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  // EFFECTS, PRO COLOR GRADING, 3D LUT & CHROMA KEY
  return (
    <div className="space-y-3 text-xs text-content">
      {/* Visual & Subject Effects */}
      <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
        <span className="font-semibold flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-brand" />
          Visual &amp; Subject Effects
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {VISUAL_FX_OPTIONS.map((fx) => (
            <button
              key={fx.id}
              type="button"
              onClick={() => onChangeColor({ ...color, fxStyle: fx.id as VisualFxStyle })}
              className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium text-left truncate ${
                (color.fxStyle || 'none') === fx.id
                  ? 'border-brand bg-brand text-brand-fg font-semibold'
                  : 'border-line bg-surface hover:border-brand/60'
              }`}
            >
              {fx.label}
            </button>
          ))}
        </div>

        {(color.fxStyle || 'none') !== 'none' && (
          <label className="block text-[10px] text-content-secondary pt-1">
            Effect Intensity ({Math.round((color.fxIntensity ?? 0.65) * 100)}%)
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={color.fxIntensity ?? 0.65}
              onChange={(e) => onChangeColor({ ...color, fxIntensity: Number(e.target.value) })}
              className="w-full accent-brand"
            />
          </label>
        )}
      </div>

      {/* 3D LUT Looks & Custom .cube Importer */}
      <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold">Film LUTs &amp; Color Looks</span>
          <label className="px-2 py-0.5 rounded-md border border-line bg-surface text-[10px] font-semibold cursor-pointer hover:border-brand inline-flex items-center gap-1">
            <Upload className="w-3 h-3" />
            <span>Import .cube</span>
            <input
              type="file"
              accept=".cube,.txt"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setLutError(null);
                void file.text().then((txt) => {
                  try {
                    const lut = parseCubeLutSummary(txt);
                    onChangeColor({
                      ...color,
                      lutPreset: 'none',
                      customLutName: `${file.name} (${lut.size}^3)`,
                      brightness: lut.brightness,
                      contrast: lut.contrast,
                      saturation: lut.saturation,
                      temperature: lut.temperature,
                    });
                  } catch (err) {
                    setLutError(err instanceof Error ? err.message : 'Invalid .cube LUT');
                  }
                });
              }}
            />
          </label>
        </div>

        {color.customLutName && (
          <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
            Loaded 3D LUT: {color.customLutName}
          </p>
        )}
        {lutError && <p className="text-[10px] text-error">{lutError}</p>}

        <div className="grid grid-cols-3 gap-1.5">
          {COLOR_LUT_OPTIONS.map((lut) => (
            <button
              key={lut.id}
              type="button"
              onClick={() => onChangeColor({ ...color, lutPreset: lut.id, customLutName: undefined })}
              className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-semibold truncate ${
                (color.lutPreset || 'none') === lut.id && !color.customLutName
                  ? 'border-brand bg-brand text-brand-fg'
                  : 'border-line bg-surface'
              }`}
            >
              {lut.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-1.5 pt-1">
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
              onClick={() => onChangeColor({ ...color, preset: preset.id })}
              className={`py-1 px-1.5 rounded-lg border text-[10px] font-semibold ${
                color.preset === preset.id ? 'border-brand bg-brand/15 text-brand' : 'border-line bg-surface'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Pro Tone & Temperature Grading */}
      <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold">Pro Color &amp; Optics Sliders</span>
          <button
            type="button"
            onClick={() =>
              onChangeColor({
                preset: 'none',
                brightness: 0,
                contrast: 1,
                saturation: 1,
                fadeSec: 0,
                temperature: 0,
                highlights: 0,
                shadows: 0,
                vignette: 0,
                grain: 0,
                sharpness: 0,
                fxStyle: 'none',
                fxIntensity: 0.65,
                lutPreset: 'none',
              })
            }
            className="text-[10px] text-content-secondary hover:text-content inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-[10px] text-content-secondary">
          <label>
            Temperature ({(color.temperature ?? 0).toFixed(2)})
            <input
              type="range"
              min={-0.8}
              max={0.8}
              step={0.04}
              value={color.temperature ?? 0}
              onChange={(e) => onChangeColor({ ...color, temperature: Number(e.target.value) })}
              className="w-full accent-brand"
            />
          </label>
          <label>
            Brightness ({color.brightness.toFixed(2)})
            <input
              type="range"
              min={-0.3}
              max={0.3}
              step={0.02}
              value={color.brightness}
              onChange={(e) => onChangeColor({ ...color, brightness: Number(e.target.value) })}
              className="w-full accent-brand"
            />
          </label>
          <label>
            Contrast ({color.contrast.toFixed(2)})
            <input
              type="range"
              min={0.6}
              max={1.6}
              step={0.04}
              value={color.contrast}
              onChange={(e) => onChangeColor({ ...color, contrast: Number(e.target.value) })}
              className="w-full accent-brand"
            />
          </label>
          <label>
            Saturation ({color.saturation.toFixed(2)})
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={color.saturation}
              onChange={(e) => onChangeColor({ ...color, saturation: Number(e.target.value) })}
              className="w-full accent-brand"
            />
          </label>
          <label>
            Highlights ({(color.highlights ?? 0).toFixed(2)})
            <input
              type="range"
              min={-0.8}
              max={0.8}
              step={0.04}
              value={color.highlights ?? 0}
              onChange={(e) => onChangeColor({ ...color, highlights: Number(e.target.value) })}
              className="w-full accent-brand"
            />
          </label>
          <label>
            Shadows ({(color.shadows ?? 0).toFixed(2)})
            <input
              type="range"
              min={-0.8}
              max={0.8}
              step={0.04}
              value={color.shadows ?? 0}
              onChange={(e) => onChangeColor({ ...color, shadows: Number(e.target.value) })}
              className="w-full accent-brand"
            />
          </label>
          <label>
            Vignette ({Math.round((color.vignette ?? 0) * 100)}%)
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={color.vignette ?? 0}
              onChange={(e) => onChangeColor({ ...color, vignette: Number(e.target.value) })}
              className="w-full accent-brand"
            />
          </label>
          <label>
            35mm Grain ({Math.round((color.grain ?? 0) * 100)}%)
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={color.grain ?? 0}
              onChange={(e) => onChangeColor({ ...color, grain: Number(e.target.value) })}
              className="w-full accent-brand"
            />
          </label>
          <label>
            Sharpness ({(color.sharpness ?? 0).toFixed(1)})
            <input
              type="range"
              min={0}
              max={2}
              step={0.1}
              value={color.sharpness ?? 0}
              onChange={(e) => onChangeColor({ ...color, sharpness: Number(e.target.value) })}
              className="w-full accent-brand"
            />
          </label>
          <label>
            Fade In/Out ({color.fadeSec.toFixed(1)}s)
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.1}
              value={color.fadeSec}
              onChange={(e) => onChangeColor({ ...color, fadeSec: Number(e.target.value) })}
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
            checked={chromaKey.enabled}
            onChange={() => onChangeChromaKey({ ...chromaKey, enabled: !chromaKey.enabled })}
            className="accent-brand"
          />
        </label>
        {chromaKey.enabled && (
          <div className="space-y-2 pt-1 text-[11px] text-content-secondary">
            <div className="flex items-center gap-2">
              <span>Key Color</span>
              <input
                type="color"
                value={chromaKey.hexColor}
                onChange={(e) => onChangeChromaKey({ ...chromaKey, hexColor: e.target.value })}
                className="w-7 h-6 rounded border border-line cursor-pointer"
              />
              <button
                type="button"
                onClick={() => onChangeChromaKey({ ...chromaKey, hexColor: '#00FF00' })}
                className="px-2 py-0.5 rounded border border-line bg-surface"
              >
                Green
              </button>
              <button
                type="button"
                onClick={() => onChangeChromaKey({ ...chromaKey, hexColor: '#0044FF' })}
                className="px-2 py-0.5 rounded border border-line bg-surface"
              >
                Blue
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label>
                Similarity ({chromaKey.similarity.toFixed(2)})
                <input
                  type="range"
                  min={0.05}
                  max={0.45}
                  step={0.02}
                  value={chromaKey.similarity}
                  onChange={(e) => onChangeChromaKey({ ...chromaKey, similarity: Number(e.target.value) })}
                  className="w-full accent-brand"
                />
              </label>
              <label>
                Blend ({chromaKey.blend.toFixed(2)})
                <input
                  type="range"
                  min={0}
                  max={0.35}
                  step={0.02}
                  value={chromaKey.blend}
                  onChange={(e) => onChangeChromaKey({ ...chromaKey, blend: Number(e.target.value) })}
                  className="w-full accent-brand"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
