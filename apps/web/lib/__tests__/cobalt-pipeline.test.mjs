import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveUpstreamUserAgent,
  resolveUpstreamRequestHeaders,
  sanitizeDownloadFilename,
  isYouTubeMediaUrl,
  resolveFfmpegBinary,
  resetFfmpegBinaryCacheForTests,
} from '../media/upstream-headers.ts';
import { normalizeManifest } from '../api-client.ts';

test('resolveUpstreamUserAgent matches InnerTube client tokens and defaults to desktop Chrome', () => {
  assert.match(
    resolveUpstreamUserAgent('https://rr1---sn-a5mlrnls.googlevideo.com/videoplayback?itag=299&c=IOS'),
    /com\.google\.ios\.youtube/
  );
  assert.match(
    resolveUpstreamUserAgent('https://rr1---sn-a5mlrnls.googlevideo.com/videoplayback?c=ANDROID_VR&itag=313'),
    /youtube\.vr\.oculus/
  );
  assert.match(
    resolveUpstreamUserAgent('https://rr1---sn-a5mlrnls.googlevideo.com/videoplayback?c=ANDROID&itag=137'),
    /com\.google\.android\.youtube/
  );
  assert.match(
    resolveUpstreamUserAgent('https://rr1---sn-a5mlrnls.googlevideo.com/videoplayback?c=TVHTML5&itag=313'),
    /SMART-TV/
  );
  assert.match(
    resolveUpstreamUserAgent('https://cdn.example.com/video.mp4'),
    /Chrome\//
  );
});

test('resolveUpstreamRequestHeaders only sends YouTube origin headers to YouTube hosts', () => {
  assert.equal(isYouTubeMediaUrl('https://rr3---sn.googlevideo.com/videoplayback'), true);
  assert.equal(isYouTubeMediaUrl('https://video.twimg.com/ext_tw_video/1/vid.mp4'), false);

  const ytHeaders = resolveUpstreamRequestHeaders('https://rr3---sn.googlevideo.com/videoplayback?c=IOS');
  assert.equal(ytHeaders.Origin, 'https://www.youtube.com');
  assert.equal(ytHeaders.Referer, 'https://www.youtube.com/');

  const xHeaders = resolveUpstreamRequestHeaders('https://video.twimg.com/ext_tw_video/1/vid.mp4');
  assert.equal(xHeaders.Origin, undefined);
  assert.equal(xHeaders.Referer, undefined);
});

test('sanitizeDownloadFilename neutralizes header injection and traversal chars', () => {
  assert.equal(sanitizeDownloadFilename('my:bad/file\r\nSet-Cookie: a=1.mp4'), 'my_bad_file_Set-Cookie_ a=1.mp4');
  assert.equal(sanitizeDownloadFilename('///', 'fallback.mp4'), '_');
  assert.equal(sanitizeDownloadFilename('', 'fallback.mp4'), 'fallback.mp4');
});

test('resolveFfmpegBinary reports unavailable on Vercel without FFMPEG_PATH', () => {
  const prevVercel = process.env.VERCEL;
  const prevPath = process.env.FFMPEG_PATH;
  try {
    process.env.VERCEL = '1';
    delete process.env.FFMPEG_PATH;
    resetFfmpegBinaryCacheForTests();
    assert.equal(resolveFfmpegBinary(), null);
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevPath === undefined) delete process.env.FFMPEG_PATH;
    else process.env.FFMPEG_PATH = prevPath;
    resetFfmpegBinaryCacheForTests();
  }
});

test('normalizeManifest preserves nativeMux and isServerless capabilities', () => {
  const manifest = normalizeManifest(
    {
      id: 'yt_4k_demo',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      title: '4K Test Video',
      capabilities: { nativeMux: true, isServerless: false },
      formats: [
        {
          formatId: '313',
          height: 2160,
          width: 3840,
          vcodec: 'vp09.00.51.08',
          fps: 60,
          url: 'https://rr1---sn.googlevideo.com/videoplayback?itag=313&c=ANDROID_VR',
        },
        {
          formatId: '140',
          acodec: 'mp4a.40.2',
          abr: 128,
          url: 'https://rr1---sn.googlevideo.com/videoplayback?itag=140&c=ANDROID_VR',
        },
      ],
    },
    { sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }
  );

  assert.equal(manifest.capabilities?.nativeMux, true);
  assert.equal(manifest.capabilities?.isServerless, false);
  assert.equal(manifest.videoStreams[0]?.height, 2160);
  assert.equal(manifest.audioStreams.length > 0, true);
});
