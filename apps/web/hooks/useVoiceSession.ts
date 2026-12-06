'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  interruptAssistantSpeech,
  probeVoiceCapabilities,
  speakAssistantConfirmation,
  startVoiceCapture,
} from '@/lib/ai/speech-engine';
import type {
  VoiceCapabilities,
  VoiceLifecycleState,
  VoiceSessionController,
} from '@/lib/ai/types';

export interface UseVoiceSessionOptions {
  onTranscriptCommit: (transcript: string, liveTalk: boolean) => void;
  onDraftChange?: (draft: string) => void;
}

export function useVoiceSession({ onTranscriptCommit, onDraftChange }: UseVoiceSessionOptions) {
  const [capabilities, setCapabilities] = useState<VoiceCapabilities | null>(null);
  const [orbOpen, setOrbOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [liveTalkMode, setLiveTalkMode] = useState(false);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [voiceStage, setVoiceStage] = useState<VoiceLifecycleState>('not_requested');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const controllerRef = useRef<VoiceSessionController | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const commitRef = useRef(onTranscriptCommit);
  commitRef.current = onTranscriptCommit;
  const draftRef = useRef(onDraftChange);
  draftRef.current = onDraftChange;

  useEffect(() => {
    void probeVoiceCapabilities()
      .then(setCapabilities)
      .catch(() => {});
    return () => {
      controllerRef.current?.stop();
      interruptAssistantSpeech();
    };
  }, []);

  const stopListening = useCallback(() => {
    controllerRef.current?.stop();
    controllerRef.current = null;
    setListening(false);
    setVoiceLevel(0);
  }, []);

  const closeOrb = useCallback(() => {
    interruptAssistantSpeech();
    stopListening();
    setSpeaking(false);
    setLiveTalkMode(false);
    setOrbOpen(false);
  }, [stopListening]);

  const toggleMic = useCallback(
    async (liveMode = false, openOverlay = liveMode) => {
      if (listening) {
        if (controllerRef.current?.finishAndTranscribe) {
          controllerRef.current.finishAndTranscribe();
        } else {
          stopListening();
        }
        return;
      }

      interruptAssistantSpeech();
      setSpeaking(false);
      setVoiceError(null);
      setLiveTalkMode(liveMode);
      if (openOverlay) setOrbOpen(true);

      const ctrl = await startVoiceCapture(liveMode, {
        onInterim: (txt) => draftRef.current?.(txt),
        onFinal: (finalText) => {
          controllerRef.current = null;
          setListening(false);
          setVoiceLevel(0);
          commitRef.current(finalText, liveMode);
        },
        onError: (msg, stage) => {
          controllerRef.current = null;
          setListening(false);
          setVoiceLevel(0);
          if (stage) setVoiceStage(stage);
          setVoiceError(msg);
        },
        onStateChange: (active) => setListening(active),
        onLifecycleChange: (stage) => setVoiceStage(stage),
        onLevel: (lvl) => setVoiceLevel(lvl),
      });
      controllerRef.current = ctrl;
    },
    [listening, stopListening]
  );

  const speakConfirmation = useCallback((text: string) => {
    if (mutedRef.current || !text.trim()) return;
    void speakAssistantConfirmation(text, false, (sp) => setSpeaking(sp));
  }, []);

  return {
    capabilities,
    orbOpen,
    setOrbOpen,
    listening,
    speaking,
    setSpeaking,
    muted,
    setMuted,
    liveTalkMode,
    setLiveTalkMode,
    voiceLevel,
    voiceStage,
    voiceError,
    toggleMic,
    stopListening,
    closeOrb,
    speakConfirmation,
    interruptSpeech: interruptAssistantSpeech,
  };
}
