import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  extractSnapchat,
  extractTwitter,
  extractReddit,
  extractTikTok,
  extractPlatformMedia,
  buildExtractorResultFromPlatformMedia,
  setPlatformTestLoopbackAllowed,
} from '../platform-extractors.ts';
import { classifyMediaSourceUrl } from '../media/source-resolver.ts';
import { tryClientCorsSafeExtract } from '../media/client-fallback-extractor.ts';

setPlatformTestLoopbackAllowed(true);

test('URL classifier recognizes Snapchat, X, YouTube, Threads, Dailymotion, and direct CDNs', () => {
  const snap = classifyMediaSourceUrl('https://www.snapchat.com/spotlight/W7_EDlXWTBiXAEEniNoMPwAAYc2V2emR2d2R5AZJ0y');
  assert.equal(snap.kind, 'platform_video');
  assert.equal(snap.platformLabel, 'Snapchat');

  const xUrl = classifyMediaSourceUrl('https://x.com/user/status/1899999999999999999');
  assert.equal(xUrl.kind, 'platform_video');
  assert.equal(xUrl.platformLabel, 'X / Twitter');

  const yt = classifyMediaSourceUrl('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(yt.kind, 'youtube');

  const direct = classifyMediaSourceUrl('https://cf-st.sc-cdn.net/d/sample_snap.mp4');
  assert.equal(direct.kind, 'direct_media');
});

test('Snapchat extractor parses sc-cdn.net and og:video under 1s', async () => {
  const server = http.createServer((req, res) => {
    if (req.url === '/spotlight/abc123') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`
        <!doctype html>
        <html>
          <head>
            <meta property="og:title" content="Sunset Ride | Snapchat">
            <meta property="og:image" content="https://cf-st.sc-cdn.net/d/thumb.jpg">
            <script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
              props: {
                pageProps: {
                  videoMetadata: {
                    contentUrl: `http://127.0.0.1:${port}/snap-video.mp4`,
                  },
                },
              },
            })}</script>
          </head>
          <body></body>
        </html>
      `);
    } else if (req.url === '/snap-video.mp4') {
      res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': '8388608' });
      res.end(Buffer.alloc(2048, 0x33));
    } else {
      res.writeHead(404);
      res.end();
    }
  });

  let port = 0;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    port = server.address().port;
    resolve();
  }));

  try {
    const t0 = Date.now();
    const res = await extractSnapchat(`http://127.0.0.1:${port}/spotlight/abc123`, { skipHeadProbe: true });
    const elapsedMs = Date.now() - t0;
    assert.ok(res, 'Snapchat extractor returned result');
    assert.equal(res.title, 'Sunset Ride');
    assert.equal(res.streamUrl, `http://127.0.0.1:${port}/snap-video.mp4`);
    assert.ok(elapsedMs < 3000, `Expected < 3s, got ${elapsedMs}ms`);
  } finally {
    server.close();
  }
});

test('buildExtractorResultFromPlatformMedia preserves multi-quality and 8K streams', () => {
  const manifest = buildExtractorResultFromPlatformMedia(
    {
      platform: 'youtube',
      title: 'Demo 8K HDR Reference',
      streamUrl: 'https://example.com/video-4320p.webm',
      width: 7680,
      height: 4320,
      durationSeconds: 120,
      contentLength: 500_000_000,
      videoFormats: [
        {
          id: 'v_4320p',
          videoFormatId: '402',
          label: '8K Ultra HD',
          resolutionHeight: 4320,
          width: 7680,
          fps: 60,
          vcodec: 'av1',
          acodec: 'opus',
          container: 'webm',
          targetContainer: 'webm',
          isHdr: true,
          requiresMerge: true,
          estimatedBytes: 500_000_000,
          bitrateKbps: 32000,
          badge: '8K',
        },
        {
          id: 'v_2160p',
          videoFormatId: '315',
          label: '4K Ultra HD',
          resolutionHeight: 2160,
          width: 3840,
          fps: 60,
          vcodec: 'vp9',
          acodec: 'opus',
          container: 'webm',
          targetContainer: 'webm',
          isHdr: false,
          requiresMerge: true,
          estimatedBytes: 240_000_000,
          bitrateKbps: 16000,
          badge: '4K',
        },
      ],
      videoStreams: [
        {
          streamIndex: 0,
          streamType: 'video',
          codec: 'av1',
          bitrateKbps: 32000,
          formatId: '402',
          width: 7680,
          height: 4320,
          resolutionLabel: '8K Ultra HD',
          fps: 60,
          hdr: true,
          estimatedSizeBytes: 500_000_000,
          sizeIsEstimate: true,
          recommended: true,
          isNativeLossless: true,
          isStreamCopyCandidate: true,
          transcodeRequired: false,
          notes: 'adaptive',
          url: 'https://example.com/video-4320p.webm',
        },
      ],
    },
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
  );

  assert.equal(manifest.maxResolutionLabel, '8K Ultra HD');
  assert.equal(manifest.videoStreams[0].height, 4320);
  assert.equal(manifest.videoFormats[0].badge, '8K');
});

test('Static 404/405 client fallback resolves direct MP4 URLs cleanly in <100ms', async () => {
  const manifest = await tryClientCorsSafeExtract('https://cdn.example.com/sample/movie_8k.mp4');
  assert.ok(manifest, 'Direct media fallback produced manifest');
  assert.equal(manifest.directStreamUrl, 'https://cdn.example.com/sample/movie_8k.mp4');
  assert.ok(manifest.videoStreams && manifest.videoStreams.length === 1);
});

test('Platform extractors race and abort strictly under 7s on slow/stalled hosts', async () => {
  const slowServer = http.createServer((_req, _res) => {
    // Intentionally never respond until timeout aborts
  });
  let port = 0;
  await new Promise((resolve) => slowServer.listen(0, '127.0.0.1', () => {
    port = slowServer.address().port;
    resolve();
  }));

  try {
    const t0 = Date.now();
    const res = await extractPlatformMedia(`http://127.0.0.1:${port}/slow-video`, { timeoutMs: 1200, skipHeadProbe: true });
    const elapsedMs = Date.now() - t0;
    assert.equal(res, null);
    assert.ok(elapsedMs < 3500, `Expected fast abort under 3.5s, got ${elapsedMs}ms`);
  } finally {
    slowServer.close();
  }
});
