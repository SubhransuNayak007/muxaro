'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
  Link2,
  Loader2,
  X,
} from 'lucide-react';
import {
  DooFilmIcon,
  DooSearchIcon,
  DooSparkleIcon,
} from '@/components/icons/DooIcons';

export type SupportedPlatform =
  | 'youtube'
  | 'dropbox'
  | 'x'
  | 'snapchat'
  | 'instagram'
  | 'tiktok'
  | 'facebook'
  | 'reddit'
  | 'pinterest'
  | 'vimeo'
  | 'threads'
  | 'dailymotion'
  | 'twitch'
  | null;

export type SmartPreset =
  | '8k'
  | '4k'
  | '2k'
  | '1080p'
  | '720p'
  | '480p'
  | 'audio'
  | 'mute'
  | 'desktop-direct'
  | 'best'
  | 'mp3'
  | 'lossless';

export type DownloadIntentMode = 'video' | 'dropbox' | 'ai' | 'tools';

export interface PlatformConfig {
  id: NonNullable<SupportedPlatform>;
  name: string;
  domainPattern: RegExp;
}

export const SUPPORTED_PLATFORMS: PlatformConfig[] = [
  { id: 'youtube', name: 'YouTube', domainPattern: /youtube\.com|youtu\.be/i },
  { id: 'dropbox', name: 'Dropbox', domainPattern: /dropbox\.com|dropboxusercontent\.com/i },
  { id: 'x', name: 'X / Twitter', domainPattern: /twitter\.com|x\.com/i },
  { id: 'instagram', name: 'Instagram', domainPattern: /instagram\.com/i },
  { id: 'tiktok', name: 'TikTok', domainPattern: /tiktok\.com/i },
  { id: 'reddit', name: 'Reddit', domainPattern: /reddit\.com|redd\.it/i },
  { id: 'vimeo', name: 'Vimeo', domainPattern: /vimeo\.com/i },
  { id: 'facebook', name: 'Facebook', domainPattern: /facebook\.com|fb\.watch/i },
  { id: 'pinterest', name: 'Pinterest', domainPattern: /pinterest\.com|pin\.it/i },
  { id: 'snapchat', name: 'Snapchat', domainPattern: /snapchat\.com/i },
  { id: 'threads', name: 'Threads', domainPattern: /threads\.(net|com)/i },
  { id: 'dailymotion', name: 'Dailymotion', domainPattern: /dailymotion\.com|dai\.ly/i },
  { id: 'twitch', name: 'Twitch', domainPattern: /twitch\.tv/i },
];

export function detectPlatform(url: string): SupportedPlatform {
  const clean = url.trim();
  if (!clean) return null;
  for (const p of SUPPORTED_PLATFORMS) {
    if (p.domainPattern.test(clean)) return p.id;
  }
  return null;
}

export function PlatformIcon({
  platform,
  className = 'w-4 h-4',
}: {
  platform: SupportedPlatform;
  className?: string;
}) {
  switch (platform) {
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'dropbox':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M6 2L0 5.75L6 9.5L12 5.75L6 2ZM18 2L12 5.75L18 9.5L24 5.75L18 2ZM0 13.25L6 17L12 13.25L6 9.5L0 13.25ZM18 9.5L12 13.25L18 17L24 13.25L18 9.5ZM6 18.25L12 22L18 18.25L12 14.5L6 18.25Z" />
        </svg>
      );
    default:
      return <Link2 className={className} aria-hidden="true" />;
  }
}

interface HeroOmniboxProps {
  url: string;
  onUrlChange: (url: string) => void;
  onSubmit: (url: string, preset: SmartPreset) => void;
  probing: boolean;
  mode: DownloadIntentMode;
  onModeChange: (mode: DownloadIntentMode) => void;
  onPickFile: () => void;
  onDemoFile: (kind: 'pdf' | 'json') => void;
  onFocusChange?: (focused: boolean) => void;
  isDragging?: boolean;
}

const MODE_PRESET_MAP: Record<DownloadIntentMode, SmartPreset> = {
  video: '8k',
  dropbox: 'best',
  ai: 'best',
  tools: 'best',
};

const MAX_OMNIBOX_INPUT_LENGTH = 4096;

export default function HeroOmnibox({
  url,
  onUrlChange,
  onSubmit,
  probing,
  mode,
  onModeChange,
  onPickFile,
  onDemoFile,
  onFocusChange,
  isDragging = false,
}: HeroOmniboxProps) {
  const [detectedPlatform, setDetectedPlatform] = useState<SupportedPlatform>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const activePreset = MODE_PRESET_MAP[mode];
  const hasInput = url.trim().length > 0;
  const looksLikeUrl =
    /^https?:\/\//i.test(url.trim()) ||
    (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(url.trim()) && !/\s/.test(url.trim()));

  const submitInput = useCallback(
    (value: string) => {
      if (value.length > MAX_OMNIBOX_INPUT_LENGTH) {
        setInputError(`Keep input under ${MAX_OMNIBOX_INPUT_LENGTH.toLocaleString()} characters.`);
        inputRef.current?.focus();
        return;
      }
      setInputError(null);
      onSubmit(value, activePreset);
    },
    [onSubmit, activePreset]
  );

  useEffect(() => {
    setDetectedPlatform(detectPlatform(url));
  }, [url]);

  useEffect(() => {
    const handleGlobalPaste = (e: ClipboardEvent) => {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          (activeEl as HTMLElement).isContentEditable)
      ) {
        return;
      }

      const pastedText = e.clipboardData?.getData('text')?.trim();
      if (pastedText) {
        e.preventDefault();
        if (mode === 'dropbox') {
          onModeChange('video');
        }
        onUrlChange(pastedText);
        setDetectedPlatform(detectPlatform(pastedText));
        inputRef.current?.focus();
        if (/^https?:\/\//i.test(pastedText)) {
          submitInput(pastedText);
        }
      }
    };

    window.addEventListener('paste', handleGlobalPaste);
    return () => window.removeEventListener('paste', handleGlobalPaste);
  }, [mode, onModeChange, onUrlChange, submitInput]);

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      onPickFile();
      return;
    }
    if (trimmed.length > MAX_OMNIBOX_INPUT_LENGTH) {
      setInputError(`Keep input under ${MAX_OMNIBOX_INPUT_LENGTH.toLocaleString()} characters.`);
      inputRef.current?.focus();
      return;
    }
    if (/^(compress|merge|split|sign|trim|cut|convert|remove|crop|resize|pdf|video|audio|image|excel)/i.test(trimmed) && !looksLikeUrl) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('muxaro:open-command', { detail: { query: trimmed } }));
      }
      return;
    }
    submitInput(trimmed);
  };

  return (
    <div className="w-full max-w-[580px] mx-auto space-y-3">
      {/* Clean Consumer Drop & Action Bar */}
      <form
        onSubmit={handleSubmitForm}
        className={`relative w-full h-[54px] p-[5px] rounded-full bg-surface flex items-center gap-1.5 transition-[border-color,box-shadow] duration-150 focus-within:border-focus ${
          isDragging
            ? 'border border-brand ring-4 ring-brand/15 shadow-lg'
            : 'border border-line-hover shadow-md'
        }`}
      >
        {isDragging ? (
          <div className="w-full h-full rounded-full bg-brand/5 px-4 flex items-center justify-center gap-2 pointer-events-none select-none">
            <Link2 className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
            <span className="text-sm font-medium text-brand tracking-[-0.01em] truncate">
              Drop your file to get started
            </span>
          </div>
        ) : (
          <>
            <span
              aria-hidden="true"
              className="h-[42px] w-[40px] rounded-full inline-flex items-center justify-center text-content-secondary shrink-0 pointer-events-none"
            >
              {probing ? (
                <Loader2 className="w-4 h-4 text-brand motion-safe:animate-spin" aria-hidden="true" />
              ) : detectedPlatform ? (
                <PlatformIcon platform={detectedPlatform} className="w-4 h-4 text-content" />
              ) : hasInput && !looksLikeUrl ? (
                <DooSparkleIcon className="w-4 h-4 text-content" />
              ) : (
                <DooSearchIcon className="w-4 h-4" />
              )}
            </span>

            <input
              ref={inputRef}
              type="text"
              value={url}
              onChange={(e) => {
                setInputError(null);
                onUrlChange(e.target.value);
              }}
              onFocus={() => onFocusChange?.(true)}
              onBlur={() => onFocusChange?.(false)}
              placeholder="Drop a file or link…"
              aria-label="Drop a file, paste a web link, or search a tool"
              className="muxaro-bare-input flex-1 min-w-0 h-[42px] px-1 bg-transparent border-0 text-[14.5px] text-content placeholder:text-content-tertiary font-sans focus:outline-none focus:ring-0 select-text"
            />

            {hasInput && looksLikeUrl && (
              <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-elevated text-content-secondary text-[11px] font-medium shrink-0">
                Web link
              </span>
            )}

            {hasInput && (
              <button
                type="button"
                onClick={() => {
                  onUrlChange('');
                  setDetectedPlatform(null);
                  inputRef.current?.focus();
                }}
                aria-label="Clear input"
                className="h-9 w-9 rounded-full inline-flex items-center justify-center text-content-tertiary hover:text-content hover:bg-surface-elevated transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}

            <button
              type="submit"
              disabled={probing}
              className="h-[42px] px-4 sm:px-5 rounded-full bg-content hover:opacity-90 disabled:opacity-50 text-surface text-[13.5px] sm:text-[14px] font-medium inline-flex items-center justify-center whitespace-nowrap transition-opacity shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <span>
                {probing
                  ? 'Checking…'
                  : hasInput
                    ? looksLikeUrl
                      ? 'Open link'
                      : 'Go'
                    : 'Choose file'}
              </span>
            </button>
          </>
        )}
      </form>

      {/* Quiet Inline Quick Actions & Sample Trigger */}
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[13px] text-content-secondary pt-0.5">
        <Link
          href="/tools/pdf/compress"
          className="font-medium text-content-secondary hover:text-content hover:underline underline-offset-4 decoration-line-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
        >
          Compress PDF
        </Link>
        <Link
          href="/tools/image/background-remove"
          className="font-medium text-content-secondary hover:text-content hover:underline underline-offset-4 decoration-line-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
        >
          Remove background
        </Link>
        <Link
          href="/tools/video-compressor"
          className="font-medium text-content-secondary hover:text-content hover:underline underline-offset-4 decoration-line-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
        >
          Shrink video
        </Link>
        <Link
          href="/tools/pdf/pdf-to-excel"
          className="font-medium text-content-secondary hover:text-content hover:underline underline-offset-4 decoration-line-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
        >
          PDF to Excel
        </Link>
        <button
          type="button"
          onClick={() => onDemoFile('pdf')}
          className="font-medium text-content underline underline-offset-4 decoration-line-hover hover:text-brand transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
        >
          Try sample PDF
        </button>
      </div>

      {(inputError || url.length > 256) && (
        <div className="flex items-center justify-center gap-3 text-[11px]" aria-live="polite">
          {inputError ? (
            <p role="alert" className="text-error">
              {inputError}
            </p>
          ) : (
            <span className="text-content-tertiary font-mono tabular-nums">
              {url.length.toLocaleString()} / {MAX_OMNIBOX_INPUT_LENGTH.toLocaleString()}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
