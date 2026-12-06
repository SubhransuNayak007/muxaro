'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  Keyboard,
  Mic,
  RotateCcw,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { VoiceCapabilities, VoiceLifecycleState } from '@/lib/ai/types';

export interface VoiceOrbOverlayProps {
  open: boolean;
  listening: boolean;
  speaking: boolean;
  thinking: boolean;
  muted: boolean;
  voiceLevel: number;
  voiceStage: VoiceLifecycleState;
  liveTranscript: string;
  lastReplyText: string;
  activeFileName?: string;
  errorText?: string | null;
  capabilities?: VoiceCapabilities | null;
  onToggleListening: () => void;
  onToggleMuted: () => void;
  onInterruptAndSpeak: () => void;
  onSwitchToKeyboard: () => void;
  onOpenVoiceSettings: () => void;
  onClose: () => void;
}

const STUDIO_BARS = [
  0.35, 0.5, 0.68, 0.88, 1.05, 1.22, 1.32, 1.18, 0.96, 1.1, 1.28, 1.12, 0.85, 0.65, 0.48, 0.34,
];

/**
 * Architectural Studio Voice Console (Coss / Raycast / Tactile precision).
 * Replaces foggy full-screen dots overlay with a crisp desktop-calibrated card,
 * live 16-bar Web Audio VU meter, instant "Done & Transcribe" trigger, and transcript well.
 */
export default function VoiceOrbOverlay({
  open,
  listening,
  speaking,
  thinking,
  muted,
  voiceLevel,
  voiceStage,
  liveTranscript,
  lastReplyText,
  activeFileName,
  errorText,
  capabilities,
  onToggleListening,
  onToggleMuted,
  onInterruptAndSpeak,
  onSwitchToKeyboard,
  onOpenVoiceSettings,
  onClose,
}: VoiceOrbOverlayProps) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!open || !listening) {
      setElapsedSec(0);
      return;
    }
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [open, listening]);

  if (!open) return null;

  const mins = Math.floor(elapsedSec / 60);
  const secs = String(elapsedSec % 60).padStart(2, '0');
  const timerLabel = `${mins}:${secs}`;

  const statusLabel = thinking
    ? 'Working on response…'
    : speaking
      ? 'Speaking — tap to interrupt'
      : voiceStage === 'requesting_permission'
        ? 'Requesting microphone access…'
        : voiceStage === 'transcribing'
          ? 'Transcribing speech with Whisper…'
          : voiceStage === 'denied'
            ? 'Microphone permission denied'
            : voiceStage === 'unsupported'
              ? 'Microphone unavailable'
              : voiceStage === 'error' && errorText
                ? 'Voice capture paused'
                : listening
                  ? voiceLevel > 0.12
                    ? 'Hearing speech'
                    : 'Listening for voice'
                  : 'Microphone idle';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice Command Console"
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[3px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#DDD5C7] dark:border-white/[0.12] bg-white dark:bg-[#11131B] shadow-2xl overflow-hidden">
        {/* Top Console Header */}
        <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full shrink-0 ${
                voiceStage === 'transcribing'
                  ? 'bg-amber-500 motion-safe:animate-pulse'
                  : listening
                    ? 'bg-emerald-500 motion-safe:animate-pulse'
                    : speaking
                      ? 'bg-brand motion-safe:animate-pulse'
                      : 'bg-content-tertiary'
              }`}
            />
            <span className="text-xs font-semibold text-content truncate">
              {activeFileName ? activeFileName : 'Voice Console'}
            </span>
            <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.08] font-mono text-[10px] text-content-secondary shrink-0">
              {capabilities?.offlineSttReady ? 'Whisper Local' : 'Mic + Fallback'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleMuted}
              aria-label={muted ? 'Unmute spoken replies' : 'Mute spoken replies'}
              className="w-7 h-7 rounded-md flex items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-brand" />}
            </button>
            <button
              type="button"
              onClick={onOpenVoiceSettings}
              aria-label="Voice and engine settings"
              className="w-7 h-7 rounded-md flex items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close voice console"
              className="w-7 h-7 rounded-md flex items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Studio Telemetry & Real-time 16-Bar VU Equalizer */}
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-content">{statusLabel}</span>
            <span className="font-mono text-content-tertiary tabular-nums">
              {listening ? timerLabel : voiceStage === 'transcribing' ? 'WASM' : 'Ready'}
            </span>
          </div>

          <div
            aria-hidden="true"
            className="h-20 rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-[#FAF7F0] dark:bg-[#0B0D14] px-4 flex items-center justify-center gap-1.5"
          >
            {STUDIO_BARS.map((mult, idx) => {
              const activeLevel = listening
                ? Math.max(0.14, Math.min(1, voiceLevel * mult + (voiceLevel > 0.03 ? 0.14 : 0.06)))
                : voiceStage === 'transcribing'
                  ? 0.25 + ((idx % 3) * 0.18)
                  : speaking
                    ? 0.35 + ((idx % 4) * 0.14)
                    : 0.12;
              return (
                <span
                  key={idx}
                  className={`w-1.5 rounded-full transition-[transform,background-color] duration-75 motion-reduce:transition-none ${
                    listening && voiceLevel > 0.12
                      ? 'bg-[#1A1612] dark:bg-white'
                      : voiceStage === 'transcribing'
                        ? 'bg-amber-500'
                        : speaking
                          ? 'bg-emerald-500'
                          : 'bg-black/20 dark:bg-white/20'
                  }`}
                  style={{
                    height: '44px',
                    transform: `scaleY(${activeLevel})`,
                  }}
                />
              );
            })}
          </div>

          {/* Live Transcript Readout */}
          <div className="min-h-[84px] rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-base/70 p-3.5 flex flex-col justify-center">
            {liveTranscript ? (
              <p className="text-sm font-medium text-content leading-relaxed">
                {liveTranscript}
              </p>
            ) : errorText ? (
              <div className="space-y-2 text-xs">
                <p className="text-amber-700 dark:text-amber-300 font-medium leading-relaxed">{errorText}</p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onToggleListening}
                    className="inline-flex items-center gap-1 text-brand font-semibold hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Try again
                  </button>
                  <button
                    type="button"
                    onClick={onSwitchToKeyboard}
                    className="text-content-secondary hover:text-content font-medium"
                  >
                    Type command instead
                  </button>
                </div>
              </div>
            ) : lastReplyText ? (
              <p className="text-xs text-content-secondary leading-relaxed line-clamp-3">
                {lastReplyText}
              </p>
            ) : (
              <p className="text-xs text-content-tertiary leading-relaxed">
                Speak naturally. If browser cloud dictation is blocked, MUXARO automatically switches to on-device Whisper when you finish speaking.
              </p>
            )}
          </div>
        </div>

        {/* Bottom Console Controls */}
        <div className="px-4 py-3 border-t border-black/[0.06] dark:border-white/[0.08] bg-base/60 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onSwitchToKeyboard}
            className="h-8 px-3 rounded-lg border border-line bg-surface hover:border-black/[0.22] dark:hover:border-white/[0.22] text-xs font-medium text-content-secondary hover:text-content inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Type</span>
          </button>

          <button
            type="button"
            onClick={speaking ? onInterruptAndSpeak : onToggleListening}
            className={`h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-[background-color,transform] active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              listening
                ? 'bg-[#1A1612] text-[#FCF9F2] dark:bg-[#F5F2EB] dark:text-[#11131B]'
                : 'border border-line bg-surface hover:border-brand text-content'
            }`}
          >
            {listening ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Done &amp; Transcribe</span>
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{speaking ? 'Interrupt & Speak' : 'Start Mic'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg text-xs font-medium text-content-tertiary hover:text-content transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
