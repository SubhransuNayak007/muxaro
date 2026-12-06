import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

const LIVE_AUDIO_MODULES = [
  {
    href: '/tools/audio-editor',
    name: 'Waveform DAW & 10-Band EQ',
    spec: 'Inspect stereo peaks, crop selections, apply 10-band EQ, compression, and export WAV, MP3, FLAC, or AAC.',
  },
  {
    href: '/tools/audio/stem-splitter',
    name: 'Source Stem Separation (M/S DSP)',
    spec: 'Isolate center vocals, stereo backing sides, low drums/bass, or high air frequencies locally via Web Audio matrix.',
  },
  {
    href: '/tools/audio/voice-denoise',
    name: 'Voice De-Noise & Hum Cleaner',
    spec: 'Remove 85 Hz sub-rumble, 50/60 Hz mains hum, and level spoken dialogue offline without uploading recordings.',
  },
  {
    href: '/tools/audio/waveform-trimmer',
    name: 'Waveform Silence Trimmer',
    spec: 'Scan decoded RMS peaks to auto-cut dead air pauses, fade transitions cleanly, and join multi-track shows.',
  },
  {
    href: '/tools/audio/podcast-master',
    name: 'Podcast Master & ID3 Tagging',
    spec: 'Chain voice cleanup, peak normalization (-1 dB), and ID3 title/artist metadata embedding.',
  },
  {
    href: '/tools/speech-studio',
    name: 'Whisper STT & Voiceover Studio',
    spec: 'Transcribe speech with timestamps (.SRT/.VTT/.TXT), remove filler words, summarize via AI, or audition scripts.',
  },
] as const;

export default function AudioRoadmapBand() {
  return (
    <section
      className="w-full bg-surface-elevated border-t border-line py-16"
      aria-labelledby="audio-studio-heading"
    >
      <div className="max-w-sheet mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5 space-y-4">
          <span
            role="status"
            className="inline-flex items-center px-2.5 py-1 rounded-full border border-line bg-surface text-xs font-medium text-content-secondary"
          >
            Web Audio + FFmpeg WASM
          </span>
          <h2
            id="audio-studio-heading"
            className="text-3xl sm:text-4xl font-display font-medium text-content tracking-[-0.02em]"
          >
            Full Audio &amp; Speech Studio
          </h2>
          <p className="text-sm text-content-secondary leading-relaxed">
            Built directly alongside our Audio Extractor, EBU R128 Normalizer, and A/V Sync Merger with zero server uploads.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-4">
            <Link
              href="/tools/audio-editor"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-brand-fg text-xs font-semibold hover:bg-brand-hover transition-colors"
            >
              <span>Open Audio Studio</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/tools/speech-studio"
              className="text-xs font-semibold text-content hover:text-brand inline-flex items-center gap-1"
            >
              <span>Open Speech &amp; Whisper STT</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-7 divide-y divide-line border-t border-b border-line">
          {LIVE_AUDIO_MODULES.map((mod) => (
            <Link
              key={mod.href}
              href={mod.href}
              className="py-4 sm:py-5 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 group hover:bg-surface/60 px-2 -mx-2 rounded-xl transition-colors"
            >
              <div className="sm:col-span-5 text-sm font-semibold text-content group-hover:text-brand inline-flex items-center gap-1.5">
                <span>{mod.name}</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100" aria-hidden="true" />
              </div>
              <p className="sm:col-span-7 text-xs sm:text-sm text-content-secondary leading-relaxed">
                {mod.spec}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
