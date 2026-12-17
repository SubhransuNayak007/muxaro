import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'node:child_process';
import { validateMediaUrl } from '@/lib/security-validator';
import { assertSafePublicUrl, ssrfSafeNodeRequest, startNodeSsrfStreamRelay } from '@/lib/ai/server/ssrf-guard';
import { checkTrialRateLimit } from '@/lib/ai/server/provider-adapters';
import { getSiteUrl } from '@/lib/seo';
import {
  isYouTubeMediaUrl,
  resolveFfmpegBinary,
  resolveUpstreamUserAgent,
  sanitizeDownloadFilename,
} from '@/lib/media/upstream-headers';

export const runtime = 'nodejs';
export const maxDuration = 60;

type MuxContainer = 'mp4' | 'webm' | 'mkv';
let activeMuxProcesses = 0;
const MAX_CONCURRENT_MUX = 4;

function resolveMuxCorsOrigin(req?: NextRequest): string | null {
  const origin = req?.headers.get('origin');
  if (!origin) return null;
  const siteOrigin = new URL(getSiteUrl()).origin;
  if (origin === siteOrigin || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
    return origin;
  }
  return null;
}

function withMuxHeaders(extra?: Record<string, string>, req?: NextRequest): Record<string, string> {
  const origin = resolveMuxCorsOrigin(req);
  return {
    ...(origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}),
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(extra || {}),
  };
}

async function resolveSafeRedirectsForFfmpeg(rawUrl: string): Promise<string> {
  try {
    const { response: head, finalUrl } = await ssrfSafeNodeRequest(rawUrl, {
      method: 'HEAD',
      headers: { 'User-Agent': resolveUpstreamUserAgent(rawUrl) },
      timeoutMs: 4500,
      maxRedirects: 4,
    });
    await head.body?.cancel().catch(() => {});
    return finalUrl;
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : 'Unable to verify upstream media URL.');
  }
}

function normalizeContainer(raw: string | null): MuxContainer {
  const lower = (raw || '').trim().toLowerCase();
  if (lower === 'webm') return 'webm';
  if (lower === 'mkv' || lower === 'matroska') return 'mkv';
  return 'mp4';
}

function mimeForContainer(ext: MuxContainer): string {
  if (ext === 'webm') return 'video/webm';
  if (ext === 'mkv') return 'video/x-matroska';
  return 'video/mp4';
}

function isAudioWebmOrOpus(url: string, codecHint?: string | null): boolean {
  const combined = `${codecHint || ''} ${url}`.toLowerCase();
  if (/m4a|mp4a|aac|mime=audio(?:%2f|\/)mp4/.test(combined)) return false;
  return /opus|vorbis|mime=audio(?:%2f|\/)webm|\.webm(?:\?|$)/.test(combined);
}

function isVideoWebm(url: string, codecHint?: string | null): boolean {
  const combined = `${codecHint || ''} ${url}`.toLowerCase();
  return /vp8|vp9|vp09|mime=video(?:%2f|\/)webm|\.webm(?:\?|$)/.test(combined);
}

function isAudioM4aOrAac(url: string, codecHint?: string | null): boolean {
  const combined = `${codecHint || ''} ${url}`.toLowerCase();
  return /mp4a|aac|m4a|mime=audio(?:%2f|\/)mp4|\.m4a(?:\?|$)/.test(combined);
}

async function validateAndCheckSafeMediaUrl(rawUrl: string): Promise<string> {
  const check = validateMediaUrl(rawUrl);
  if (!check.valid || !/^https?:\/\//i.test(check.normalizedUrl)) {
    throw new Error('INVALID_MEDIA_URL');
  }
  await assertSafePublicUrl(check.normalizedUrl);
  return check.normalizedUrl;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: withMuxHeaders() });
}

export async function HEAD(req: NextRequest) {
  const ffmpegBin = resolveFfmpegBinary();
  if (!ffmpegBin) {
    return NextResponse.json(
      { ok: false, error: 'NATIVE_FFMPEG_UNAVAILABLE', fallback: 'browser' },
      { status: 501, headers: withMuxHeaders() }
    );
  }

  const vRaw = req.nextUrl.searchParams.get('v')?.trim() || '';
  const aRaw = req.nextUrl.searchParams.get('a')?.trim() || '';
  if (!vRaw) {
    return NextResponse.json({ ok: false, error: 'Missing v URL' }, { status: 400, headers: withMuxHeaders() });
  }

  try {
    await validateAndCheckSafeMediaUrl(vRaw);
    if (aRaw) await validateAndCheckSafeMediaUrl(aRaw);
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Blocked upstream URL' },
      { status: 400, headers: withMuxHeaders() }
    );
  }

  const ext = normalizeContainer(req.nextUrl.searchParams.get('ext'));
  const filename = sanitizeDownloadFilename(
    req.nextUrl.searchParams.get('filename') || `muxaro-4k.${ext}`,
    `muxaro-4k.${ext}`
  );

  return new NextResponse(null, {
    status: 200,
    headers: withMuxHeaders({
      'Content-Type': mimeForContainer(ext),
      'Content-Disposition': `attachment; filename="${filename}"`,
      'X-Muxaro-Engine': 'native-ffmpeg-stream',
    }),
  });
}

export async function GET(req: NextRequest) {
  const ffmpegBin = resolveFfmpegBinary();
  if (!ffmpegBin) {
    return NextResponse.json(
      { ok: false, error: 'NATIVE_FFMPEG_UNAVAILABLE', fallback: 'browser' },
      { status: 501, headers: withMuxHeaders() }
    );
  }

  const vRaw = req.nextUrl.searchParams.get('v')?.trim() || '';
  const aRaw = req.nextUrl.searchParams.get('a')?.trim() || '';
  if (!vRaw) {
    return NextResponse.json(
      { ok: false, error: 'Missing required video stream parameter (v).' },
      { status: 400, headers: withMuxHeaders() }
    );
  }

  const clientIp = req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || 'anonymous';
  const rl = checkTrialRateLimit(`media-mux:${clientIp}`, 30);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: `Mux rate limit exceeded. Retry in ${rl.resetAfterSec}s.` },
      { status: 429, headers: withMuxHeaders({ 'Retry-After': String(rl.resetAfterSec) }, req) }
    );
  }
  if (activeMuxProcesses >= MAX_CONCURRENT_MUX) {
    return NextResponse.json(
      { ok: false, error: 'Mux worker capacity reached; try again shortly.' },
      { status: 503, headers: withMuxHeaders(undefined, req) }
    );
  }

  let vUrl: string;
  let aUrl = '';
  try {
    const vCheck = validateMediaUrl(vRaw);
    if (!vCheck.valid) throw new Error('Invalid video stream URL.');
    vUrl = await resolveSafeRedirectsForFfmpeg(vCheck.normalizedUrl);
    if (aRaw) {
      const aCheck = validateMediaUrl(aRaw);
      if (!aCheck.valid) throw new Error('Invalid audio stream URL.');
      aUrl = await resolveSafeRedirectsForFfmpeg(aCheck.normalizedUrl);
    }
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Invalid or unsafe upstream media URL.' },
      { status: 400, headers: withMuxHeaders(undefined, req) }
    );
  }

  const requestedExt = normalizeContainer(req.nextUrl.searchParams.get('ext'));
  const vcHint = req.nextUrl.searchParams.get('vc');
  const acHint = req.nextUrl.searchParams.get('ac');

  // Protect against incompatible WebM containers when video is H.264/AV1 without WebM audio
  let effectiveExt: MuxContainer = requestedExt;
  if (requestedExt === 'webm' && (!isVideoWebm(vUrl, vcHint) && !/av01|av1/i.test(`${vcHint || ''} ${vUrl}`))) {
    effectiveExt = 'mkv';
  }
  if (requestedExt === 'webm' && aUrl && isAudioM4aOrAac(aUrl, acHint)) {
    effectiveExt = 'mkv';
  }

  const rawName = req.nextUrl.searchParams.get('filename') || `muxaro-video.${effectiveExt}`;
  const safeName = sanitizeDownloadFilename(
    rawName.replace(/\.(mp4|webm|mkv)$/i, '') + `.${effectiveExt}`,
    `muxaro-video.${effectiveExt}`
  );

  const buildRelayHeaders = (inputUrl: string): Record<string, string> => {
    const h: Record<string, string> = {
      'User-Agent': resolveUpstreamUserAgent(inputUrl),
    };
    if (isYouTubeMediaUrl(inputUrl)) {
      h.Referer = 'https://www.youtube.com/';
      h.Origin = 'https://www.youtube.com';
    }
    return h;
  };
  const relayTargets = [
    { url: vUrl, headers: buildRelayHeaders(vUrl) },
    ...(aUrl ? [{ url: aUrl, headers: buildRelayHeaders(aUrl) }] : []),
  ];
  const relay = await startNodeSsrfStreamRelay(relayTargets);

  const buildInputArgs = (relayInputUrl: string): string[] => [
    '-reconnect', '1',
    '-reconnect_streamed', '1',
    '-reconnect_delay_max', '4',
    '-i', relayInputUrl,
  ];

  // Cobalt zero-CPU remux strategy: copy video always (-c:v copy); only transcode audio to AAC
  // when outputting MP4 with WebM/Opus audio so playback never loses sound.
  const audioNeedsAacTranscode =
    Boolean(aUrl) && effectiveExt === 'mp4' && isAudioWebmOrOpus(aUrl, acHint);

  const codecArgs: string[] = ['-c:v', 'copy'];
  if (aUrl) {
    if (audioNeedsAacTranscode) {
      codecArgs.push('-c:a', 'aac', '-b:a', '192k');
    } else {
      codecArgs.push('-c:a', 'copy');
    }
  } else {
    codecArgs.push('-c:a', 'copy');
  }

  const formatArgs =
    effectiveExt === 'mp4'
      ? ['-f', 'mp4', '-movflags', 'frag_keyframe+empty_moov+default_base_moof']
      : effectiveExt === 'webm'
        ? ['-f', 'webm']
        : ['-f', 'matroska'];

  const ffmpegArgs = [
    '-nostdin',
    '-hide_banner',
    '-loglevel', 'error',
    '-protocol_whitelist', 'http,tcp',
    ...buildInputArgs(relay.inputUrls[0]),
    ...(relay.inputUrls[1] ? buildInputArgs(relay.inputUrls[1]) : []),
    ...(aUrl ? ['-map', '0:v:0', '-map', '1:a:0', '-shortest'] : ['-map', '0:v:0', '-map', '0:a?']),
    ...codecArgs,
    ...formatArgs,
    'pipe:1',
  ];

  activeMuxProcesses += 1;
  const child = spawn(ffmpegBin, ffmpegArgs, {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    shell: false,
  });

  let slotReleased = false;
  let relayClosed = false;
  const releaseSlot = () => {
    if (!slotReleased) {
      slotReleased = true;
      activeMuxProcesses = Math.max(0, activeMuxProcesses - 1);
    }
    if (!relayClosed) {
      relayClosed = true;
      void relay.close();
    }
  };
  let killed = false;
  const wallTimer = setTimeout(() => {
    terminateChild();
  }, 5 * 60 * 1000);
  const terminateChild = () => {
    clearTimeout(wallTimer);
    releaseSlot();
    if (killed) return;
    killed = true;
    try {
      child.kill('SIGKILL');
    } catch {}
  };
  child.once('close', () => {
    clearTimeout(wallTimer);
    releaseSlot();
  });
  child.once('error', () => {
    clearTimeout(wallTimer);
    releaseSlot();
  });

  if (req.signal.aborted) {
    terminateChild();
    return new NextResponse(null, { status: 499, headers: withMuxHeaders() });
  }
  req.signal.addEventListener('abort', terminateChild, { once: true });

  const stderrChunks: Buffer[] = [];
  child.stderr.on('data', (chunk: Buffer) => {
    if (stderrChunks.length < 32) stderrChunks.push(chunk);
  });

  // Wait for first output chunk or immediate failure before committing HTTP 200 headers
  let firstChunk: Buffer | null = null;
  try {
    firstChunk = await new Promise<Buffer | null>((resolve, reject) => {
      let settled = false;
      const done = (fn: () => void) => {
        if (settled) return;
        settled = true;
        fn();
      };

      const timeoutTimer = setTimeout(() => {
        done(() => reject(new Error('Upstream stream timed out before first packet')));
      }, 15000);

      const cleanupListeners = () => {
        clearTimeout(timeoutTimer);
        child.stdout.removeListener('data', onData);
        child.stdout.removeListener('end', onEnd);
        child.removeListener('error', onErr);
        child.removeListener('close', onClose);
      };

      const onData = (chunk: Buffer) => {
        child.stdout.pause();
        cleanupListeners();
        done(() => resolve(chunk));
      };
      const onEnd = () => {
        cleanupListeners();
        done(() => resolve(null));
      };
      const onErr = (err: Error) => {
        cleanupListeners();
        done(() => reject(err));
      };
      const onClose = (code: number | null) => {
        cleanupListeners();
        if (code && code !== 0) {
          const msg = Buffer.concat(stderrChunks).toString('utf8').trim() || `ffmpeg exited ${code}`;
          done(() => reject(new Error(msg)));
        } else {
          done(() => resolve(null));
        }
      };

      child.stdout.once('data', onData);
      child.stdout.once('end', onEnd);
      child.once('error', onErr);
      child.once('close', onClose);
    });
  } catch {
    terminateChild();
    req.signal.removeEventListener('abort', terminateChild);
    return NextResponse.json(
      { ok: false, error: 'Native FFmpeg muxing failed' },
      { status: 502, headers: withMuxHeaders(undefined, req) }
    );
  }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const safeClose = () => {
        if (closed) return;
        closed = true;
        req.signal.removeEventListener('abort', terminateChild);
        try {
          controller.close();
        } catch {}
      };
      const safeError = (err: unknown) => {
        if (closed) return;
        closed = true;
        req.signal.removeEventListener('abort', terminateChild);
        try {
          controller.error(err);
        } catch {}
      };

      if (firstChunk) {
        controller.enqueue(new Uint8Array(firstChunk));
      }

      child.stdout.on('data', (chunk: Buffer) => {
        if (closed) return;
        try {
          controller.enqueue(new Uint8Array(chunk));
        } catch {
          terminateChild();
          safeClose();
        }
      });
      child.stdout.on('end', () => {
        safeClose();
      });
      child.on('error', (err) => {
        safeError(err);
      });
      child.on('close', (code) => {
        if (code && code !== 0 && !killed && !closed) {
          const errText = Buffer.concat(stderrChunks).toString('utf8').trim();
          safeError(new Error(errText || `ffmpeg exited with code ${code}`));
        } else {
          safeClose();
        }
      });
      child.stdout.resume();
    },
    cancel() {
      terminateChild();
    },
  });

  return new NextResponse(stream, {
    status: 200,
    headers: withMuxHeaders({
      'Content-Type': mimeForContainer(effectiveExt),
      'Content-Disposition': `attachment; filename="${safeName}"`,
      'X-Muxaro-Engine': 'native-ffmpeg-stream',
    }),
  });
}
