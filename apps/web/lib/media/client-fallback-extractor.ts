'use client';

import type { MediaManifest } from '@/lib/types';
import { classifyMediaSourceUrl } from './source-resolver.ts';
import {
  extractTwitter,
  extractTikTok,
  extractReddit,
  extractVimeo,
  extractDailymotion,
  buildExtractorResultFromPlatformMedia,
} from '../platform-extractors.ts';

/**
 * Browser-safe zero-backend fallback extractor used when static hosting returns 404/405/503
 * on /api/v1/probe or /api/v1/media/inspect. Races public CORS-enabled APIs within 4.2s.
 */
export async function tryClientCorsSafeExtract(
  rawUrl: string,
  signal?: AbortSignal
): Promise<MediaManifest | null> {
  const classified = classifyMediaSourceUrl(rawUrl);
  if (classified.kind === 'invalid_or_restricted') {
    return null;
  }

  const normalizedUrl = classified.normalizedUrl;
  const host = classified.host;

  // 1. Direct Media file or CDN stream: immediately construct playable manifest
  if (classified.kind === 'direct_media') {
    const ext = normalizedUrl.split('?')[0].split('.').pop()?.toLowerCase() || 'mp4';
    const isAudio = ['mp3', 'm4a', 'wav', 'flac', 'aac', 'ogg', 'opus'].includes(ext);
    const name =
      decodeURIComponent(normalizedUrl.split('?')[0].split('/').pop() || 'media_file').replace(
        /\.[^.]+$/,
        ''
      ) || 'Direct Media';
    return {
      id: `direct_client_${Date.now()}`,
      platform: 'other',
      title: name,
      author: host,
      durationSeconds: 0,
      thumbnailUrl: '',
      sourceUrl: normalizedUrl,
      container: ext,
      fileSizeBytes: 0,
      directStreamUrl: normalizedUrl,
      videoStreams: isAudio
        ? []
        : [
            {
              streamIndex: 0,
              streamType: 'video',
              codec: ext === 'webm' ? 'vp9' : 'h264',
              bitrateKbps: 3500,
              formatId: 'direct_orig',
              width: 1920,
              height: 1080,
              resolutionLabel: 'Original Quality',
              fps: 30,
              hdr: false,
              estimatedSizeBytes: 0,
              sizeIsEstimate: true,
              recommended: true,
              isNativeLossless: true,
              isStreamCopyCandidate: true,
              transcodeRequired: false,
              notes: 'muxed',
              url: normalizedUrl,
            },
          ],
      audioStreams: [
        {
          streamIndex: isAudio ? 0 : 1,
          streamType: 'audio',
          codec: ext === 'mp3' ? 'mp3' : 'aac',
          bitrateKbps: 192,
          formatId: 'direct_audio',
          sampleRateHz: 44100,
          channels: 2,
          channelLayout: 'stereo',
          estimatedSizeBytes: 0,
          sizeIsEstimate: true,
          recommended: true,
          isNativeLossless: false,
          isStreamCopyCandidate: true,
          transcodeRequired: false,
          notes: 'direct',
          url: normalizedUrl,
        },
      ],
    } as unknown as MediaManifest;
  }

  // 2. Public CORS-enabled extractors (X/Twitter, TikTok, Reddit, Vimeo, Dailymotion)
  try {
    let extracted = null;
    const opts = { signal, timeoutMs: 4000, skipHeadProbe: true };
    if (host.includes('x.com') || host.includes('twitter.com')) {
      extracted = await extractTwitter(normalizedUrl, opts);
    } else if (host.includes('tiktok.com')) {
      extracted = await extractTikTok(normalizedUrl, opts);
    } else if (host.includes('reddit.com') || host.includes('redd.it')) {
      extracted = await extractReddit(normalizedUrl, opts);
    } else if (host.includes('vimeo.com')) {
      extracted = await extractVimeo(normalizedUrl, opts);
    } else if (host.includes('dailymotion.com') || host.includes('dai.ly')) {
      extracted = await extractDailymotion(normalizedUrl, opts);
    }
    if (extracted && (extracted.streamUrl || extracted.mediaUrl)) {
      return buildExtractorResultFromPlatformMedia(extracted, normalizedUrl) as unknown as MediaManifest;
    }
  } catch {
    // Ignore CORS / browser sandbox blocks
  }

  return null;
}
