'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Link2,
  ClipboardPaste,
  X,
  Loader2,
  Check,
  Plus,
} from 'lucide-react';
import { AdaptiveGlassButton, AdaptiveGlassTabs } from '@/components/glass/AdaptiveGlass';
import {
  DooArrowRightIcon,
  DooFilmIcon,
  DooSearchIcon,
  DooSparkleIcon,
} from '@/components/icons/DooIcons';

export type SupportedPlatform =
  | 'youtube'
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

export type DownloadIntentMode = 'video' | 'ai' | 'tools';

export interface PlatformConfig {
  id: NonNullable<SupportedPlatform>;
  name: string;
  domainPattern: RegExp;
}

export const SUPPORTED_PLATFORMS: PlatformConfig[] = [
  { id: 'youtube', name: 'YouTube', domainPattern: /youtube\.com|youtu\.be/i },
  { id: 'x', name: 'X / Twitter', domainPattern: /twitter\.com|x\.com/i },
  { id: 'snapchat', name: 'Snapchat', domainPattern: /snapchat\.com/i },
  { id: 'instagram', name: 'Instagram', domainPattern: /instagram\.com/i },
  { id: 'tiktok', name: 'TikTok', domainPattern: /tiktok\.com/i },
  { id: 'facebook', name: 'Facebook', domainPattern: /facebook\.com|fb\.watch/i },
  { id: 'reddit', name: 'Reddit', domainPattern: /reddit\.com|redd\.it/i },
  { id: 'pinterest', name: 'Pinterest', domainPattern: /pinterest\.com|pin\.it/i },
  { id: 'vimeo', name: 'Vimeo', domainPattern: /vimeo\.com/i },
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
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
        </svg>
      );
    case 'x':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      );
    case 'pinterest':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 0a12 12 0 0 0-4.37 23.17c-.07-.63-.13-1.6.03-2.29.14-.62.93-3.95.93-3.95s-.24-.48-.24-1.18c0-1.11.64-1.94 1.44-1.94.68 0 1 .51 1 1.12 0 .68-.44 1.71-.66 2.66-.19.8.4 1.45 1.18 1.45 1.42 0 2.51-1.5 2.51-3.66 0-1.91-1.37-3.25-3.33-3.25-2.27 0-3.6 1.7-3.6 3.46 0 .69.26 1.42.59 1.82.07.08.07.15.05.23-.06.25-.2.8-.23.91-.04.14-.12.17-.27.1-1-.46-1.62-1.92-1.62-3.09 0-2.52 1.83-4.83 5.28-4.83 2.77 0 4.93 1.98 4.93 4.62 0 2.76-1.74 4.97-4.15 4.97-.81 0-1.57-.42-1.83-.92l-.5 1.9c-.18.69-.67 1.56-1 2.09A12 12 0 1 0 12 0z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
        </svg>
      );
    case 'reddit':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.703zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z" />
        </svg>
      );
    case 'snapchat':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12.206.793c.99 0 4.347.276 5.93 3.821.529 1.193.403 3.219.299 4.847l-.003.06c-.012.18-.022.345-.03.51.075.045.203.09.401.09.3-.016.659-.12 1.033-.301.165-.088.344-.104.464-.104.182 0 .359.029.509.09.45.149.734.479.734.838.015.449-.39.839-1.213 1.168-.089.029-.209.075-.344.119-.45.135-1.139.36-1.333.81-.09.224-.061.524.12.868l.015.015c.06.136 1.526 3.475 4.791 4.014.255.044.435.27.42.509 0 .075-.015.149-.045.225-.24.569-1.273.988-3.146 1.271-.059.091-.12.375-.164.57-.029.179-.074.36-.134.553-.076.271-.27.405-.555.405h-.03c-.135 0-.313-.031-.538-.074-.36-.075-.765-.135-1.273-.135-.3 0-.599.015-.913.074-.6.104-1.123.464-1.723.884-.853.599-1.826 1.288-3.294 1.288-.06 0-.119-.015-.18-.015h-.149c-1.468 0-2.427-.675-3.279-1.288-.599-.42-1.107-.779-1.707-.884-.314-.045-.629-.074-.928-.074-.54 0-.958.089-1.272.149-.211.043-.391.074-.54.074-.374 0-.523-.224-.583-.42-.061-.192-.09-.389-.135-.567-.046-.181-.105-.494-.166-.57-1.918-.222-2.95-.642-3.189-1.226-.031-.063-.052-.15-.055-.225-.015-.243.165-.465.42-.509 3.264-.54 4.73-3.879 4.791-4.02l.016-.029c.18-.345.224-.645.119-.869-.195-.434-.884-.658-1.332-.809-.121-.029-.24-.074-.346-.119-1.107-.435-1.257-.93-1.197-1.273.09-.479.674-.793 1.168-.793.146 0 .27.029.383.074.42.194.789.3 1.104.3.234 0 .384-.06.465-.105l-.046-.569c-.098-1.626-.225-3.651.307-4.837C7.392 1.077 10.739.807 11.727.807l.419-.015h.06z" />
        </svg>
      );
    case 'twitch':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z" />
        </svg>
      );
    case 'vimeo':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M23.977 6.416c-.105 2.338-1.739 5.543-4.894 9.609-3.268 4.247-6.026 6.37-8.29 6.37-1.409 0-2.578-1.294-3.553-3.881L5.322 11.4C4.603 8.816 3.834 7.522 3.01 7.522c-.179 0-.806.378-1.881 1.132L0 7.197c1.185-1.044 2.351-2.084 3.501-3.128 1.581-1.371 2.775-2.086 3.593-2.146 1.944-.146 3.14 1.185 3.593 3.991.536 3.324.908 5.398 1.118 6.222.632 3.037 1.326 4.555 2.087 4.555.599 0 1.341-.825 2.228-2.476.887-1.65 1.37-2.887 1.448-3.712.16-1.503-.42-2.256-1.745-2.256-.628 0-1.275.143-1.94.429 1.289-4.214 3.738-6.243 7.348-6.088 2.681.116 3.929 1.83 3.746 5.146l.001-.018z" />
        </svg>
      );
    case 'threads':
    case 'dailymotion':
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
  onFocusChange?: (focused: boolean) => void;
}

const MODE_PRESET_MAP: Record<DownloadIntentMode, SmartPreset> = {
  video: '8k',
  ai: 'best',
  tools: 'best',
};

const INTENT_MODE_OPTIONS = [
  { value: 'video' as const, label: 'Video / Audio', icon: <DooFilmIcon /> },
  { value: 'ai' as const, label: 'Ask AI', icon: <DooSparkleIcon /> },
  { value: 'tools' as const, label: 'Tools', icon: <DooSearchIcon /> },
];

export default function HeroOmnibox({
  url,
  onUrlChange,
  onSubmit,
  probing,
  mode,
  onModeChange,
  onFocusChange,
}: HeroOmniboxProps) {
  const [detectedPlatform, setDetectedPlatform] = useState<SupportedPlatform>(null);
  const [pastedFeedback, setPastedFeedback] = useState<boolean>(false);
  const [showPlatforms, setShowPlatforms] = useState<boolean>(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const activePreset = MODE_PRESET_MAP[mode];

  useEffect(() => {
    setDetectedPlatform(detectPlatform(url));
  }, [url]);

  useEffect(() => {
    if (!showPlatforms) return;
    const onPointerDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowPlatforms(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowPlatforms(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showPlatforms]);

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
        onUrlChange(pastedText);
        setDetectedPlatform(detectPlatform(pastedText));
        setPastedFeedback(true);
        setTimeout(() => setPastedFeedback(false), 1600);
        inputRef.current?.focus();
        if (/^https?:\/\//i.test(pastedText)) {
          onSubmit(pastedText, activePreset);
        }
      }
    };

    window.addEventListener('paste', handleGlobalPaste);
    return () => window.removeEventListener('paste', handleGlobalPaste);
  }, [onUrlChange, onSubmit, activePreset]);

  const handlePasteClick = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        const trimmed = text.trim();
        if (trimmed) {
          onUrlChange(trimmed);
          setDetectedPlatform(detectPlatform(trimmed));
          setPastedFeedback(true);
          setTimeout(() => setPastedFeedback(false), 1600);
          inputRef.current?.focus();
          if (/^https?:\/\//i.test(trimmed)) {
            onSubmit(trimmed, activePreset);
          }
          return;
        }
      }
    } catch {}
    inputRef.current?.focus();
  };

  const handleClear = () => {
    onUrlChange('');
    setDetectedPlatform(null);
    inputRef.current?.focus();
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (mode === 'tools') {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('muxaro:open-command', { detail: { query: trimmed } }));
      }
      return;
    }
    if (!trimmed) {
      if (mode === 'ai') {
        onSubmit('', activePreset);
        return;
      }
      inputRef.current?.focus();
      return;
    }
    const looksLikeUrl =
      /^https?:\/\//i.test(trimmed) ||
      (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(trimmed) && !/\s/.test(trimmed));
    if (mode === 'ai' || (!looksLikeUrl && /\s/.test(trimmed))) {
      onSubmit(trimmed, activePreset);
      return;
    }
    if (!looksLikeUrl && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('muxaro:open-command', { detail: { query: trimmed } }));
      return;
    }
    onSubmit(trimmed, activePreset);
  };

  return (
    <div className="w-full max-w-2xl mx-auto space-y-2.5">
      {/* Main Command Bar */}
      <div className="w-full min-h-[56px] rounded-[24px] bg-surface border border-line shadow-sm hover:shadow-md px-3 py-1.5 flex flex-col justify-center relative transition-shadow focus-within:border-line-focus focus-within:ring-2 focus-within:ring-focus/15">
        <form onSubmit={handleSubmitForm} className="flex items-center gap-1.5 w-full">
          <div className="flex items-center pl-1.5 shrink-0">
            {probing ? (
              <Loader2 className="w-4 h-4 text-brand motion-safe:animate-spin" aria-hidden="true" />
            ) : detectedPlatform ? (
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-xs font-medium bg-surface-elevated border border-line text-content"
                title={detectedPlatform}
              >
                <PlatformIcon platform={detectedPlatform} className="w-3.5 h-3.5 shrink-0" />
                <span className="capitalize hidden xs:inline">{detectedPlatform}</span>
              </span>
            ) : (
              <span className="p-1 text-content-secondary" aria-hidden="true">
                <Link2 className="w-4 h-4" />
              </span>
            )}
          </div>

          <input
            ref={inputRef}
            type="text"
            inputMode={mode === 'video' ? 'url' : 'text'}
            maxLength={512}
            value={url}
            onChange={(e) => onUrlChange(e.target.value)}
            onFocus={() => onFocusChange?.(true)}
            onBlur={() => onFocusChange?.(false)}
            placeholder={
              mode === 'ai'
                ? 'Ask Copilot, make Excel, or run Python…'
                : mode === 'tools'
                  ? 'Search PDF, image, audio, or dev tools…'
                  : 'Paste YouTube, X, or IG link…'
            }
            aria-label={
              mode === 'ai'
                ? 'Ask Copilot prompt'
                : mode === 'tools'
                  ? 'Search tools'
                  : 'Paste media link'
            }
            className="flex-1 min-w-0 bg-transparent border-0 text-content placeholder:text-content-secondary text-sm font-sans focus:outline-none focus:ring-0 px-1.5 py-1.5 select-text"
          />

          <div className="flex items-center gap-2 shrink-0">
            {url.trim().length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear input"
                className="ios-glass-pill w-9 h-9 rounded-full inline-flex items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={handlePasteClick}
              aria-label="Paste from clipboard"
              className="ios-glass-pill h-9 px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {pastedFeedback ? (
                <Check className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              ) : (
                <ClipboardPaste className="w-3.5 h-3.5 text-content-secondary" aria-hidden="true" />
              )}
              <span className="hidden xs:inline">{pastedFeedback ? 'Pasted' : 'Paste'}</span>
            </button>

            {/* Primary CTA: Focal Adaptive Glass button */}
            <AdaptiveGlassButton
              type="submit"
              size="md"
              material="tinted"
              disabled={probing}
              aria-label={
                probing
                  ? 'Fetching streams'
                  : mode === 'ai'
                    ? 'Ask Copilot'
                    : mode === 'tools'
                      ? 'Open tool search'
                      : 'Fetch media link'
              }
              icon={<DooArrowRightIcon />}
              iconPosition="end"
              className="bg-brand text-white"
            >
              {probing
                ? 'Fetching…'
                : mode === 'ai'
                  ? 'Ask'
                  : mode === 'tools'
                    ? 'Open'
                    : 'Fetch'}
            </AdaptiveGlassButton>
          </div>
        </form>
      </div>

      {/* Adaptive Glass Mode Tabs + Minimal Supported Services Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2 relative" ref={popoverRef}>
        <AdaptiveGlassTabs<DownloadIntentMode>
          aria-label="Output mode"
          size="md"
          value={mode}
          onValueChange={onModeChange}
          options={INTENT_MODE_OPTIONS}
          highlightClassName="bg-white dark:bg-neutral-800"
        />

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowPlatforms((v) => !v)}
            aria-expanded={showPlatforms}
            className="ios-glass-pill h-9 px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Supported services</span>
          </button>

          {showPlatforms && (
            <div
              role="dialog"
              aria-label="Supported services"
              className="absolute right-0 top-11 w-72 sm:w-80 rounded-2xl border border-black/[0.08] dark:border-white/[0.14] bg-white/[0.97] dark:bg-[#131620]/[0.96] backdrop-blur-2xl p-4 shadow-2xl z-50 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-content">Supported services</span>
                <button
                  type="button"
                  onClick={() => setShowPlatforms(false)}
                  aria-label="Close"
                  className="p-1 rounded-full text-content-tertiary hover:text-content"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <p className="text-content-secondary leading-relaxed">
                Direct media URLs, local uploads up to 2 GB, and browser-local PDF &amp; audio routing.
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {SUPPORTED_PLATFORMS.map((platform) => (
                  <div
                    key={platform.id}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-surface-elevated text-xs text-content"
                  >
                    <PlatformIcon platform={platform.id} className="w-3.5 h-3.5 shrink-0" />
                    <span>{platform.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
