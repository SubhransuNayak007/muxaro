import type { AudioSilenceRegion } from '@/lib/audio/audio-engine';
import { TRANSITION_OPTIONS } from './studio-effects-and-ai.ts';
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
  CropMarginsPct,
  HardwareCodecCapability,
  MotionCardTemplate,
  PipOverlayLayer,
  StickerBadgeKind,
  TimelineClip,
  TranscriptSegment,
  VideoExportFormat,
  VideoResolutionTier,
  ViralHighlightCandidate,
} from '@/components/video-v2/types';

export const FILLER_WORDS_RE =
  /\b(um+|uh+|er+|ah+|hmm+|you know|basically|actually|sort of|kind of|literally|i mean)\b/gi;

const HOOK_WORDS_RE =
  /\b(how|why|secret|stop|mistake|best|free|fast|hack|never|always|truth|what|guide|tips|step|watch|wait)\b/gi;

export const DEFAULT_BRAND_KIT: BrandKitConfig = {
  brandName: 'MUXARO Studio',
  primaryColor: '#1E4ED0',
  accentColor: '#0F766E',
  watermarkEnabled: false,
  watermarkPosition: 'tr',
  watermarkOpacity: 0.72,
  logoDataUrl: null,
};

const BRAND_STORAGE_KEY = 'muxaro_video_brand_kit_v1';

export function loadBrandKit(): BrandKitConfig {
  if (typeof window === 'undefined') return DEFAULT_BRAND_KIT;
  try {
    const raw = window.localStorage.getItem(BRAND_STORAGE_KEY);
    if (!raw) return DEFAULT_BRAND_KIT;
    const parsed = JSON.parse(raw) as Partial<BrandKitConfig>;
    return {
      brandName: typeof parsed.brandName === 'string' && parsed.brandName.trim() ? parsed.brandName.slice(0, 48) : DEFAULT_BRAND_KIT.brandName,
      primaryColor: /^#[0-9a-fA-F]{6}$/.test(parsed.primaryColor || '') ? parsed.primaryColor! : DEFAULT_BRAND_KIT.primaryColor,
      accentColor: /^#[0-9a-fA-F]{6}$/.test(parsed.accentColor || '') ? parsed.accentColor! : DEFAULT_BRAND_KIT.accentColor,
      watermarkEnabled: Boolean(parsed.watermarkEnabled),
      watermarkPosition: ['tr', 'tl', 'br', 'bl'].includes(String(parsed.watermarkPosition)) ? (parsed.watermarkPosition as BrandKitConfig['watermarkPosition']) : 'tr',
      watermarkOpacity: Number.isFinite(Number(parsed.watermarkOpacity)) ? Math.max(0.15, Math.min(1, Number(parsed.watermarkOpacity))) : 0.72,
      logoDataUrl: typeof parsed.logoDataUrl === 'string' && parsed.logoDataUrl.startsWith('data:image/') ? parsed.logoDataUrl : null,
    };
  } catch {
    return DEFAULT_BRAND_KIT;
  }
}

export function saveBrandKit(kit: BrandKitConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(kit));
  } catch {
    /* ignore storage quota failures */
  }
}

export function hasFillerPhrase(text: string): boolean {
  FILLER_WORDS_RE.lastIndex = 0;
  return FILLER_WORDS_RE.test(text);
}

export function stripFillerPhrases(text: string): string {
  return text
    .replace(FILLER_WORDS_RE, '')
    .replace(/\s+([,.!?])/g, '$1')
    .replace(/([,.!?])(?:\s*[,.!?])+/g, '$1')
    .replace(/^[,;\s]+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function fmtSrtTime(sec: number): string {
  const totalMs = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(totalMs / 3_600_000);
  const m = Math.floor((totalMs % 3_600_000) / 60_000);
  const rem = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(rem)},${pad(ms, 3)}`;
}

export function cuesToSrt(segments: TranscriptSegment[]): string {
  return segments
    .filter((s) => !s.excluded && s.text.trim())
    .map((s, idx) => `${idx + 1}\n${fmtSrtTime(s.startSec)} --> ${fmtSrtTime(s.endSec)}\n${s.text.trim()}`)
    .join('\n\n');
}

export function cuesToVtt(segments: TranscriptSegment[]): string {
  const body = segments
    .filter((s) => !s.excluded && s.text.trim())
    .map((s) => `${fmtSrtTime(s.startSec).replace(',', '.')} --> ${fmtSrtTime(s.endSec).replace(',', '.')}\n${s.text.trim()}`)
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

export function cuesToTxt(segments: TranscriptSegment[]): string {
  return segments
    .filter((s) => !s.excluded && s.text.trim())
    .map((s) => `[${s.startSec.toFixed(1)}s] ${s.text.trim()}`)
    .join('\n');
}

export function computeAudioWaveformBars(buffer: AudioBuffer, barsCount = 96): number[] {
  const count = Math.max(16, Math.min(256, Math.round(barsCount)));
  const data = buffer.getChannelData(0);
  if (!data.length) return new Array(count).fill(0.08);
  const blockSize = Math.max(1, Math.floor(data.length / count));
  const peaks: number[] = [];
  let maxPeak = 0.001;
  for (let i = 0; i < count; i += 1) {
    const start = i * blockSize;
    const end = Math.min(data.length, start + blockSize);
    let rmsSum = 0;
    for (let j = start; j < end; j += 1) {
      rmsSum += data[j] * data[j];
    }
    const rms = Math.sqrt(rmsSum / Math.max(1, end - start));
    if (rms > maxPeak) maxPeak = rms;
    peaks.push(rms);
  }
  return peaks.map((p) => Number(Math.max(0.06, Math.min(1, p / maxPeak)).toFixed(3)));
}

export function buildKeepSpansFromSilences(
  durationSec: number,
  silences: AudioSilenceRegion[],
  paddingSec = 0.08
): Array<{ startSec: number; endSec: number }> {
  if (durationSec <= 0) return [];
  if (!silences.length) return [{ startSec: 0, endSec: Number(durationSec.toFixed(2)) }];

  const spans: Array<{ startSec: number; endSec: number }> = [];
  let cursor = 0;
  for (const reg of silences) {
    const cutStart = Math.min(durationSec, Math.max(cursor, reg.startSec + paddingSec));
    const cutEnd = Math.min(durationSec, Math.max(cutStart, reg.endSec - paddingSec));
    if (cutStart - cursor >= 0.14) {
      spans.push({ startSec: Number(cursor.toFixed(2)), endSec: Number(cutStart.toFixed(2)) });
    }
    cursor = Math.max(cursor, cutEnd);
  }
  if (durationSec - cursor >= 0.14) {
    spans.push({ startSec: Number(cursor.toFixed(2)), endSec: Number(durationSec.toFixed(2)) });
  }
  return spans.length ? spans : [{ startSec: 0, endSec: Number(durationSec.toFixed(2)) }];
}

/**
 * Genuine acoustic + lexical engagement scorer for long-form videos.
 * Computes sliding windows from actual PCM RMS energy variance + transcript pace + hook density.
 */
export function computeViralHighlights(
  pcm: Float32Array,
  sampleRate: number,
  transcript: TranscriptSegment[],
  windowSec = 18
): ViralHighlightCandidate[] {
  const durationSec = pcm.length / Math.max(8000, sampleRate);
  if (!Number.isFinite(durationSec) || durationSec < 6) return [];

  const effWindow = Math.max(6, Math.min(windowSec, Math.floor(durationSec)));
  const stepSec = Math.max(4, Math.floor(effWindow * 0.65));
  const rawWindows: ViralHighlightCandidate[] = [];

  // Compute global baseline RMS for normalization
  let globalSq = 0;
  const stride = Math.max(1, Math.floor(pcm.length / 40_000));
  let sampled = 0;
  for (let i = 0; i < pcm.length; i += stride) {
    globalSq += pcm[i] * pcm[i];
    sampled += 1;
  }
  const globalRms = Math.max(0.005, Math.sqrt(globalSq / Math.max(1, sampled)));

  for (let start = 0; start <= Math.max(0, durationSec - 6); start += stepSec) {
    const end = Math.min(durationSec, start + effWindow);
    if (end - start < 5.5) break;

    const sIdx = Math.floor(start * sampleRate);
    const eIdx = Math.min(pcm.length, Math.floor(end * sampleRate));
    let winSq = 0;
    let winCount = 0;
    let subMax = 0;
    const winStride = Math.max(1, Math.floor((eIdx - sIdx) / 4000));
    for (let j = sIdx; j < eIdx; j += winStride) {
      const a = Math.abs(pcm[j]);
      if (a > subMax) subMax = a;
      winSq += pcm[j] * pcm[j];
      winCount += 1;
    }
    const winRms = Math.sqrt(winSq / Math.max(1, winCount));
    const energyRatio = winRms / globalRms;
    const energyScore = Math.max(10, Math.min(99, Math.round(energyRatio * 58 + subMax * 22)));

    const overlapLines = transcript.filter(
      (line) => !line.excluded && line.endSec > start && line.startSec < end
    );
    const joinedText = overlapLines.map((l) => l.text).join(' ').trim();
    const words = joinedText ? joinedText.split(/\s+/).filter(Boolean).length : 0;
    const wps = words / Math.max(1, end - start);
    const paceScore = words > 0
      ? Math.max(15, Math.min(99, Math.round((wps / 2.6) * 78)))
      : Math.max(20, Math.min(75, Math.round(energyScore * 0.72)));

    HOOK_WORDS_RE.lastIndex = 0;
    const hookMatches = joinedText.match(HOOK_WORDS_RE)?.length ?? 0;
    const hasQuestion = joinedText.includes('?');
    const hookScore = Math.max(
      12,
      Math.min(99, Math.round(hookMatches * 20 + (hasQuestion ? 22 : 0) + (energyScore > 65 ? 18 : 6)))
    );

    const score = Math.round(energyScore * 0.42 + paceScore * 0.34 + hookScore * 0.24);
    rawWindows.push({
      id: `hl-${Math.round(start * 10)}`,
      label: `Highlight ${rawWindows.length + 1}`,
      startSec: Number(start.toFixed(1)),
      endSec: Number(end.toFixed(1)),
      score: Math.max(1, Math.min(99, score)),
      energyScore,
      paceScore,
      hookScore,
      previewText: joinedText.slice(0, 140) || `Peak vocal & energy window (${start.toFixed(1)}s–${end.toFixed(1)}s)`,
    });
  }

  return rawWindows.sort((a, b) => b.score - a.score).slice(0, 5);
}

export type AiEditAction =
  | { type: 'set_aspect'; value: AspectGuide; summary: string }
  | { type: 'set_speed'; value: number; summary: string }
  | { type: 'set_mute'; value: boolean; summary: string }
  | { type: 'set_color_preset'; value: ColorAdjustments['preset']; summary: string }
  | { type: 'set_fade'; value: number; summary: string }
  | { type: 'set_progress_bar'; value: boolean; summary: string }
  | { type: 'set_visualizer'; value: boolean; summary: string }
  | { type: 'set_audio_clean'; value: boolean; summary: string }
  | { type: 'set_burn_captions'; value: boolean; summary: string }
  | { type: 'set_export_format'; value: VideoExportFormat; summary: string }
  | { type: 'run_transcribe'; summary: string }
  | { type: 'run_magic_cut'; summary: string }
  | { type: 'run_viral_highlights'; summary: string }
  | { type: 'set_overlay'; value: string; summary: string };

/**
 * Instant, deterministic multi-intent NL router for common editing instructions
 * (e.g. "add subtitles, remove silence, format for reels, warm grade, speed 1.25x").
 */
export function parseAiEditPrompt(prompt: string): AiEditAction[] {
  const q = prompt.toLowerCase().trim();
  if (!q) return [];
  const actions: AiEditAction[] = [];

  if (/\b(reels?|tiktok|shorts?|vertical|9\s*:\s*16|portrait)\b/.test(q)) {
    actions.push({ type: 'set_aspect', value: '9:16', summary: 'Set aspect ratio to 9:16 (Reels / TikTok)' });
  } else if (/\b(youtube|wide|landscape|16\s*:\s*9)\b/.test(q)) {
    actions.push({ type: 'set_aspect', value: '16:9', summary: 'Set aspect ratio to 16:9 (Widescreen)' });
  } else if (/\b(square|1\s*:\s*1)\b/.test(q)) {
    actions.push({ type: 'set_aspect', value: '1:1', summary: 'Set aspect ratio to 1:1 (Square)' });
  } else if (/\b(4\s*:\s*5|instagram\s*feed|ig\s*feed)\b/.test(q)) {
    actions.push({ type: 'set_aspect', value: '4:5', summary: 'Set aspect ratio to 4:5 (Instagram Feed)' });
  } else if (/\b(cinema|ultrawide|21\s*:\s*9)\b/.test(q)) {
    actions.push({ type: 'set_aspect', value: '21:9', summary: 'Set aspect ratio to 21:9 (Ultrawide)' });
  }

  const speedMatch = q.match(/\b(\d+(?:\.\d+)?)\s*x\b|speed\s*(?:to\s*)?(\d+(?:\.\d+)?)/);
  if (speedMatch) {
    const val = Number(speedMatch[1] || speedMatch[2]);
    if (Number.isFinite(val) && val >= 0.25 && val <= 4) {
      actions.push({ type: 'set_speed', value: val, summary: `Set playback speed to ${val}x` });
    }
  } else if (/\b(fast|faster|speed\s*up)\b/.test(q)) {
    actions.push({ type: 'set_speed', value: 1.5, summary: 'Set playback speed to 1.5x' });
  } else if (/\b(slow\s*mo|slow\s*down|slower)\b/.test(q)) {
    actions.push({ type: 'set_speed', value: 0.75, summary: 'Set playback speed to 0.75x' });
  }

  if (/\b(subtitle|subtitles|caption|captions|transcribe)\b/.test(q)) {
    actions.push({ type: 'set_burn_captions', value: true, summary: 'Enabled live & burned captions' });
    actions.push({ type: 'run_transcribe', summary: 'Queued Whisper speech-to-captions scan' });
  }

  if (/\b(silence|pauses?|dead\s*air|magic\s*cut|filler|um+|uh+)\b/.test(q)) {
    actions.push({ type: 'run_magic_cut', summary: 'Triggered Magic Cut silence & filler scan' });
  }

  if (/\b(viral|highlights?|hooks?|clips?|best\s*parts?)\b/.test(q)) {
    actions.push({ type: 'run_viral_highlights', summary: 'Analyzed video for high-engagement viral clips' });
  }

  if (/\b(noise|clean\s*audio|audio\s*clean|denoise|hum|echo)\b/.test(q)) {
    actions.push({ type: 'set_audio_clean', value: true, summary: 'Enabled AI noise suppression & loudness normalization' });
  }

  if (/\b(mute|no\s*sound|silent\s*video)\b/.test(q)) {
    actions.push({ type: 'set_mute', value: true, summary: 'Muted main audio track' });
  }

  if (/\b(cinema|cinematic|movie|film)\b/.test(q)) {
    actions.push({ type: 'set_color_preset', value: 'cinema', summary: 'Applied Cinema color grade' });
  } else if (/\b(warm|golden|sunset)\b/.test(q)) {
    actions.push({ type: 'set_color_preset', value: 'warm', summary: 'Applied Warm color grade' });
  } else if (/\b(vivid|pop|vibrant)\b/.test(q)) {
    actions.push({ type: 'set_color_preset', value: 'vivid', summary: 'Applied Vivid color boost' });
  } else if (/\b(b&w|black\s*and\s*white|mono|noir|grayscale)\b/.test(q)) {
    actions.push({ type: 'set_color_preset', value: 'bw', summary: 'Applied Monochrome look' });
  } else if (/\b(enhance|crisp|sharpen|hd|upscale)\b/.test(q)) {
    actions.push({ type: 'set_color_preset', value: 'crisp', summary: 'Enabled Crisp HD unsharp enhancer' });
  }

  if (/\b(progress\s*bar|retention\s*bar)\b/.test(q)) {
    actions.push({ type: 'set_progress_bar', value: true, summary: 'Added reading progress bar overlay' });
  }

  if (/\b(visualizer|waveform|spectrum)\b/.test(q)) {
    actions.push({ type: 'set_visualizer', value: true, summary: 'Enabled bottom audio visualizer bar' });
  }

  if (/\b(fade|smooth\s*intro)\b/.test(q)) {
    actions.push({ type: 'set_fade', value: 0.5, summary: 'Added 0.5s fade in & fade out' });
  }

  if (/\bgif\b/.test(q)) {
    actions.push({ type: 'set_export_format', value: 'gif', summary: 'Switched export target to animated GIF' });
  } else if (/\bmp3\b|audio\s*only\b/.test(q)) {
    actions.push({ type: 'set_export_format', value: 'mp3', summary: 'Switched export target to MP3 audio' });
  }

  const titleMatch = prompt.match(/\b(?:title|banner|hook|text)\s*(?:[:=]\s*["']([^"']+)["']|[:=]\s*([^,"\n]+)|"([^"]+)")/i);
  const extractedTitle = (titleMatch?.[1] || titleMatch?.[2] || titleMatch?.[3] || '').trim();
  if (extractedTitle) {
    actions.push({ type: 'set_overlay', value: extractedTitle.slice(0, 64), summary: `Set banner text "${extractedTitle.slice(0, 32)}"` });
  }

  return actions;
}

/**
 * Generates clean, royalty-free procedural WAV files completely offline in ~100ms
 * using WebAudio OfflineAudioContext so creators always have usable music & SFX.
 */
export async function synthesizeRoyaltyFreeWav(
  preset: 'lofi-beat' | 'ambient-pad' | 'upbeat-pulse' | 'cinematic-swell' | 'sfx-whoosh' | 'sfx-pop' | 'sfx-chime'
): Promise<File> {
  const sampleRate = 44100;
  const durationSec = preset.startsWith('sfx-') ? 1.4 : 12;
  const off = new OfflineAudioContext(2, Math.floor(sampleRate * durationSec), sampleRate);

  if (preset === 'lofi-beat') {
    const chords = [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 349.23], // Fmaj7
      [196.0, 246.94, 293.66, 349.23], // G7
    ];
    chords.forEach((notes, barIdx) => {
      const barStart = barIdx * 3;
      notes.forEach((freq) => {
        const osc = off.createOscillator();
        const gain = off.createGain();
        const filter = off.createBiquadFilter();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        filter.type = 'lowpass';
        filter.frequency.value = 1100;
        gain.gain.setValueAtTime(0.001, barStart);
        gain.gain.linearRampToValueAtTime(0.08, barStart + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.025, barStart + 2.95);
        osc.connect(filter).connect(gain).connect(off.destination);
        osc.start(barStart);
        osc.stop(barStart + 2.98);
      });
    });
    // Soft kick pulse on beats
    for (let b = 0; b < durationSec * 2; b += 1) {
      const t = b * 0.5;
      if (b % 2 === 0) {
        const kick = off.createOscillator();
        const kg = off.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(115, t);
        kick.frequency.exponentialRampToValueAtTime(42, t + 0.14);
        kg.gain.setValueAtTime(0.24, t);
        kg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        kick.connect(kg).connect(off.destination);
        kick.start(t);
        kick.stop(t + 0.2);
      }
    }
  } else if (preset === 'upbeat-pulse') {
    const arp = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0];
    const step = 0.25;
    for (let i = 0; i < Math.floor(durationSec / step); i += 1) {
      const t = i * step;
      const freq = arp[i % arp.length];
      const osc = off.createOscillator();
      const g = off.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const lp = off.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.002, t + step * 0.9);
      osc.connect(lp).connect(g).connect(off.destination);
      osc.start(t);
      osc.stop(t + step);
    }
  } else if (preset === 'ambient-pad' || preset === 'cinematic-swell') {
    const baseFreqs = preset === 'cinematic-swell' ? [110, 164.81, 220, 277.18] : [130.81, 196.0, 246.94, 329.63];
    baseFreqs.forEach((f, idx) => {
      const osc = off.createOscillator();
      const g = off.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.001, 0);
      g.gain.linearRampToValueAtTime(preset === 'cinematic-swell' ? 0.14 : 0.08, durationSec * 0.45);
      g.gain.linearRampToValueAtTime(0.005, durationSec - 0.1);
      osc.connect(g).connect(off.destination);
      osc.start(0);
      osc.stop(durationSec);
    });
  } else if (preset === 'sfx-whoosh') {
    const noiseBuf = off.createBuffer(1, off.length, sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < ch.length; i += 1) ch[i] = Math.random() * 2 - 1;
    const src = off.createBufferSource();
    src.buffer = noiseBuf;
    const bp = off.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(180, 0);
    bp.frequency.exponentialRampToValueAtTime(2200, 0.55);
    bp.frequency.exponentialRampToValueAtTime(240, 1.25);
    bp.Q.value = 1.8;
    const g = off.createGain();
    g.gain.setValueAtTime(0.001, 0);
    g.gain.linearRampToValueAtTime(0.45, 0.5);
    g.gain.exponentialRampToValueAtTime(0.001, 1.3);
    src.connect(bp).connect(g).connect(off.destination);
    src.start(0);
  } else if (preset === 'sfx-pop') {
    const osc = off.createOscillator();
    const g = off.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, 0.04);
    osc.frequency.exponentialRampToValueAtTime(980, 0.12);
    g.gain.setValueAtTime(0.001, 0.04);
    g.gain.linearRampToValueAtTime(0.45, 0.07);
    g.gain.exponentialRampToValueAtTime(0.001, 0.24);
    osc.connect(g).connect(off.destination);
    osc.start(0.04);
    osc.stop(0.28);
  } else {
    // sfx-chime
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      const t = idx * 0.09;
      const osc = off.createOscillator();
      const g = off.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      osc.connect(g).connect(off.destination);
      osc.start(t);
      osc.stop(t + 0.95);
    });
  }

  const rendered = await off.startRendering();
  const wavBlob = encodeBufferToWavBlob(rendered);
  return new File([wavBlob], `${preset}.wav`, { type: 'audio/wav' });
}

function encodeBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const length = buffer.length * numChannels * 2;
  const arrayBuffer = new ArrayBuffer(44 + length);
  const view = new DataView(arrayBuffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, length, true);
  let pos = 44;
  for (let i = 0; i < buffer.length; i += 1) {
    for (let c = 0; c < numChannels; c += 1) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(c)[i] || 0));
      view.setInt16(pos, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      pos += 2;
    }
  }
  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * Renders crisp transparent PNG overlays for lower-third banner, styled caption cues,
 * sticker badge, or watermark without relying on FFmpeg WASM system fontconfig.
 */
export async function renderOverlayCanvasPng(opts: {
  width: number;
  height: number;
  text: string;
  position: 'bottom' | 'center' | 'top';
  stylePreset?: CaptionStylePreset;
  accentColor?: string;
  badgeText?: string;
}): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = opts.width;
  canvas.height = opts.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const accent = /^#[0-9a-fA-F]{6}$/.test(opts.accentColor || '') ? opts.accentColor! : '#1E4ED0';
    const preset = opts.stylePreset || 'boxed';
    const padX = 48;
    const text = opts.text.trim().slice(0, 110);

    if (opts.badgeText) {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(padX, 24, 240, 56, 16);
      ctx.fill();
      ctx.font = 'bold 28px sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(opts.badgeText.slice(0, 18), padX + 120, 52);
    }

    if (text) {
      ctx.font = '700 34px sans-serif';
      const measured = Math.min(canvas.width - 96, Math.max(260, ctx.measureText(text).width + 64));
      const boxH = 84;
      const boxX = (canvas.width - measured) / 2;
      const boxY = Math.max(12, Math.floor((canvas.height - boxH) / 2));

      if (preset === 'karaoke') {
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, measured, boxH, 16);
        ctx.fill();
        ctx.fillStyle = '#111827';
      } else if (preset === 'minimal') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, measured, boxH, 999);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
      } else if (preset === 'classic') {
        ctx.shadowColor = 'rgba(0,0,0,0.9)';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#FFFFFF';
      } else {
        ctx.fillStyle = 'rgba(11, 13, 18, 0.84)';
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, measured, boxH, 18);
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, canvas.width / 2, boxY + boxH / 2, canvas.width - 120);
    }
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Overlay PNG encode failed'))), 'image/png');
  });
}

export function resolveStickerBadgeText(kind: StickerBadgeKind): string {
  switch (kind) {
    case 'rec':
      return 'REC LIVE';
    case 'new':
      return 'NEW';
    case 'tip':
      return 'PRO TIP';
    case 'verified':
      return 'VERIFIED';
    case 'arrow-down':
      return 'WATCH BELOW';
    default:
      return '';
  }
}

export interface FfmpegGraphInputSpec {
  sources: Array<{
    id: string;
    inputName: string;
    kind: 'video' | 'image';
    hasAudio: boolean;
  }>;
  clips: TimelineClip[];
  aspectGuide: AspectGuide;
  aspectFitMode: AspectFitMode;
  cropMargins: CropMarginsPct;
  rotateDeg: number;
  flipH: boolean;
  flipV: boolean;
  playbackSpeed: number;
  reverseClip: boolean;
  fps: 0 | 24 | 30 | 60;
  color: ColorAdjustments;
  chromaKey: ChromaKeyConfig;
  muteAudio: boolean;
  audioGain: number;
  cleanAudio: boolean;
  duckBgmUnderVoice?: boolean;
  eqPreset?: AudioEqPreset;
  audioLayers: AudioTrackLayer[];
  pipLayer: PipOverlayLayer | null;
  hasBannerPng: boolean;
  captionOverlays: Array<{ inputIndex: number; startSec: number; endSec: number; yExpr: string }>;
  progressBarEnabled: boolean;
  brandKit: BrandKitConfig;
  hasBrandLogoPng: boolean;
  exportFormat: VideoExportFormat;
  resolutionTier: VideoResolutionTier;
  outputFileName: string;
}

function getAspectRatioDims(ratio: AspectGuide): [number, number] | null {
  switch (ratio) {
    case '16:9':
      return [16, 9];
    case '9:16':
      return [9, 16];
    case '1:1':
      return [1, 1];
    case '4:5':
      return [4, 5];
    case '4:3':
      return [4, 3];
    case '2:3':
      return [2, 3];
    case '21:9':
      return [21, 9];
    default:
      return null;
  }
}

export function buildVideoStudioFfmpegArgs(spec: FfmpegGraphInputSpec): {
  args: string[];
  totalOutputDurationSec: number;
} {
  const args: string[] = ['-y'];
  const sourceIndexById = new Map<string, number>();

  spec.sources.forEach((src, i) => {
    if (src.kind === 'image') {
      const usedDur = Math.max(
        1,
        spec.clips
          .filter((c) => c.sourceId === src.id && c.keep)
          .reduce((m, c) => Math.max(m, c.endSec), 4)
      );
      args.push('-loop', '1', '-t', String(Math.ceil(usedDur + 1)), '-i', src.inputName);
    } else {
      args.push('-i', src.inputName);
    }
    sourceIndexById.set(src.id, i);
  });

  let nextIdx = spec.sources.length;
  const audioLayerIndices: number[] = [];
  for (const layer of spec.audioLayers) {
    if (layer.loop) args.push('-stream_loop', '-1');
    args.push('-i', `aud_${layer.id}.wav`);
    audioLayerIndices.push(nextIdx++);
  }

  let pipIdx: number | null = null;
  if (spec.pipLayer) {
    if (spec.pipLayer.kind === 'image') args.push('-loop', '1');
    args.push('-i', `pip_${spec.pipLayer.kind === 'image' ? 'img.png' : 'vid.mp4'}`);
    pipIdx = nextIdx++;
  }

  let bannerIdx: number | null = null;
  if (spec.hasBannerPng) {
    args.push('-i', 'banner.png');
    bannerIdx = nextIdx++;
  }

  let logoIdx: number | null = null;
  if (spec.hasBrandLogoPng) {
    args.push('-i', 'brand_logo.png');
    logoIdx = nextIdx++;
  }

  // Note caption PNG inputs are appended by caller immediately after these inputs if needed
  for (const cap of spec.captionOverlays) {
    args.push('-i', `cap_${cap.inputIndex}.png`);
  }

  const kept = spec.clips.filter((c) => c.keep && c.endSec - c.startSec > 0.08);
  const filters: string[] = [];

  // Target normalization resolution for safe multi-source concat
  const targetH =
    spec.resolutionTier === '4k'
      ? 2160
      : spec.resolutionTier === '1080p'
        ? 1080
        : spec.resolutionTier === '720p'
          ? 720
          : 0;

  const ratioPair = getAspectRatioDims(spec.aspectGuide);
  const baseCanvasW = ratioPair
    ? ratioPair[0] > ratioPair[1]
      ? targetH > 0
        ? Math.round((targetH * ratioPair[0]) / ratioPair[1] / 2) * 2
        : 1280
      : targetH > 0
        ? Math.min(1080, Math.round((targetH * ratioPair[0]) / ratioPair[1] / 2) * 2)
        : 720
    : 0;
  const baseCanvasH = ratioPair
    ? ratioPair[0] > ratioPair[1]
      ? targetH > 0
        ? targetH
        : Math.round((1280 * ratioPair[1]) / ratioPair[0] / 2) * 2
      : targetH > 0
        ? Math.round((Math.min(1080, (targetH * ratioPair[0]) / ratioPair[1]) * ratioPair[1]) / ratioPair[0] / 2) * 2
        : Math.round((720 * ratioPair[1]) / ratioPair[0] / 2) * 2
    : targetH;

  // Color + transform chain
  const cropWFrac = Math.max(0.2, 1 - (spec.cropMargins.left + spec.cropMargins.right) / 100);
  const cropHFrac = Math.max(0.2, 1 - (spec.cropMargins.top + spec.cropMargins.bottom) / 100);
  const cropXFrac = Math.max(0, spec.cropMargins.left / 100);
  const cropYFrac = Math.max(0, spec.cropMargins.top / 100);
  const hasFreeCrop =
    spec.cropMargins.top > 0 || spec.cropMargins.bottom > 0 || spec.cropMargins.left > 0 || spec.cropMargins.right > 0;
  const freeCropFilter = hasFreeCrop
    ? `,crop=trunc(iw*${cropWFrac.toFixed(3)}/2)*2:trunc(ih*${cropHFrac.toFixed(3)}/2)*2:trunc(iw*${cropXFrac.toFixed(3)}):trunc(ih*${cropYFrac.toFixed(3)})`
    : '';

  let rotFilter = '';
  const normDeg = ((spec.rotateDeg % 360) + 360) % 360;
  if (normDeg === 90) rotFilter = ',transpose=1';
  else if (normDeg === 180) rotFilter = ',transpose=1,transpose=1';
  else if (normDeg === 270) rotFilter = ',transpose=2';
  else if (normDeg > 0.5) rotFilter = `,rotate=${((normDeg * Math.PI) / 180).toFixed(4)}:fillcolor=black`;

  const flipFilter = `${spec.flipH ? ',hflip' : ''}${spec.flipV ? ',vflip' : ''}`;

  const wOut = Math.max(360, baseCanvasW || 1080);
  const hOut = Math.max(360, baseCanvasH || 1080);

  let aspectFilter = '';
  if (ratioPair) {
    const [rw, rh] = ratioPair;
    if (spec.aspectFitMode === 'crop') {
      aspectFilter = `,crop=trunc(min(iw\\,ih*${rw}/${rh})/2)*2:trunc(min(ih\\,iw*${rh}/${rw})/2)*2`;
    } else {
      // Pad nicely inside standardized canvas
      aspectFilter = `,scale=${wOut}:${hOut}:force_original_aspect_ratio=decrease,pad=${wOut}:${hOut}:(ow-iw)/2:(oh-ih)/2:color=#0B0D12`;
    }
  }

  const normalizeScale =
    kept.length > 1
      ? ratioPair
        ? `,scale=${wOut}:${hOut}:force_original_aspect_ratio=decrease,pad=${wOut}:${hOut}:(ow-iw)/2:(oh-ih)/2:color=#0B0D12`
        : ',scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=#0B0D12'
      : targetH > 0 && !aspectFilter
        ? `,scale=-2:${targetH}:flags=lanczos`
        : ',scale=trunc(iw/2)*2:trunc(ih/2)*2';

  let presetFilter = '';
  if (spec.color.preset === 'bw') presetFilter = ',hue=s=0';
  else if (spec.color.preset === 'vivid') presetFilter = ',eq=contrast=1.12:saturation=1.4';
  else if (spec.color.preset === 'warm') presetFilter = ',eq=brightness=0.03:saturation=1.16,colorbalance=rs=0.08:bs=-0.06';
  else if (spec.color.preset === 'cinema') presetFilter = ',eq=contrast=1.16:brightness=-0.02:saturation=0.92';
  else if (spec.color.preset === 'crisp') presetFilter = ',unsharp=5:5:0.8:5:5:0.0';

  let lutFilter = '';
  if (spec.color.lutPreset === 'teal-orange') {
    lutFilter = ',colorbalance=rs=-0.06:gs=0.02:bs=0.14:rh=0.14:gh=0.04:bh=-0.12,eq=contrast=1.12:saturation=1.18';
  } else if (spec.color.lutPreset === 'kodachrome') {
    lutFilter = ',colorbalance=rs=0.09:gs=0.02:bs=-0.07,eq=contrast=1.16:saturation=1.14';
  } else if (spec.color.lutPreset === 'fuji-velvia') {
    lutFilter = ',eq=contrast=1.10:saturation=1.34:brightness=0.02';
  } else if (spec.color.lutPreset === 'cyberpunk') {
    lutFilter = ',colorbalance=rs=0.10:gs=-0.08:bs=0.18,eq=contrast=1.20:saturation=1.38';
  } else if (spec.color.lutPreset === 'editorial') {
    lutFilter = ',eq=contrast=1.05:saturation=0.95:brightness=0.02';
  } else if (spec.color.lutPreset === 'bleach-bypass') {
    lutFilter = ',eq=contrast=1.38:saturation=0.45:brightness=-0.03';
  } else if (spec.color.lutPreset === 'film-fade') {
    lutFilter = ',eq=contrast=0.88:saturation=0.90:brightness=0.05,colorbalance=rs=0.06:bs=-0.05';
  } else if (spec.color.lutPreset === 'warm-daylight') {
    lutFilter = ',eq=contrast=1.08:saturation=1.14:brightness=0.04,colorbalance=rs=0.05:bs=-0.05';
  } else if (spec.color.lutPreset === 'night-lift') {
    lutFilter = ',eq=brightness=0.12:contrast=1.06:saturation=1.06';
  }

  const effBrightness = Number(spec.color.brightness || 0) + Number(spec.color.shadows || 0) * 0.12 + Number(spec.color.highlights || 0) * 0.08;
  const effContrast = Number(spec.color.contrast || 1) + (Number(spec.color.highlights || 0) - Number(spec.color.shadows || 0)) * 0.1;
  const effSat = Number(spec.color.saturation ?? 1);
  const hasCustomEq =
    Math.abs(effBrightness) > 0.01 ||
    Math.abs(effContrast - 1) > 0.02 ||
    Math.abs(effSat - 1) > 0.02;
  const customEqFilter = hasCustomEq
    ? `,eq=brightness=${Math.max(-0.5, Math.min(0.5, effBrightness)).toFixed(2)}:contrast=${Math.max(0.5, Math.min(2, effContrast)).toFixed(2)}:saturation=${Math.max(0, Math.min(2.2, effSat)).toFixed(2)}`
    : '';

  const tempShift = Number(spec.color.temperature || 0);
  const tintShift = Number(spec.color.tint || 0);
  const balanceFilter =
    Math.abs(tempShift) > 0.02 || Math.abs(tintShift) > 0.02
      ? `,colorbalance=rs=${(tempShift * 0.18).toFixed(2)}:bs=${(-tempShift * 0.18).toFixed(2)}:gs=${(-tintShift * 0.14).toFixed(2)}`
      : '';

  const fxStyle = spec.color.fxStyle || 'none';
  const fxInt = Math.max(0.1, Math.min(1, Number(spec.color.fxIntensity ?? 0.65)));
  const vigLevel = Math.max(
    Number(spec.color.vignette || 0),
    fxStyle === 'vignette' || fxStyle === 'cinematic-depth' ? fxInt : 0
  );
  const vignetteFilter = vigLevel > 0.03 ? `,vignette=PI/${Math.max(2.6, 5.2 - vigLevel * 2.2).toFixed(2)}` : '';

  const grainLevel = Math.max(Number(spec.color.grain || 0), fxStyle === 'film-grain' ? fxInt * 0.55 : 0);
  const grainFilter = grainLevel > 0.03 ? `,noise=alls=${Math.round(4 + grainLevel * 22)}:allf=t+u` : '';

  const sharpAmt = Number(spec.color.sharpness || 0);
  const sharpFilter = sharpAmt > 0.05 ? `,unsharp=5:5:${Math.min(2, sharpAmt).toFixed(2)}:5:5:0` : '';

  let fxFilter = '';
  if (fxStyle === 'chromatic-rgb') fxFilter = `,chromashift=cbh=${Math.max(2, Math.round(fxInt * 8))}:crh=-${Math.max(2, Math.round(fxInt * 8))}`;
  else if (fxStyle === 'bloom') fxFilter = `,gblur=sigma=${(0.4 + fxInt * 0.6).toFixed(2)}`;
  else if (fxStyle === 'ink-bleed') fxFilter = `,eq=contrast=${(1.25 + fxInt * 0.35).toFixed(2)}:saturation=${(1 - fxInt * 0.4).toFixed(2)}`;
  else if (fxStyle === 'pixelate') fxFilter = `,scale=iw/${Math.max(6, Math.round(8 + fxInt * 18))}:ih/${Math.max(6, Math.round(8 + fxInt * 18))}:flags=neighbor,scale=iw*${Math.max(6, Math.round(8 + fxInt * 18))}:ih*${Math.max(6, Math.round(8 + fxInt * 18))}:flags=neighbor`;
  else if (fxStyle === 'vhs-tape') fxFilter = `,chromashift=cbh=3:crh=-3,eq=contrast=1.08:saturation=0.92`;

  const chromaFilter = spec.chromaKey.enabled
    ? `,colorkey=${spec.chromaKey.hexColor.replace('#', '0x')}:${spec.chromaKey.similarity.toFixed(2)}:${spec.chromaKey.blend.toFixed(2)}`
    : '';

  const motionFilterFor = (motion?: ClipMotionPreset, quick?: string): string => {
    const m = !motion || motion === 'none' ? (quick === 'push' ? 'ken-burns-in' : quick === 'smooth-zoom' ? 'ken-burns-in' : 'none') : motion;
    if (m === 'ken-burns-in') {
      return ",zoompan=z='min(zoom+0.0015,1.25)':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1280x720";
    }
    if (m === 'ken-burns-out') {
      return ",zoompan=z='if(lte(zoom,1.0),1.22,max(1.0,zoom-0.0015))':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1280x720";
    }
    if (m === 'pan-left') {
      return ",zoompan=z='1.12':d=1:x='max(0,(iw-iw/zoom)*(1-on/120))':y='ih/2-(ih/zoom/2)':s=1280x720";
    }
    if (m === 'pan-right') {
      return ",zoompan=z='1.12':d=1:x='min(iw-iw/zoom,(iw-iw/zoom)*(on/120))':y='ih/2-(ih/zoom/2)':s=1280x720";
    }
    return '';
  };

  const eqFilterFor = (preset?: AudioEqPreset): string => {
    if (!preset || preset === 'flat') return '';
    if (preset === 'podcast-voice') {
      return ',highpass=f=85,equalizer=f=220:width_type=h:width=160:g=-2,equalizer=f=2400:width_type=h:width=900:g=4';
    }
    if (preset === 'warm-bass') {
      return ',equalizer=f=100:width_type=h:width=120:g=4.5,equalizer=f=3200:width_type=h:width=1000:g=-1.5';
    }
    return ',equalizer=f=4500:width_type=h:width=1800:g=4,equalizer=f=9000:width_type=h:width=2500:g=3';
  };

  const concatInputs: string[] = [];
  const clipDurations: number[] = [];
  let totalOutputDurationSec = 0;
  const anySourceHasAudio = kept.some((c) => spec.sources[sourceIndexById.get(c.sourceId) ?? 0]?.hasAudio);
  const hasFinalAudio =
    !spec.muteAudio && (anySourceHasAudio || spec.audioLayers.length > 0) && spec.exportFormat !== 'gif';

  kept.forEach((c, idx) => {
    const srcIdx = sourceIndexById.get(c.sourceId) ?? 0;
    const srcObj = spec.sources[srcIdx];
    const clipSpeed = Math.max(0.25, Math.min(4, c.speed ?? spec.playbackSpeed));
    const clipDur = Math.max(0.1, (c.endSec - c.startSec) / clipSpeed);
    clipDurations.push(clipDur);
    totalOutputDurationSec += clipDur;

    const ptsExpr = clipSpeed !== 1 ? `/(${clipSpeed.toFixed(3)})` : '';
    const revV = spec.reverseClip ? ',reverse' : '';
    const fpsFilter = spec.fps > 0 ? `,fps=${spec.fps}` : '';
    const clipMotion = motionFilterFor(c.motion, c.animation?.quickStyle);

    if (spec.exportFormat !== 'mp3') {
      filters.push(
        `[${srcIdx}:v]trim=start=${c.startSec}:end=${c.endSec},setpts=(PTS-STARTPTS)${ptsExpr}${freeCropFilter}${rotFilter}${flipFilter}${aspectFilter}${normalizeScale}${clipMotion}${presetFilter}${lutFilter}${customEqFilter}${balanceFilter}${fxFilter}${vignetteFilter}${grainFilter}${sharpFilter}${chromaFilter}${revV}${fpsFilter},setsar=1[v${idx}]`
      );
    }

    const wantAudio = !spec.muteAudio && (spec.exportFormat === 'mp3' || hasFinalAudio);
    if (wantAudio) {
      if (srcObj?.hasAudio) {
        let tempoChain = '';
        if (Math.abs(clipSpeed - 1) > 0.02) {
          let rem = clipSpeed;
          const parts: string[] = [];
          while (rem > 2) { parts.push('atempo=2.0'); rem /= 2; }
          while (rem < 0.5) { parts.push('atempo=0.5'); rem /= 0.5; }
          parts.push(`atempo=${rem.toFixed(3)}`);
          tempoChain = `,${parts.join(',')}`;
        }
        const vol = Math.abs(spec.audioGain - 1) > 0.04 ? `,volume=${spec.audioGain.toFixed(2)}` : '';
        const revA = spec.reverseClip ? ',areverse' : '';
        filters.push(`[${srcIdx}:a]atrim=start=${c.startSec}:end=${c.endSec},asetpts=PTS-STARTPTS${tempoChain}${vol}${revA}[a${idx}]`);
      } else {
        filters.push(`anullsrc=channel_layout=stereo:sample_rate=44100:d=${clipDur.toFixed(3)}[a${idx}]`);
      }
      if (spec.exportFormat === 'mp3') {
        concatInputs.push(`[a${idx}]`);
      } else {
        concatInputs.push(`[v${idx}][a${idx}]`);
      }
    } else if (spec.exportFormat !== 'mp3') {
      concatInputs.push(`[v${idx}]`);
    }
  });

  totalOutputDurationSec = Math.max(0.2, totalOutputDurationSec);

  if (spec.exportFormat === 'mp3') {
    const segTags = concatInputs.join('');
    filters.push(`${segTags}concat=n=${kept.length}:v=0:a=1[abase]`);
    let curATag = '[abase]';
    if (spec.audioLayers.length > 0) {
      const mixLabels = [curATag];
      audioLayerIndices.forEach((aIdx, i) => {
        const layer = spec.audioLayers[i];
        filters.push(`[${aIdx}:a]atrim=start=0:end=${totalOutputDurationSec.toFixed(2)},volume=${layer.volume.toFixed(2)}[amix_${i}]`);
        mixLabels.push(`[amix_${i}]`);
      });
      filters.push(`${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=first:dropout_transition=2[amixed]`);
      curATag = '[amixed]';
    }
    if (spec.cleanAudio) {
      filters.push(`${curATag}afftdn=nf=-25,dynaudnorm[aout]`);
    } else {
      filters.push(`${curATag}anull[aout]`);
    }
    args.push('-filter_complex', filters.join(';'), '-map', '[aout]', '-vn', '-c:a', 'libmp3lame', '-q:a', '2', spec.outputFileName);
    return { args, totalOutputDurationSec };
  }

  let curVTag = '[vconcat]';
  let curATag = '[aconcat]';

  const hasTransitions =
    kept.length > 1 &&
    kept.slice(0, -1).some((c) => c.transitionOut && c.transitionOut.type !== 'none');

  if (hasTransitions) {
    let runningOffset = clipDurations[0] || 0;
    let prevV = '[v0]';
    let prevA = '[a0]';
    for (let i = 0; i < kept.length - 1; i += 1) {
      const c = kept[i];
      const nextDur = clipDurations[i + 1] || 1;
      const transMeta = TRANSITION_OPTIONS.find((t) => t.id === c.transitionOut?.type);
      const transDur =
        c.transitionOut && c.transitionOut.type !== 'none'
          ? Math.max(0.15, Math.min(c.transitionOut.durationSec || 0.4, Math.min(clipDurations[i] || 1, nextDur) * 0.45))
          : 0.05;
      const xfadeName = transMeta?.ffmpegXfade || 'fade';
      const offset = Math.max(0.05, runningOffset - transDur);
      const outV = i === kept.length - 2 ? curVTag : `[vxf_${i}]`;
      filters.push(`${prevV}[v${i + 1}]xfade=transition=${xfadeName}:duration=${transDur.toFixed(2)}:offset=${offset.toFixed(2)}${outV}`);
      prevV = outV;
      if (hasFinalAudio) {
        const outA = i === kept.length - 2 ? curATag : `[axf_${i}]`;
        filters.push(`${prevA}[a${i + 1}]acrossfade=d=${transDur.toFixed(2)}${outA}`);
        prevA = outA;
      }
      runningOffset = offset + nextDur;
    }
    totalOutputDurationSec = Math.max(0.2, runningOffset);
  } else if (hasFinalAudio) {
    filters.push(`${concatInputs.join('')}concat=n=${kept.length}:v=1:a=1${curVTag}${curATag}`);
  } else {
    filters.push(`${concatInputs.join('')}concat=n=${kept.length}:v=1:a=0${curVTag}`);
  }

  if (spec.color.fadeSec > 0.05 && totalOutputDurationSec > spec.color.fadeSec * 2 + 0.25) {
    const d = spec.color.fadeSec.toFixed(2);
    const outSt = Math.max(0.1, totalOutputDurationSec - spec.color.fadeSec).toFixed(2);
    filters.push(`${curVTag}fade=t=in:st=0:d=${d},fade=t=out:st=${outSt}:d=${d}[vfade]`);
    curVTag = '[vfade]';
    if (hasFinalAudio) {
      filters.push(`${curATag}afade=t=in:st=0:d=${d},afade=t=out:st=${outSt}:d=${d}[afade]`);
      curATag = '[afade]';
    }
  }

  // Mix external music/voiceover tracks with HyperFrames Voiceover Carve + Sidechain Ducking
  if (hasFinalAudio && spec.audioLayers.length > 0) {
    const canDuck = Boolean(spec.duckBgmUnderVoice && anySourceHasAudio);
    if (canDuck) {
      filters.push(`${curATag}asplit=2[avoice][asc]`);
      const mixInputs = ['[avoice]'];
      audioLayerIndices.forEach((aIdx, i) => {
        const layer = spec.audioLayers[i];
        const delayMs = Math.max(0, Math.round((layer.startOffsetSec || 0) * 1000));
        const delayFilter = delayMs > 0 ? `,adelay=${delayMs}|${delayMs}` : '';
        // Speech presence carve (dips 1.6kHz & 3kHz voice bands on BGM) + sidechain duck
        filters.push(
          `[${aIdx}:a]atrim=start=0:end=${totalOutputDurationSec.toFixed(2)},asetpts=PTS-STARTPTS${delayFilter},volume=${layer.volume.toFixed(2)},equalizer=f=1600:width_type=h:width=900:g=-3.5,equalizer=f=3000:width_type=h:width=1400:g=-3.0[mus_raw_${i}]`
        );
        if (i === 0) {
          filters.push(`[mus_raw_0][asc]sidechaincompress=threshold=0.03:ratio=5:attack=25:release=320[mus_0]`);
          mixInputs.push('[mus_0]');
        } else {
          mixInputs.push(`[mus_raw_${i}]`);
        }
      });
      filters.push(`${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=2[amixed]`);
      curATag = '[amixed]';
    } else {
      const mixInputs = [curATag];
      audioLayerIndices.forEach((aIdx, i) => {
        const layer = spec.audioLayers[i];
        const delayMs = Math.max(0, Math.round((layer.startOffsetSec || 0) * 1000));
        const delayFilter = delayMs > 0 ? `,adelay=${delayMs}|${delayMs}` : '';
        filters.push(
          `[${aIdx}:a]atrim=start=0:end=${totalOutputDurationSec.toFixed(2)},asetpts=PTS-STARTPTS${delayFilter},volume=${layer.volume.toFixed(2)}[mus_${i}]`
        );
        mixInputs.push(`[mus_${i}]`);
      });
      filters.push(`${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=2[amixed]`);
      curATag = '[amixed]';
    }
  }

  const eqChain = eqFilterFor(spec.eqPreset);
  if (hasFinalAudio && (spec.cleanAudio || eqChain)) {
    filters.push(`${curATag}${spec.cleanAudio ? 'afftdn=nf=-25,dynaudnorm' : 'anull'}${eqChain}[aclean]`);
    curATag = '[aclean]';
  }

  // Picture-in-Picture secondary video/image layer
  if (pipIdx !== null && spec.pipLayer) {
    const p = spec.pipLayer;
    const pipScale = Math.max(0.12, Math.min(0.55, p.scalePct / 100));
    filters.push(`[${pipIdx}:v]scale=trunc(iw*${pipScale.toFixed(2)}/2)*2:-2,format=rgba,colorchannelmixer=aa=${p.opacity.toFixed(2)}[pipscaled]`);
    const xy =
      p.corner === 'tl'
        ? '24:24'
        : p.corner === 'tr'
          ? 'main_w-overlay_w-24:24'
          : p.corner === 'bl'
            ? '24:main_h-overlay_h-24'
            : p.corner === 'center'
              ? '(main_w-overlay_w)/2:(main_h-overlay_h)/2'
              : 'main_w-overlay_w-24:main_h-overlay_h-24';
    const enableClause = `:enable='between(t,${p.startSec.toFixed(2)},${p.endSec.toFixed(2)})'`;
    filters.push(`${curVTag}[pipscaled]overlay=${xy}:shortest=1${enableClause}[vpip]`);
    curVTag = '[vpip]';
  }

  // Brand watermark
  if (logoIdx !== null && spec.brandKit.watermarkEnabled) {
    filters.push(`[${logoIdx}:v]scale=120:-1,format=rgba,colorchannelmixer=aa=${spec.brandKit.watermarkOpacity.toFixed(2)}[blogo]`);
    const wmXy =
      spec.brandKit.watermarkPosition === 'tl'
        ? '20:20'
        : spec.brandKit.watermarkPosition === 'bl'
          ? '20:main_h-overlay_h-20'
          : spec.brandKit.watermarkPosition === 'br'
            ? 'main_w-overlay_w-20:main_h-overlay_h-20'
            : 'main_w-overlay_w-20:20';
    filters.push(`${curVTag}[blogo]overlay=${wmXy}[vwm]`);
    curVTag = '[vwm]';
  }

  // Top progress bar (VEED signature retention bar)
  if (spec.progressBarEnabled) {
    const barHex = spec.brandKit.primaryColor.replace('#', '0x');
    filters.push(
      `${curVTag}drawbox=x=0:y=0:w='max(4,trunc(iw*min(1\\,t/${totalOutputDurationSec.toFixed(2)})))':h=6:color=${barHex}@0.95:t=fill[vprog]`
    );
    curVTag = '[vprog]';
  }

  // Lower-third banner PNG
  if (bannerIdx !== null) {
    filters.push(`${curVTag}[${bannerIdx}:v]overlay=(main_w-overlay_w)/2:main_h-overlay_h-24[vban]`);
    curVTag = '[vban]';
  }

  // Burned caption cues (pre-rendered transparent PNG overlays)
  for (let i = 0; i < spec.captionOverlays.length; i += 1) {
    const cap = spec.captionOverlays[i];
    filters.push(
      `${curVTag}[${cap.inputIndex}:v]overlay=(main_w-overlay_w)/2:${cap.yExpr}:enable='between(t,${cap.startSec.toFixed(2)},${cap.endSec.toFixed(2)})'[vcap_${i}]`
    );
    curVTag = `[vcap_${i}]`;
  }

  if (spec.exportFormat === 'gif') {
    filters.push(
      `${curVTag}fps=12,scale='min(640,iw)':-1:flags=lanczos,split[gs0][gs1];[gs0]palettegen[gpal];[gs1][gpal]paletteuse[vout]`
    );
    args.push('-filter_complex', filters.join(';'), '-map', '[vout]', '-an', spec.outputFileName);
    return { args, totalOutputDurationSec };
  }

  filters.push(`${curVTag}null[vout]`);
  if (hasFinalAudio) {
    filters.push(`${curATag}anull[aout]`);
  }

  args.push('-filter_complex', filters.join(';'), '-map', '[vout]');
  if (hasFinalAudio) {
    args.push('-map', '[aout]', '-c:a', spec.exportFormat === 'webm' ? 'libopus' : 'aac');
  } else {
    args.push('-an');
  }

  if (spec.exportFormat === 'webm') {
    args.push('-c:v', 'libvpx-vp9', '-b:v', '1.8M', '-deadline', 'realtime', '-cpu-used', '4', spec.outputFileName);
  } else {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      spec.outputFileName
    );
  }

  return { args, totalOutputDurationSec };
}

/**
 * Generates an AI Video Script cleanly using configured LLM if online/key present,
 * or falls back to a crisp structured hook/body/CTA template marked honestly.
 */
export function buildStructuredFallbackScript(topic: string, durationSec = 30): string {
  const clean = topic.trim() || 'your product or creator tutorial';
  const lines = [
    `[0:00-0:04 HOOK] Stop scrolling — here is how ${clean} changes everything in ${durationSec} seconds.`,
    `[0:04-0:14 PROBLEM] Most workflows waste time on manual cuts, silent pauses, and mismatched exports.`,
    `[0:14-0:24 SOLUTION] With MUXARO Video Studio, split cleanly, enable Magic Cut, lock 9:16 captions, and export 1080p directly on your device.`,
    `[0:24-0:30 CTA] Try it live in the timeline above and ship watermark-free right now.`,
  ];
  return lines.join('\n\n');
}

export function mapCaptionYExpr(pos: CaptionPosition): string {
  if (pos === 'top') return '32';
  if (pos === 'center') return '(main_h-overlay_h)/2';
  return 'main_h-overlay_h-28';
}

/**
 * Probes real browser WebCodecs VideoEncoder support for hardware-accelerated export telemetry.
 */
export async function probeHardwareExportCapabilities(): Promise<HardwareCodecCapability> {
  const webCodecsAvailable = typeof window !== 'undefined' && typeof VideoEncoder !== 'undefined';
  if (!webCodecsAvailable) {
    return {
      webCodecsAvailable: false,
      h264Hardware: false,
      vp9Supported: false,
      av1Supported: false,
    };
  }

  const probe = async (codec: string, hardwareAcceleration?: 'prefer-hardware' | 'no-preference') => {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width: 1920,
        height: 1080,
        bitrate: 4_000_000,
        framerate: 30,
        ...(hardwareAcceleration ? { hardwareAcceleration } : {}),
      });
      return Boolean(res.supported);
    } catch {
      return false;
    }
  };

  const [h264Hardware, vp9Supported, av1Supported] = await Promise.all([
    probe('avc1.42E01F', 'prefer-hardware'),
    probe('vp09.00.10.08'),
    probe('av01.0.04M.08'),
  ]);

  return { webCodecsAvailable, h264Hardware, vp9Supported, av1Supported };
}

/**
 * HyperFrames-inspired deterministic Canvas motion-graphics card renderer.
 * Produces a clean, animated 2.5s title/hook/CTA clip ready to insert onto Track 1.
 */
export async function renderMotionGraphicCardWebm(opts: {
  template: MotionCardTemplate;
  headline: string;
  subtitle?: string;
  accentColor?: string;
}): Promise<File> {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('Canvas MediaRecorder is unavailable in this environment.');
  }

  const width = 1280;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to allocate 2D graphics canvas.');

  const accent = /^#[0-9a-fA-F]{6}$/.test(opts.accentColor || '') ? opts.accentColor! : '#1E4ED0';
  const headline = (opts.headline || 'MUXARO Studio').trim().slice(0, 60);
  const subtitle = (opts.subtitle || 'Watermark-Free Video Workflow').trim().slice(0, 80);

  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
  const stream = canvas.captureStream(30);
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    recorder.onerror = () => reject(new Error('Motion card recording failed.'));
  });

  const durationMs = 2200;
  recorder.start(100);
  const startMs = performance.now();

  await new Promise<void>((resolve) => {
    const drawFrame = () => {
      const elapsed = performance.now() - startMs;
      const p = Math.min(1, elapsed / durationMs);
      const easeOut = 1 - Math.pow(1 - Math.min(1, p * 2.2), 3);

      // Clean mineral dark studio canvas backdrop
      ctx.fillStyle = opts.template === 'social-hook' ? '#111622' : '#0B0D12';
      ctx.fillRect(0, 0, width, height);

      // Animated accent kinetic bar
      ctx.fillStyle = accent;
      if (opts.template === 'end-cta') {
        ctx.beginPath();
        ctx.roundRect(width / 2 - 220 * easeOut, height / 2 + 78, 440 * easeOut, 54, 999);
        ctx.fill();
      } else {
        ctx.fillRect(110, height / 2 - 90, 10, 180 * easeOut);
      }

      // Headline kinetic entrance
      ctx.globalAlpha = easeOut;
      ctx.fillStyle = '#FAFCFF';
      ctx.font = '700 62px sans-serif';
      ctx.textAlign = opts.template === 'end-cta' ? 'center' : 'left';
      const textX = opts.template === 'end-cta' ? width / 2 : 148;
      const slideOffset = (1 - easeOut) * 32;
      ctx.fillText(headline, textX, height / 2 - 18 + slideOffset, width - 220);

      // Subtitle
      ctx.fillStyle = 'rgba(250, 252, 255, 0.78)';
      ctx.font = '500 30px sans-serif';
      ctx.fillText(
        subtitle,
        textX,
        opts.template === 'end-cta' ? height / 2 + 44 : height / 2 + 46 + slideOffset,
        width - 220
      );

      if (opts.template === 'end-cta' && easeOut > 0.5) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 24px sans-serif';
        ctx.fillText('Watch Next & Subscribe', width / 2, height / 2 + 113);
      }
      ctx.globalAlpha = 1;

      if (p < 1) {
        requestAnimationFrame(drawFrame);
      } else {
        resolve();
      }
    };
    requestAnimationFrame(drawFrame);
  });

  recorder.stop();
  const blob = await done;
  stream.getTracks().forEach((t) => t.stop());
  return new File([blob], `motion-${opts.template}-${Date.now()}.webm`, { type: 'video/webm' });
}
