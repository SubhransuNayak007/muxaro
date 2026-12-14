'use client';

import { FILLER_WORDS_RE } from './video-studio-engine';

export interface SpeakerCoachMetrics {
  elapsedSec: number;
  wordCount: number;
  wpm: number;
  fillerCount: number;
  pauseCount: number;
  micLevel01: number;
  coachingTip: string;
}

export class SpeakerCoachTracker {
  private startMs = 0;
  private wordCount = 0;
  private fillerCount = 0;
  private pauseCount = 0;
  private lastVoiceMs = 0;
  private inPause = false;
  private transcriptText = '';

  start(nowMs = Date.now()): void {
    this.startMs = nowMs;
    this.lastVoiceMs = nowMs;
    this.wordCount = 0;
    this.fillerCount = 0;
    this.pauseCount = 0;
    this.inPause = false;
    this.transcriptText = '';
  }

  ingestTranscript(fullOrChunkText: string): void {
    if (!fullOrChunkText.trim()) return;
    this.transcriptText = fullOrChunkText;
    const words = fullOrChunkText.trim().split(/\s+/).filter(Boolean);
    this.wordCount = words.length;
    FILLER_WORDS_RE.lastIndex = 0;
    const matches = fullOrChunkText.match(FILLER_WORDS_RE);
    this.fillerCount = matches ? matches.length : 0;
  }

  tickAudioLevel(level01: number, nowMs = Date.now()): SpeakerCoachMetrics {
    const elapsedSec = Math.max(1, (nowMs - (this.startMs || nowMs)) / 1000);
    if (level01 > 0.035) {
      this.lastVoiceMs = nowMs;
      this.inPause = false;
    } else if (nowMs - this.lastVoiceMs > 1900 && !this.inPause && elapsedSec > 2.5) {
      this.pauseCount += 1;
      this.inPause = true;
    }

    const wpm = this.wordCount > 0 ? Math.round((this.wordCount / elapsedSec) * 60) : 0;

    let coachingTip = 'Speak steadily toward the lens mic.';
    if (level01 < 0.015 && elapsedSec > 3) {
      coachingTip = 'Low mic input — move slightly closer to your microphone.';
    } else if (this.fillerCount >= 3 && this.fillerCount / Math.max(1, this.wordCount) > 0.08) {
      coachingTip = 'Try a short silent breath instead of filler words ("um", "like").';
    } else if (wpm > 175) {
      coachingTip = `Fast delivery (${wpm} WPM) — pause between sentences for clarity.`;
    } else if (wpm > 0 && wpm < 105 && elapsedSec > 6) {
      coachingTip = `Relaxed pace (${wpm} WPM) — raise energy slightly for hooks.`;
    } else if (wpm >= 110 && wpm <= 165) {
      coachingTip = `Ideal conversational pace (${wpm} WPM).`;
    } else if (this.pauseCount >= 2) {
      coachingTip = `Detected ${this.pauseCount} long pauses (Magic Cut can strip dead air later).`;
    }

    return {
      elapsedSec: Math.round(elapsedSec),
      wordCount: this.wordCount,
      wpm,
      fillerCount: this.fillerCount,
      pauseCount: this.pauseCount,
      micLevel01: Number(level01.toFixed(3)),
      coachingTip,
    };
  }

  getTranscript(): string {
    return this.transcriptText;
  }
}

export async function probeVideoFileHasAudio(file: File): Promise<boolean> {
  try {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return true;
    const slice = await file.slice(0, Math.min(file.size, 8 * 1024 * 1024)).arrayBuffer();
    const ctx = new AC();
    try {
      const decoded = await ctx.decodeAudioData(slice);
      return decoded.numberOfChannels > 0 && decoded.duration > 0.02;
    } catch {
      return false;
    } finally {
      await ctx.close().catch(() => {});
    }
  } catch {
    return false;
  }
}
