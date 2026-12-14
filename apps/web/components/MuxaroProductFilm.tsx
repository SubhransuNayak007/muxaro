'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Captions,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';

import SpecularCard from '@/components/motion/SpecularCard';

type FilmEdition = 'en' | 'hi';
type CaptionLang = 'hi' | 'en' | 'off';

const FILM_CHAPTERS: ReadonlyArray<{ sec: number; clock: string; label: string }> = [
  { sec: 0, clock: '0:00', label: 'Opening' },
  { sec: 7.8, clock: '0:08', label: 'Workspace' },
  { sec: 17.85, clock: '0:18', label: 'Video Studio' },
  { sec: 27.8, clock: '0:28', label: 'PDF & Audio' },
  { sec: 37.8, clock: '0:38', label: 'Copilot Agent' },
  { sec: 46.6, clock: '0:47', label: 'Local Privacy' },
];

const EDITION_CONFIG: Record<
  FilmEdition,
  {
    label: string;
    badge: string;
    src: string;
    tracks: Array<{ src: string; lang: 'en' | 'hi'; label: string }>;
  }
> = {
  en: {
    label: 'English',
    badge: 'English Voiceover (EN and हिन्दी Captions)',
    src: '/film/muxaro-film-en-web.mp4',
    tracks: [
      { src: '/film/muxaro-film-en-edition.en.vtt', lang: 'en', label: 'English' },
      { src: '/film/muxaro-film-en-edition.hi.vtt', lang: 'hi', label: 'हिन्दी' },
    ],
  },
  hi: {
    label: 'हिन्दी',
    badge: 'हिन्दी Voiceover (हिन्दी and EN Captions)',
    src: '/film/muxaro-film-web.mp4',
    tracks: [
      { src: '/film/muxaro-film.hi.vtt', lang: 'hi', label: 'हिन्दी' },
      { src: '/film/muxaro-film.en.vtt', lang: 'en', label: 'English' },
    ],
  },
};

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export default function MuxaroProductFilm() {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [edition, setEdition] = useState<FilmEdition>('en');
  const [hasStarted, setHasStarted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(66);
  const [captionLang, setCaptionLang] = useState<CaptionLang>('en');
  const [activeCueText, setActiveCueText] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const activeConfig = EDITION_CONFIG[edition];

  const syncTextTracks = useCallback((lang: CaptionLang) => {
    const video = videoRef.current;
    if (!video || !video.textTracks) return;
    let nextText = '';
    for (let i = 0; i < video.textTracks.length; i += 1) {
      const track = video.textTracks[i];
      if (lang !== 'off' && track.language === lang) {
        track.mode = 'hidden';
        if (track.activeCues && track.activeCues.length > 0) {
          const cue = track.activeCues[0] as VTTCue;
          nextText = cue?.text || '';
        }
      } else {
        track.mode = 'disabled';
      }
    }
    setActiveCueText(nextText);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !video.textTracks) return;

    const handleCueChange = () => syncTextTracks(captionLang);
    const tracks = Array.from(video.textTracks);
    tracks.forEach((tr) => tr.addEventListener('cuechange', handleCueChange));
    syncTextTracks(captionLang);

    return () => {
      tracks.forEach((tr) => tr.removeEventListener('cuechange', handleCueChange));
    };
  }, [captionLang, edition, hasStarted, syncTextTracks]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const startPlayback = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    setHasStarted(true);
    setIsEnded(false);
    setLoadError(false);
    try {
      if (video.ended) {
        video.currentTime = 0;
      }
      await video.play();
      setIsPlaying(true);
      syncTextTracks(captionLang);
    } catch {
      setIsPlaying(false);
    }
  }, [captionLang, syncTextTracks]);

  const handleSelectEdition = useCallback(
    (nextEdition: FilmEdition) => {
      if (nextEdition === edition) return;
      const shouldResume = hasStarted && isPlaying;
      setEdition(nextEdition);
      setCaptionLang(nextEdition);
      setActiveCueText('');
      setCurrentTime(0);
      setIsEnded(false);
      setLoadError(false);

      const video = videoRef.current;
      if (video) {
        video.pause();
        setIsPlaying(false);
        setTimeout(() => {
          const v = videoRef.current;
          if (!v) return;
          v.load();
          if (shouldResume) {
            void v.play().then(() => setIsPlaying(true)).catch(() => {});
          }
        }, 0);
      }
    },
    [edition, hasStarted, isPlaying]
  );

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!hasStarted || video.paused || video.ended) {
      void startPlayback();
    } else {
      video.pause();
      setIsPlaying(false);
    }
  }, [hasStarted, startPlayback]);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && video.volume === 0) {
      video.volume = 0.85;
      setVolume(0.85);
    }
  }, []);

  const cycleCaptions = useCallback(() => {
    setCaptionLang((prev) => (prev === 'en' ? 'hi' : prev === 'hi' ? 'off' : 'en'));
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const wrap = containerRef.current;
    if (!wrap) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (wrap.requestFullscreen) {
        await wrap.requestFullscreen();
      }
    } catch {}
  }, []);

  const handleSeek = (nextSec: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = nextSec;
    setCurrentTime(nextSec);
    if (isEnded && nextSec < duration) {
      setIsEnded(false);
    }
  };

  const handleVolumeChange = (nextVol: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = nextVol;
    video.muted = nextVol === 0;
    setVolume(nextVol);
    setIsMuted(nextVol === 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' && (e.target as HTMLInputElement).type === 'range') {
      return;
    }
    if (e.key === ' ' || e.key.toLowerCase() === 'k') {
      e.preventDefault();
      togglePlay();
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      toggleMute();
    } else if (e.key.toLowerCase() === 'c') {
      e.preventDefault();
      cycleCaptions();
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      void toggleFullscreen();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleSeek(Math.min(duration, currentTime + 5));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handleSeek(Math.max(0, currentTime - 5));
    }
  };

  const jumpToChapter = useCallback(
    async (sec: number) => {
      const video = videoRef.current;
      if (!video) return;
      setHasStarted(true);
      setIsEnded(false);
      setLoadError(false);
      const applySeek = async () => {
        video.currentTime = sec;
        setCurrentTime(sec);
        try {
          await video.play();
          setIsPlaying(true);
          syncTextTracks(captionLang);
        } catch {
          setIsPlaying(false);
        }
      };
      if (video.readyState >= 1) {
        await applySeek();
      } else {
        const onMeta = () => {
          video.removeEventListener('loadedmetadata', onMeta);
          void applySeek();
        };
        video.addEventListener('loadedmetadata', onMeta);
        video.load();
      }
    },
    [captionLang, syncTextTracks]
  );

  const activeChapterIdx = FILM_CHAPTERS.reduce((acc, ch, idx) => {
    return currentTime >= ch.sec - 0.15 ? idx : acc;
  }, 0);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <section
      aria-labelledby="product-film-heading"
      className="muxaro-cv-section max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-16 sm:py-24 border-t border-line"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="product-film-heading"
              className="text-xl sm:text-2xl font-display font-medium text-content tracking-[-0.03em]"
            >
              See the workspace in motion.
            </h2>
            <p className="text-xs sm:text-sm text-content-secondary">
              66-second walkthrough across Video, PDF, Audio, Images, and AI Assistant.
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div
              role="radiogroup"
              aria-label="Product film voiceover edition"
              className="relative grid grid-cols-2 p-0.5 rounded-lg border border-line bg-surface-elevated text-xs min-w-[136px]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-md bg-surface shadow-sm border border-line transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                style={{
                  transform: edition === 'hi' ? 'translate3d(100%, 0, 0)' : 'translate3d(0%, 0, 0)',
                }}
              />
              {(['en', 'hi'] as const).map((ed) => {
                const active = edition === ed;
                return (
                  <button
                    key={ed}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => handleSelectEdition(ed)}
                    className={`relative z-[1] h-7 px-3 rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                      active
                        ? 'text-content font-semibold'
                        : 'text-content-secondary hover:text-content'
                    }`}
                  >
                    {EDITION_CONFIG[ed].label}
                  </button>
                );
              })}
            </div>

            <Link
              href="/ai"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded shrink-0"
            >
              <span>Try AI Assistant</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Unboxed architectural cinema viewport */}
        <div
          ref={containerRef}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onMouseMove={() => setControlsVisible(true)}
          onMouseLeave={() => {
            if (isPlaying) setControlsVisible(false);
          }}
          aria-label={`Muxaro Product Film Player (${activeConfig.label})`}
          className="relative aspect-video w-full rounded-2xl overflow-hidden bg-cinema border border-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus select-none group"
        >
          {!hasStarted && (
            <picture>
              <source srcSet="/film/muxaro-film-poster.webp" type="image/webp" />
              <img
                src="/film/muxaro-film-poster.jpg"
                alt="MUXARO Product Film studio walkthrough"
                width={1920}
                height={1080}
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover"
              />
            </picture>
          )}

          <video
            key={edition}
            ref={videoRef}
            preload="none"
            playsInline
            poster="/film/muxaro-film-poster.webp"
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setDuration(d);
              syncTextTracks(captionLang);
            }}
            onTimeUpdate={(e) => {
              setCurrentTime(e.currentTarget.currentTime);
              syncTextTracks(captionLang);
            }}
            onPlay={() => {
              setIsPlaying(true);
              setIsEnded(false);
            }}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              setIsPlaying(false);
              setIsEnded(true);
              setControlsVisible(true);
            }}
            onError={() => setLoadError(true)}
            onClick={togglePlay}
            className={`w-full h-full object-cover cursor-pointer ${
              hasStarted ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <source src={activeConfig.src} type="video/mp4" />
            {activeConfig.tracks.map((tr, idx) => (
              <track
                key={tr.src}
                kind="captions"
                src={tr.src}
                srcLang={tr.lang}
                label={tr.label}
                default={idx === 0}
              />
            ))}
            <p className="text-white text-sm p-6">
              Your browser does not support HTML5 video. Watch the Muxaro walkthrough at{' '}
              <a href={activeConfig.src} className="underline">
                {activeConfig.src}
              </a>
              .
            </p>
          </video>

          {!hasStarted && !loadError && (
            <button
              type="button"
              onClick={startPlayback}
              aria-label={`Play Muxaro product film (${activeConfig.label} edition, 1 minute 6 seconds)`}
              className="absolute inset-0 flex flex-col items-start justify-end p-4 sm:p-7 gap-2 bg-gradient-to-t from-black/75 via-black/15 to-transparent hover:from-black/85 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 h-10 sm:h-11 px-4 sm:px-5 rounded-full bg-surface text-content shadow-lg font-medium text-xs sm:text-sm tracking-[-0.01em] motion-safe:transition-transform motion-safe:group-hover:scale-[1.02]">
                <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current text-brand" aria-hidden="true" />
                <span>Watch the film</span>
                <span className="text-[11px] sm:text-xs font-mono text-content-secondary pl-2 border-l border-line tabular-nums">
                  1:06
                </span>
              </span>
              <span className="hidden sm:inline-block text-[11px] font-medium text-cinema-ink/90 pl-1">
                {activeConfig.badge}
              </span>
            </button>
          )}

          {isEnded && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/45">
              <button
                type="button"
                onClick={startPlayback}
                className="h-11 px-5 rounded-full bg-surface text-content font-medium text-sm inline-flex items-center gap-2 shadow-lg hover:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <RotateCcw className="w-4 h-4 text-brand" aria-hidden="true" />
                <span>Replay film</span>
              </button>
            </div>
          )}

          {loadError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-cinema text-cinema-ink p-6 text-center">
              <p className="text-sm font-medium">Unable to load video stream right now.</p>
              <a href={activeConfig.src} className="text-xs text-brand hover:underline">
                Open MP4 directly
              </a>
            </div>
          )}

          {hasStarted && captionLang !== 'off' && activeCueText && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 bottom-16 sm:bottom-[68px] flex justify-center"
            >
              <span className="max-w-2xl px-3.5 py-1.5 rounded-lg bg-cinema/90 text-cinema-ink text-xs sm:text-[15px] leading-snug font-medium text-center border border-cinema-border shadow-md">
                {activeCueText}
              </span>
            </div>
          )}

          {hasStarted && (
            <div
              className={`absolute inset-x-0 bottom-0 px-3 sm:px-4 pt-8 pb-2.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent transition-opacity duration-200 ${
                controlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <div className="relative flex items-center mb-1.5">
                <input
                  type="range"
                  min={0}
                  max={duration || 66}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  aria-label="Seek video timeline"
                  className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-white/25 accent-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  style={{
                    background: `linear-gradient(to right, var(--muxaro-accent) ${progressPct}%, var(--muxaro-cinema-border) ${progressPct}%)`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-cinema-ink">
                <div className="flex items-center gap-1 sm:gap-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Pause video' : 'Play video'}
                    className="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] rounded-lg inline-flex items-center justify-center hover:bg-white/12 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                    className="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] rounded-lg inline-flex items-center justify-center hover:bg-white/12 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>

                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => handleVolumeChange(Number(e.target.value))}
                    aria-label="Volume"
                    className="hidden sm:block w-16 h-1 rounded-full appearance-none cursor-pointer bg-white/25 accent-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  />

                  <span className="text-[11px] sm:text-xs font-mono text-white/85 tabular-nums ml-1">
                    {formatClock(currentTime)} / {formatClock(duration)}
                  </span>
                </div>

                <div className="flex items-center gap-1 sm:gap-1.5">
                  <button
                    type="button"
                    onClick={cycleCaptions}
                    aria-label={`Subtitles: ${
                      captionLang === 'en' ? 'English' : captionLang === 'hi' ? 'Hindi' : 'Off'
                    }. Click to switch.`}
                    className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      captionLang === 'off'
                        ? 'text-white/65 hover:bg-white/12'
                        : 'bg-white/15 text-white hover:bg-white/22'
                    }`}
                  >
                    <Captions className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {captionLang === 'en' ? 'EN' : captionLang === 'hi' ? 'हिन्दी' : 'CC Off'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                    className="min-w-[36px] min-h-[36px] rounded-lg inline-flex items-center justify-center hover:bg-white/12 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Maximize2 className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Hairline Timeline Chapter Grid — zero clipping on narrow viewports */}
        <div
          aria-label="Film chapters"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-t border-b border-line divide-y sm:divide-y-0 sm:divide-x divide-line"
        >
          {FILM_CHAPTERS.map((ch, idx) => {
            const active = hasStarted && idx === activeChapterIdx;
            return (
              <button
                key={ch.label}
                type="button"
                onClick={() => void jumpToChapter(ch.sec)}
                className={`py-2.5 px-3 text-left flex items-baseline justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  active
                    ? 'bg-surface text-content'
                    : 'text-content-secondary hover:text-content hover:bg-surface/50'
                }`}
              >
                <span className={`text-xs truncate ${active ? 'font-semibold text-brand' : 'font-medium'}`}>
                  {ch.label}
                </span>
                <span className="font-mono text-[10px] text-content-tertiary tabular-nums shrink-0">
                  {ch.clock}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
