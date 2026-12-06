'use client';

import type { MediaManifest, MediaStream } from '@/lib/types';
import { isCapacitorApp } from '@/lib/native-bridge';
import { classifyMediaSourceUrl } from './source-resolver';
import { normalizeManifest } from '@/lib/api-client';

interface MuxaroMediaPluginNative {
  fetchUrlText(opts: {
    url: string;
    userAgent?: string;
    accept?: string;
    referer?: string;
  }): Promise<{ status: number; ok: boolean; url: string; contentType: string; body: string }>;
  probeHead(opts: {
    url: string;
    userAgent?: string;
  }): Promise<{ ok: boolean; status: number; contentType: string; contentLength: number; finalUrl: string }>;
  probeYouTube(opts: { url: string }): Promise<any>;
  downloadMedia(opts: {
    jobId: string;
    videoUrl: string;
    audioUrl?: string;
    userAgent?: string;
    sourceUrl?: string;
    filename: string;
    mimeType: string;
  }): Promise<{
    ok: boolean;
    jobId: string;
    filename: string;
    sizeBytes: number;
    mimeType: string;
    savedUri: string;
    savedPath: string;
  }>;
  openSavedMedia(opts: { uri: string; mimeType?: string }): Promise<void>;
  addListener?(
    event: 'muxaroMediaProgress',
    cb: (ev: { jobId: string; percent: number; status: string; message: string }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

function getApkMediaPlugin(): MuxaroMediaPluginNative | null {
  if (typeof window === 'undefined' || !isCapacitorApp()) return null;
  return (window.Capacitor?.Plugins?.MuxaroMedia as MuxaroMediaPluginNative | undefined) || null;
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\\u0026/g, '&')
    .replace(/\\u002F/g, '/')
    .replace(/\\\//g, '/');
}

function extractMeta(html: string, names: string[]): string | undefined {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const r1 = new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i');
    const r2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i');
    const m = r1.exec(html) || r2.exec(html);
    if (m?.[1]) return decodeHtmlEntities(m[1].trim());
  }
  return undefined;
}

function buildSingleStreamManifest(params: {
  idPrefix: string;
  platform: string;
  sourceUrl: string;
  streamUrl: string;
  title: string;
  author?: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  width?: number;
  height?: number;
  contentLength?: number;
  container?: string;
  mimeType?: string;
}): MediaManifest {
  const height = params.height || 1080;
  const width = params.width || 1920;
  const duration = params.durationSeconds || 0;
  const size = params.contentLength || 0;
  const container = params.container || (params.mimeType?.includes('audio/') ? 'mp3' : 'mp4');
  const isAudio = params.mimeType?.startsWith('audio/') || ['mp3', 'm4a', 'wav', 'flac', 'aac', 'opus'].includes(container);

  const videoStreams: MediaStream[] = isAudio
    ? []
    : [
        {
          streamIndex: 0,
          streamType: 'video',
          codec: 'h264',
          bitrateKbps: 3000,
          formatId: `${height}p`,
          width,
          height,
          resolutionLabel: `${height}p`,
          fps: 30,
          hdr: false,
          estimatedSizeBytes: size,
          sizeIsEstimate: size <= 0,
          recommended: true,
          isNativeLossless: true,
          isStreamCopyCandidate: true,
          transcodeRequired: false,
          notes: 'muxed',
          url: params.streamUrl,
        },
      ];

  const audioStreams: MediaStream[] = [
    {
      streamIndex: isAudio ? 0 : 1,
      streamType: 'audio',
      codec: container === 'mp3' ? 'mp3' : 'aac',
      bitrateKbps: 192,
      formatId: 'audio_orig',
      sampleRateHz: 44100,
      channels: 2,
      channelLayout: 'stereo',
      estimatedSizeBytes: isAudio ? size : 0,
      sizeIsEstimate: size <= 0,
      recommended: true,
      isNativeLossless: false,
      isStreamCopyCandidate: true,
      transcodeRequired: false,
      notes: 'direct',
      url: params.streamUrl,
    },
  ];

  return normalizeManifest(
    {
      id: `${params.idPrefix}_${Date.now()}`,
      platform: params.platform,
      title: params.title,
      author: params.author || params.platform,
      durationSeconds: duration,
      thumbnailUrl: params.thumbnailUrl || '',
      sourceUrl: params.sourceUrl,
      container,
      fileSizeBytes: size,
      directStreamUrl: params.streamUrl,
      videoStreams,
      audioStreams,
    },
    { sourceUrl: params.sourceUrl, isLocalUpload: false }
  );
}

/**
 * Resolves any supported platform or direct video/audio URL natively on Android APK
 * via MuxaroMedia Java plugin (zero browser CORS limits) under a crisp 5.8s race budget.
 */
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function probeApkMediaUrl(rawUrl: string): Promise<MediaManifest> {
  const plugin = getApkMediaPlugin();
  if (!plugin) {
    throw new Error('Native Android media plugin is unavailable.');
  }

  const classified = classifyMediaSourceUrl(rawUrl);
  if (classified.kind === 'invalid_or_restricted') {
    throw new Error(classified.blockedReason || 'Invalid or restricted URL.');
  }

  const normalizedUrl = classified.normalizedUrl;

  // 1. YouTube (youtube.com / youtu.be / shorts) — parallel InnerTube up to 8K in <5.5s
  if (classified.kind === 'youtube') {
    const raw = await withTimeout(plugin.probeYouTube({ url: normalizedUrl }), 5800, 'YouTube probe');
    return normalizeManifest(raw, { sourceUrl: normalizedUrl, isLocalUpload: false });
  }

  // 2. Direct Media (.mp4 / .webm / .mkv / .mp3 / CDN links)
  if (classified.kind === 'direct_media') {
    const head = await withTimeout(plugin.probeHead({ url: normalizedUrl }), 4000, 'Media HEAD').catch(() => ({
      ok: true,
      status: 200,
      contentType: 'video/mp4',
      contentLength: 0,
      finalUrl: normalizedUrl,
    }));
    if (!head.ok && !head.contentType) {
      throw new Error(`Media link returned HTTP ${head.status || 'error'}.`);
    }
    const ext = normalizedUrl.split('?')[0].split('.').pop()?.toLowerCase() || 'mp4';
    const rawTitle = decodeURIComponent(normalizedUrl.split('?')[0].split('/').pop() || 'MUXARO Media').replace(/\.[^.]+$/, '');
    return buildSingleStreamManifest({
      idPrefix: 'direct',
      platform: 'direct',
      sourceUrl: normalizedUrl,
      streamUrl: head.finalUrl || normalizedUrl,
      title: rawTitle || 'Direct Media',
      contentLength: head.contentLength,
      container: ext,
      mimeType: head.contentType || 'video/mp4',
    });
  }

  const host = classified.host;

  // 3. TikTok — race TikWM HD JSON and HTML __UNIVERSAL_DATA_FOR_REHYDRATION__ in parallel
  if (host.includes('tiktok.com')) {
    try {
      return await withTimeout(
        Promise.any([
          (async () => {
            const apiRes = await plugin.fetchUrlText({
              url: `https://www.tikwm.com/api/?url=${encodeURIComponent(normalizedUrl)}&hd=1`,
              accept: 'application/json',
            });
            const data = JSON.parse(apiRes.body || '{}')?.data;
            let playUrl = data?.hdplay || data?.play || data?.wmplay;
            if (playUrl && playUrl.startsWith('/')) playUrl = `https://www.tikwm.com${playUrl}`;
            if (!playUrl || !/^https?:\/\//i.test(playUrl)) throw new Error('TikWM empty');
            return buildSingleStreamManifest({
              idPrefix: 'tiktok',
              platform: 'tiktok',
              sourceUrl: normalizedUrl,
              streamUrl: playUrl,
              title: data.title || 'TikTok Video',
              author: data.author?.nickname || data.author?.unique_id || 'TikTok Creator',
              thumbnailUrl: data.cover || data.origin_cover,
              durationSeconds: Number(data.duration || 0),
              contentLength: Number(data.hd_size || data.size || 0),
              container: 'mp4',
            });
          })(),
          (async () => {
            const htmlRes = await plugin.fetchUrlText({
              url: normalizedUrl,
              accept: 'text/html,application/xhtml+xml,*/*',
            });
            const html = htmlRes.body || '';
            const m = html.match(/"(?:playAddr|downloadAddr)"\s*:\s*"([^"]+)"/i);
            const stream = m?.[1] ? decodeHtmlEntities(m[1]) : '';
            if (!stream || !/^https?:\/\//i.test(stream)) throw new Error('TikTok HTML empty');
            const title = extractMeta(html, ['og:title']) || 'TikTok Video';
            const thumb = extractMeta(html, ['og:image']);
            return buildSingleStreamManifest({
              idPrefix: 'tiktok',
              platform: 'tiktok',
              sourceUrl: normalizedUrl,
              streamUrl: stream,
              title,
              author: 'TikTok Creator',
              thumbnailUrl: thumb,
              container: 'mp4',
            });
          })(),
        ]),
        5200,
        'TikTok probe'
      );
    } catch {}
  }

  // 4. Twitter / X — race Syndicate CDN, FxTwitter, and VxTwitter in parallel with multi-quality MP4 streams
  if (host.includes('x.com') || host.includes('twitter.com')) {
    const m = normalizedUrl.match(/\/(?:i\/)?status\/(\d+)/i);
    if (m?.[1]) {
      const tweetId = m[1];
      const token = ((Number(tweetId) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
      try {
        return await withTimeout(
          Promise.any([
            (async () => {
              const syn = await plugin.fetchUrlText({
                url: `https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&lang=en&token=${token}`,
                accept: 'application/json',
              });
              const data = JSON.parse(syn.body || '{}');
              const variants = data?.video?.variants || data?.mediaDetails?.[0]?.video_info?.variants || [];
              const mp4s = variants
                .filter((v: any) => (v.content_type === 'video/mp4' || String(v.src || v.url || '').includes('.mp4')) && (v.src || v.url))
                .sort((a: any, b: any) => Number(b.bitrate || 0) - Number(a.bitrate || 0));
              if (mp4s.length === 0) throw new Error('Syndicate empty');
              const topUrl = mp4s[0].src || mp4s[0].url;
              const dims = topUrl.match(/\/(\d{3,4})x(\d{3,4})\//i);
              const w = dims ? Number(dims[1]) : 1280;
              const h = dims ? Number(dims[2]) : 720;
              const manifest = buildSingleStreamManifest({
                idPrefix: 'twitter',
                platform: 'twitter',
                sourceUrl: normalizedUrl,
                streamUrl: topUrl,
                title: data.text?.slice(0, 80) || 'X / Twitter Video',
                author: data.user?.name || 'X User',
                thumbnailUrl: data.video?.poster || data.mediaDetails?.[0]?.media_url_https,
                width: w,
                height: h,
                container: 'mp4',
              });
              return manifest;
            })(),
            (async () => {
              const fx = await plugin.fetchUrlText({
                url: `https://api.fxtwitter.com/status/${tweetId}`,
                accept: 'application/json',
              });
              const tw = JSON.parse(fx.body || '{}')?.tweet;
              const vid = tw?.media?.videos?.[0] || tw?.video;
              if (!vid?.url) throw new Error('FxTwitter empty');
              return buildSingleStreamManifest({
                idPrefix: 'twitter',
                platform: 'twitter',
                sourceUrl: normalizedUrl,
                streamUrl: vid.url,
                title: tw.text?.slice(0, 80) || 'X / Twitter Video',
                author: tw.author?.name || tw.author?.screen_name || 'X User',
                thumbnailUrl: vid.thumbnail_url || vid.poster,
                durationSeconds: Number(vid.duration || 0),
                width: Number(vid.width || 1280),
                height: Number(vid.height || 720),
                container: 'mp4',
              });
            })(),
            (async () => {
              const vx = await plugin.fetchUrlText({
                url: `https://api.vxtwitter.com/Twitter/status/${tweetId}`,
                accept: 'application/json',
              });
              const d = JSON.parse(vx.body || '{}');
              const med = d?.media_extended?.find((x: any) => x?.url && (x.type === 'video' || x.type === 'gif' || String(x.url).includes('.mp4')));
              const vUrl = med?.url || d?.mediaURLs?.find((u: string) => u.includes('.mp4'));
              if (!vUrl) throw new Error('VxTwitter empty');
              return buildSingleStreamManifest({
                idPrefix: 'twitter',
                platform: 'twitter',
                sourceUrl: normalizedUrl,
                streamUrl: vUrl,
                title: d?.text?.slice(0, 80) || 'X / Twitter Video',
                author: d?.user_name || 'X User',
                thumbnailUrl: med?.thumbnail_url,
                width: Number(med?.size?.width || 1280),
                height: Number(med?.size?.height || 720),
                container: 'mp4',
              });
            })(),
          ]),
          5200,
          'X / Twitter probe'
        );
      } catch {}
    }
  }

  // 5. Snapchat (Spotlight, Stories, t.snapchat.com)
  if (host.includes('snapchat.com')) {
    try {
      const iphoneUa =
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1';
      return await withTimeout(
        Promise.any([iphoneUa, 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'].map(async (ua) => {
          const pageRes = await plugin.fetchUrlText({
            url: normalizedUrl,
            userAgent: ua,
            accept: 'text/html,application/xhtml+xml,*/*',
          });
          const html = pageRes.body || '';
          const candidates = [
            extractMeta(html, ['og:video:secure_url', 'og:video:url', 'og:video']),
            ...Array.from(html.matchAll(/"(?:mediaUrl|contentUrl|videoUrl)"\s*:\s*"(https?:[^"]+)"/gi)).map((mm) =>
              decodeHtmlEntities(mm[1])
            ),
            ...Array.from(html.matchAll(/(https:\/\/[^"'\s<>\\]*sc-cdn\.net\/[^"'\s<>\\]+\.mp4[^"'\s<>\\]*)/gi)).map((mm) =>
              decodeHtmlEntities(mm[1])
            ),
            ...Array.from(html.matchAll(/<video[^>]+src=["']([^"']+)["']/gi)).map((mm) => decodeHtmlEntities(mm[1])),
          ].filter(
            (u): u is string =>
              Boolean(u && /^https?:\/\//i.test(u) && !/\.(js|css|svg|png|jpe?g|webp)(\?|$)/i.test(u))
          );
          if (candidates.length === 0) throw new Error('Snapchat stream missing');
          const best = candidates.find((u) => /\.mp4/i.test(u)) || candidates[0];
          const title = extractMeta(html, ['og:title', 'twitter:title']) || 'Snapchat Spotlight Video';
          const thumb = extractMeta(html, ['og:image:secure_url', 'og:image']);
          return buildSingleStreamManifest({
            idPrefix: 'snapchat',
            platform: 'other',
            sourceUrl: normalizedUrl,
            streamUrl: best,
            title: title.replace(/\s*\|\s*Snapchat.*$/i, '').trim() || 'Snapchat Video',
            author: 'Snapchat',
            thumbnailUrl: thumb,
            width: 1080,
            height: 1920,
            container: 'mp4',
          });
        })),
        5200,
        'Snapchat probe'
      );
    } catch {}
  }

  // 6. Reddit via post .json (+ companion audio track!)
  if (host.includes('reddit.com') || host.includes('redd.it')) {
    try {
      const cleanPath = normalizedUrl.split('?')[0].replace(/\/$/, '').replace('redd.it/', 'reddit.com/comments/');
      const jRes = await withTimeout(
        plugin.fetchUrlText({ url: `${cleanPath}.json?raw_json=1`, accept: 'application/json' }),
        4800,
        'Reddit probe'
      );
      const parsed = JSON.parse(jRes.body || '[]');
      const post = parsed?.[0]?.data?.children?.[0]?.data;
      const rv = post?.secure_media?.reddit_video || post?.media?.reddit_video;
      const fallbackUrl = rv?.fallback_url ? String(rv.fallback_url).replace(/&amp;/g, '&') : '';
      if (fallbackUrl) {
        const manifest = buildSingleStreamManifest({
          idPrefix: 'reddit',
          platform: 'reddit',
          sourceUrl: normalizedUrl,
          streamUrl: fallbackUrl,
          title: post?.title || 'Reddit Video',
          author: post?.author || 'Reddit',
          thumbnailUrl: post?.thumbnail?.startsWith('http') ? post.thumbnail : undefined,
          durationSeconds: Number(rv.duration || 0),
          width: Number(rv.width || 1280),
          height: Number(rv.height || 720),
          container: 'mp4',
        });
        const baseMatch = fallbackUrl.match(/^(https?:\/\/v\.redd\.it\/[a-zA-Z0-9_-]+)/i);
        if (baseMatch && manifest.videoStreams?.[0]) {
          manifest.videoStreams[0].notes = 'adaptive';
          const base = baseMatch[1];
          try {
            const matchedAudioUrl = await withTimeout(
              Promise.any(
                [`${base}/DASH_AUDIO_128.mp4`, `${base}/CMAF_AUDIO_128.mp4`, `${base}/DASH_audio.mp4`].map(async (au) => {
                  const pr = await plugin.probeHead({ url: au });
                  if (!pr.ok) throw new Error('missing');
                  return pr.finalUrl || au;
                })
              ),
              1800,
              'Reddit audio probe'
            );
            manifest.audioStreams = [
              {
                streamIndex: 1,
                streamType: 'audio',
                codec: 'aac',
                bitrateKbps: 128,
                formatId: 'reddit_audio_128',
                sampleRateHz: 48000,
                channels: 2,
                channelLayout: 'stereo',
                estimatedSizeBytes: 0,
                sizeIsEstimate: true,
                recommended: true,
                isNativeLossless: false,
                isStreamCopyCandidate: true,
                transcodeRequired: false,
                notes: 'm4a',
                url: matchedAudioUrl,
              },
            ];
          } catch {}
        }
        return manifest;
      }
    } catch {}
  }

  // 7. Vimeo via player config JSON
  if (host.includes('vimeo.com')) {
    const vm = normalizedUrl.match(/vimeo\.com\/(?:.*\/)?(\d+)/);
    if (vm?.[1]) {
      try {
        const cfg = await withTimeout(
          plugin.fetchUrlText({
            url: `https://player.vimeo.com/video/${vm[1]}/config`,
            referer: 'https://vimeo.com/',
          }),
          4800,
          'Vimeo probe'
        );
        const j = JSON.parse(cfg.body || '{}');
        const files = (j?.request?.files?.progressive || []).sort(
          (a: any, b: any) => Number(b.height || 0) - Number(a.height || 0)
        );
        if (files[0]?.url) {
          return buildSingleStreamManifest({
            idPrefix: 'vimeo',
            platform: 'vimeo',
            sourceUrl: normalizedUrl,
            streamUrl: files[0].url,
            title: j?.video?.title || 'Vimeo Video',
            author: j?.video?.owner?.name || 'Vimeo',
            thumbnailUrl: j?.video?.thumbs?.['1280'] || j?.video?.thumbs?.base,
            durationSeconds: Number(j?.video?.duration || 0),
            width: Number(files[0].width || 1920),
            height: Number(files[0].height || 1080),
            container: 'mp4',
          });
        }
      } catch {}
    }
  }

  // 8. Dailymotion via public player metadata API
  if (host.includes('dailymotion.com') || host.includes('dai.ly')) {
    const dm = normalizedUrl.match(/(?:dailymotion\.com\/(?:video|embed\/video)\/|dai\.ly\/)([a-zA-Z0-9]+)/i);
    if (dm?.[1]) {
      try {
        const cfg = await withTimeout(
          plugin.fetchUrlText({
            url: `https://www.dailymotion.com/player/metadata/video/${dm[1]}`,
            accept: 'application/json',
          }),
          4800,
          'Dailymotion probe'
        );
        const j = JSON.parse(cfg.body || '{}');
        const q = j?.qualities || {};
        const flatQualities = Object.values(q).flat() as Array<{ url?: string }>;
        const bestUrl = q?.auto?.[0]?.url || flatQualities.find((item) => item?.url)?.url;
        if (bestUrl) {
          return buildSingleStreamManifest({
            idPrefix: 'dailymotion',
            platform: 'other',
            sourceUrl: normalizedUrl,
            streamUrl: bestUrl,
            title: j?.title || 'Dailymotion Video',
            author: j?.owner?.screenname || 'Dailymotion',
            thumbnailUrl: j?.posters?.['720'] || j?.posters?.['480'],
            durationSeconds: Number(j?.duration || 0),
            width: 1920,
            height: 1080,
            container: 'mp4',
          });
        }
      } catch {}
    }
  }

  // 9. Instagram — race captioned embed endpoints + main page metadata in parallel
  if (host.includes('instagram.com')) {
    const sc = normalizedUrl.match(/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i)?.[1];
    const igUrls = [
      ...(sc ? [`https://www.instagram.com/reel/${sc}/embed/captioned/`, `https://www.instagram.com/p/${sc}/embed/captioned/`] : []),
      normalizedUrl,
    ];
    try {
      return await withTimeout(
        Promise.any(
          igUrls.map(async (u) => {
            const res = await plugin.fetchUrlText({
              url: u,
              userAgent: u.includes('embed')
                ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36'
                : 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
              accept: 'text/html,application/xhtml+xml,*/*',
            });
            const html = res.body || '';
            const vid =
              extractMeta(html, ['og:video:secure_url', 'og:video:url', 'og:video']) ||
              html.match(/<video[^>]+src=["']([^"']+)["']/i)?.[1] ||
              html.match(/"video_url"\s*:\s*"(https?:[^"]+)"/i)?.[1];
            const clean = vid ? decodeHtmlEntities(vid) : '';
            if (!clean || !/^https?:\/\//i.test(clean)) throw new Error('IG video missing');
            return buildSingleStreamManifest({
              idPrefix: 'instagram',
              platform: 'instagram',
              sourceUrl: normalizedUrl,
              streamUrl: clean,
              title: extractMeta(html, ['og:title', 'twitter:title']) || 'Instagram Video',
              author: 'Instagram',
              thumbnailUrl: extractMeta(html, ['og:image:secure_url', 'og:image']),
              width: 1080,
              height: 1920,
              container: 'mp4',
            });
          })
        ),
        5200,
        'Instagram probe'
      );
    } catch {}
  }

  // 10. Generic Social HTML fallback (Facebook, Pinterest, Threads, Bluesky, etc.)
  const pageRes = await withTimeout(
    plugin.fetchUrlText({
      url: normalizedUrl,
      userAgent: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
      accept: 'text/html,application/xhtml+xml,*/*',
    }),
    4800,
    'Social HTML probe'
  );
  const html = pageRes.body || '';
  const videoCandidates = [
    extractMeta(html, ['og:video:secure_url', 'og:video:url', 'og:video', 'twitter:player:stream']),
    ...Array.from(html.matchAll(/"(?:browser_native_hd_url|playable_url_quality_hd|contentUrl|hd_src)"\s*:\s*"(https?:[^"]+)"/gi)).map((m) =>
      decodeHtmlEntities(m[1])
    ),
    ...Array.from(html.matchAll(/<video[^>]+src=["']([^"']+)["']/gi)).map((m) => decodeHtmlEntities(m[1])),
    ...Array.from(html.matchAll(/(https:\/\/[^"'\s<>\\]+\.mp4[^"'\s<>\\]*)/gi)).map((m) =>
      decodeHtmlEntities(m[1])
    ),
  ].filter((u): u is string => Boolean(u && /^https?:\/\//i.test(u) && !u.includes('.js') && !u.includes('.css')));

  if (videoCandidates.length > 0) {
    const bestUrl = videoCandidates[0];
    const ogTitle = extractMeta(html, ['og:title', 'twitter:title']) || `${classified.platformLabel} Video`;
    const ogThumb = extractMeta(html, ['og:image:secure_url', 'og:image']);
    return buildSingleStreamManifest({
      idPrefix: classified.platformLabel.toLowerCase().replace(/[^a-z]/g, '') || 'media',
      platform: classified.platformLabel.toLowerCase(),
      sourceUrl: normalizedUrl,
      streamUrl: bestUrl,
      title: ogTitle,
      author: classified.platformLabel,
      thumbnailUrl: ogThumb,
      container: 'mp4',
      mimeType: 'video/mp4',
    });
  }

  throw new Error(
    `Could not find a downloadable public video stream on ${classified.platformLabel}. The post may be private, login-protected, or region-locked.`
  );
}

/**
 * Downloads resolved video/audio (auto-muxing paired tracks natively on Android) into Downloads/MUXARO.
 */
export async function downloadApkMediaToDevice(params: {
  videoUrl: string;
  audioUrl?: string;
  userAgent?: string;
  sourceUrl?: string;
  filename: string;
  mimeType: string;
  onProgress?: (pct: number, status: string, message: string) => void;
}): Promise<{ savedPath: string; savedUri: string; filename: string; sizeBytes: number; mimeType: string }> {
  const plugin = getApkMediaPlugin();
  if (!plugin) {
    throw new Error('Native Android download engine is unavailable.');
  }

  const jobId = `apk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  let listenerHandle: { remove: () => Promise<void> } | null = null;
  if (plugin.addListener && params.onProgress) {
    listenerHandle = await plugin.addListener('muxaroMediaProgress', (ev) => {
      if (ev.jobId === jobId) {
        params.onProgress?.(ev.percent, ev.status, ev.message);
      }
    });
  }

  try {
    const res = await plugin.downloadMedia({
      jobId,
      videoUrl: params.videoUrl,
      audioUrl: params.audioUrl,
      userAgent: params.userAgent,
      sourceUrl: params.sourceUrl,
      filename: params.filename,
      mimeType: params.mimeType,
    });
    return {
      savedPath: res.savedPath,
      savedUri: res.savedUri,
      filename: res.filename,
      sizeBytes: res.sizeBytes,
      mimeType: res.mimeType,
    };
  } finally {
    if (listenerHandle) {
      await listenerHandle.remove().catch(() => {});
    }
  }
}

export async function openApkSavedMedia(uri: string, mimeType = 'video/mp4'): Promise<void> {
  const plugin = getApkMediaPlugin();
  if (!plugin) return;
  await plugin.openSavedMedia({ uri, mimeType });
}
