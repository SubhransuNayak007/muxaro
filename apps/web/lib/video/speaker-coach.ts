'use client';

import { FILLER_WORDS_RE } from './video-studio-engine.ts';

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

function bufferContainsFourCc(buf: Uint8Array, ascii: string): boolean {
  if (buf.length < 4 || ascii.length !== 4) return false;
  const c0 = ascii.charCodeAt(0);
  const c1 = ascii.charCodeAt(1);
  const c2 = ascii.charCodeAt(2);
  const c3 = ascii.charCodeAt(3);
  for (let i = 0; i <= buf.length - 4; i += 1) {
    if (buf[i] === c0 && buf[i + 1] === c1 && buf[i + 2] === c2 && buf[i + 3] === c3) {
      return true;
    }
  }
  return false;
}

export async function probeIsobmffHasAudioAtom(blob: Blob): Promise<boolean | null> {
  try {
    const headLen = Math.min(blob.size, 2 * 1024 * 1024);
    const head = new Uint8Array(await blob.slice(0, headLen).arrayBuffer());
    const hasFtyp = bufferContainsFourCc(head.subarray(0, Math.min(head.length, 64)), 'ftyp');
    if (!hasFtyp) return null;

    if (bufferContainsFourCc(head, 'soun')) return true;
    let sawVide = bufferContainsFourCc(head, 'vide');

    if (blob.size > headLen) {
      const tailStart = Math.max(headLen, blob.size - 2 * 1024 * 1024);
      const tail = new Uint8Array(await blob.slice(tailStart).arrayBuffer());
      if (bufferContainsFourCc(tail, 'soun')) return true;
      sawVide = sawVide || bufferContainsFourCc(tail, 'vide');
    }

    // Confirmed ISOBMFF video container with moov/trak handler bytes and zero 'soun' audio tracks
    return sawVide ? false : null;
  } catch {
    return null;
  }
}

export async function probeVideoFileHasAudio(file: File): Promise<boolean> {
  const atomResult = await probeIsobmffHasAudioAtom(file);
  if (atomResult !== null) return atomResult;

  // Non-MP4 containers larger than 40 MB skip heavy main-thread full-file AudioContext decode
  if (file.size > 40 * 1024 * 1024) return true;
  try {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return true;
    const slice = await file.slice(0, Math.min(file.size, 6 * 1024 * 1024)).arrayBuffer();
    const ctx = new AC();
    try {
      const decoded = await Promise.race<AudioBuffer | 'timeout'>([
        ctx.decodeAudioData(slice).catch(() => null as unknown as AudioBuffer),
        new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), 2200)),
      ]);
      if (decoded === 'timeout') return true;
      return Boolean(decoded && decoded.numberOfChannels > 0 && decoded.duration > 0.02);
    } finally {
      await ctx.close().catch(() => {});
    }
  } catch {
    return false;
  }
}
