import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import { promises as fs } from 'node:fs';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { z } from 'zod';
import { resolveFfmpegBinary } from '@/lib/media/upstream-headers';

export const runtime = 'nodejs';
export const maxDuration = 300;

const MAX_LOCAL_BYTES = 1024 * 1024 * 1024; // 1 GiB loopback safety ceiling
const RESULT_TTL_MS = 5 * 60 * 1000;
const MAX_CONCURRENT_LOCAL_COMPRESS = 2;
let activeLocalCompressCount = 0;

interface StoredOutput {
  filePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
}

const g = globalThis as typeof globalThis & {
  __muxaroLocalCompressStore?: Map<string, StoredOutput>;
};
const resultStore: Map<string, StoredOutput> =
  g.__muxaroLocalCompressStore ?? (g.__muxaroLocalCompressStore = new Map());

async function sweepExpiredOutputs(): Promise<void> {
  const now = Date.now();
  for (const [token, entry] of resultStore.entries()) {
    if (now - entry.createdAt > RESULT_TTL_MS) {
      resultStore.delete(token);
      await fs.unlink(entry.filePath).catch(() => {});
    }
  }
}

function isLoopbackAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip === 'localhost';
}

function isLoopbackHostValue(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase();
  if (!host) return false;
  const hostNoPort = host.startsWith('[')
    ? host.replace(/]:\d+$/, ']').replace(/^\[|\]$/g, '')
    : host.replace(/:\d+$/, '');
  return hostNoPort === 'localhost' || hostNoPort === '127.0.0.1' || hostNoPort === '::1';
}

function isLoopbackHostRequest(req: NextRequest): boolean {
  // Never treat edge/CDN-proxied requests as local loopback even if Host is spoofed
  if (
    req.headers.get('cf-ray') ||
    req.headers.get('x-vercel-id') ||
    req.headers.get('x-vercel-forwarded-for') ||
    req.headers.get('forwarded')
  ) {
    return false;
  }

  for (const ipHeader of ['cf-connecting-ip', 'true-client-ip', 'fastly-client-ip', 'x-real-ip', 'x-forwarded-for']) {
    const val = req.headers.get(ipHeader);
    if (val) {
      const firstIp = val.split(',')[0]?.trim() || '';
      if (!isLoopbackAddress(firstIp)) {
        return false;
      }
    }
  }

  const forwardedHost = req.headers.get('x-forwarded-host');
  if (forwardedHost && !isLoopbackHostValue(forwardedHost)) {
    return false;
  }

  const hostHeader = req.headers.get('host');
  if (hostHeader && !isLoopbackHostValue(hostHeader)) {
    return false;
  }

  const urlHost = req.nextUrl.hostname;
  if (!isLoopbackHostValue(urlHost)) {
    return false;
  }

  // Also reject Sec-Fetch-Site: cross-site requests from external browser origins
  const secFetchSite = (req.headers.get('sec-fetch-site') || '').trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    return false;
  }

  return true;
}

const CompressQuerySchema = z.object({
  tool: z
    .enum(['compress', 'audio_encode', 'extract_audio', 'normalizer', 'aspect', 'crop_resize', 'speed_reverse', 'gif'])
    .default('compress'),
  targetSizeMb: z.coerce.number().min(1).max(2000).default(10),
  maxResolution: z.enum(['auto', '1080p', '720p', '480p']).default('auto'),
  muteVideo: z
    .union([z.literal('true'), z.literal('false'), z.literal('1'), z.literal('0')])
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  durationSec: z.coerce.number().min(0.2).max(86400).optional(),
  targetFormat: z.enum(['mp4', 'mp3', 'aac', 'flac', 'ogg', 'wav', 'm4a', 'gif', 'webp']).default('mp4'),
  bitrateKbps: z.coerce.number().min(32).max(320).default(192),
  targetLufs: z.coerce.number().min(-30).max(-5).default(-14),
  aspectRatio: z.enum(['9:16', '1:1', '4:5', '16:9']).default('9:16'),
  fillMode: z.enum(['blur', 'crop', 'pad']).default('blur'),
  speed: z.coerce.number().min(0.25).max(4).default(1),
  reverseVideo: z
    .union([z.literal('true'), z.literal('false'), z.literal('1'), z.literal('0')])
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  fps: z.coerce.number().min(5).max(24).default(12),
  width: z.coerce.number().min(120).max(1920).default(480),
  startTime: z.string().max(24).optional(),
  metaTitle: z.string().max(120).optional(),
  metaArtist: z.string().max(120).optional(),
  metaAlbum: z.string().max(120).optional(),
  metaComment: z.string().max(240).optional(),
  fileName: z.string().min(1).max(180).default('input.mp4'),
});

function sanitizeBaseName(raw: string): string {
  const stem = raw.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 80);
  return stem || 'compressed';
}

function parseOutTimeUs(line: string): number | null {
  const m = line.match(/^out_time_us=(\d+)/);
  if (m) return Number(m[1]) / 1_000_000;
  const ms = line.match(/^out_time_ms=(\d+)/);
  if (ms) return Number(ms[1]) / 1_000_000;
  return null;
}

function parseDurationSecondsFromStderr(chunk: string): number | null {
  const m = chunk.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/i);
  if (!m) return null;
  const dur = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  return Number.isFinite(dur) && dur > 0 ? dur : null;
}

export async function HEAD(req: NextRequest) {
  if (!isLoopbackHostRequest(req)) {
    return new NextResponse(null, { status: 403 });
  }
  const ffmpegBin = resolveFfmpegBinary();
  if (!ffmpegBin) {
    return new NextResponse(null, { status: 501 });
  }
  return new NextResponse(null, {
    status: 200,
    headers: { 'X-Local-Ffmpeg': 'available', 'Cache-Control': 'no-store' },
  });
}

export async function GET(req: NextRequest) {
  if (!isLoopbackHostRequest(req)) {
    return NextResponse.json({ ok: false, error: 'FORBIDDEN' }, { status: 403 });
  }
  const token = (req.nextUrl.searchParams.get('token') || '').trim();
  if (!token) {
    const ffmpegBin = resolveFfmpegBinary();
    return NextResponse.json(
      { ok: Boolean(ffmpegBin), available: Boolean(ffmpegBin) },
      { status: ffmpegBin ? 200 : 501, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const entry = resultStore.get(token);
  if (!entry) {
    return NextResponse.json({ ok: false, error: 'NOT_FOUND_OR_EXPIRED' }, { status: 404 });
  }
  resultStore.delete(token);

  try {
    const stat = await fs.stat(entry.filePath);
    const nodeStream = createReadStream(entry.filePath);
    nodeStream.once('close', () => {
      void fs.unlink(entry.filePath).catch(() => {});
    });
    const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
    return new NextResponse(webStream, {
      status: 200,
      headers: {
        'Content-Type': entry.mimeType,
        'Content-Length': String(stat.size),
        'Content-Disposition': `attachment; filename="${entry.fileName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    await fs.unlink(entry.filePath).catch(() => {});
    return NextResponse.json({ ok: false, error: 'OUTPUT_UNAVAILABLE' }, { status: 404 });
  }
}

export async function POST(req: NextRequest) {
  if (!isLoopbackHostRequest(req)) {
    return NextResponse.json(
      { ok: false, error: 'LOOPBACK_ONLY', fallback: 'browser' },
      { status: 403 }
    );
  }
  const ffmpegBin = resolveFfmpegBinary();
  if (!ffmpegBin) {
    return NextResponse.json(
      { ok: false, error: 'NATIVE_FFMPEG_UNAVAILABLE', fallback: 'browser' },
      { status: 501 }
    );
  }
  if (activeLocalCompressCount >= MAX_CONCURRENT_LOCAL_COMPRESS) {
    return NextResponse.json(
      { ok: false, error: 'LOCAL_WORKER_BUSY', message: 'Too many concurrent local FFmpeg jobs.' },
      { status: 503 }
    );
  }

  const sp = req.nextUrl.searchParams;
  const parsed = CompressQuerySchema.safeParse({
    tool: sp.get('tool') ?? 'compress',
    targetSizeMb: sp.get('targetSizeMb') ?? 10,
    maxResolution: sp.get('maxResolution') ?? 'auto',
    muteVideo: sp.get('muteVideo') ?? 'false',
    durationSec: sp.get('durationSec') ?? undefined,
    targetFormat: sp.get('targetFormat') ?? 'mp4',
    bitrateKbps: sp.get('bitrateKbps') ?? 192,
    targetLufs: sp.get('targetLufs') ?? -14,
    aspectRatio: sp.get('aspectRatio') ?? '9:16',
    fillMode: sp.get('fillMode') ?? 'blur',
    speed: sp.get('speed') ?? 1,
    reverseVideo: sp.get('reverseVideo') ?? 'false',
    fps: sp.get('fps') ?? 12,
    width: sp.get('width') ?? 480,
    startTime: sp.get('startTime') ?? undefined,
    metaTitle: sp.get('metaTitle') ?? undefined,
    metaArtist: sp.get('metaArtist') ?? undefined,
    metaAlbum: sp.get('metaAlbum') ?? undefined,
    metaComment: sp.get('metaComment') ?? undefined,
    fileName: sp.get('fileName') ?? 'input.mp4',
  });
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'INVALID_PARAMS', details: parsed.error.issues },
      { status: 400 }
    );
  }
  const opts = parsed.data;
  const contentLength = Number(req.headers.get('content-length') || 0);
  if (contentLength > MAX_LOCAL_BYTES) {
    return NextResponse.json({ ok: false, error: 'FILE_TOO_LARGE' }, { status: 413 });
  }
  if (!req.body) {
    return NextResponse.json({ ok: false, error: 'MISSING_BODY' }, { status: 400 });
  }

  void sweepExpiredOutputs();
  const id = randomUUID();
  const inExt = path.extname(opts.fileName).replace(/[^a-zA-Z0-9.]/g, '') || '.mp4';
  const extByFormat: Record<string, string> = {
    mp3: '.mp3',
    aac: '.m4a',
    m4a: '.m4a',
    flac: '.flac',
    ogg: '.ogg',
    wav: '.wav',
    gif: '.gif',
    webp: '.webp',
    mp4: '.mp4',
  };
  const outExt = extByFormat[opts.targetFormat] || '.mp4';
  const mimeByExt: Record<string, string> = {
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.flac': 'audio/flac',
    '.ogg': 'audio/ogg',
    '.wav': 'audio/wav',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
  };
  const outMimeType = mimeByExt[outExt] || 'video/mp4';
  const inPath = path.join(os.tmpdir(), `muxaro_in_${id}${inExt}`);
  const outPath = path.join(os.tmpdir(), `muxaro_out_${id}${outExt}`);
  const safeStem = sanitizeBaseName(opts.fileName);

  // Stream uploaded file body directly to local temp file (zero base64/buffer bloat)
  try {
    let written = 0;
    const reader = req.body.getReader();
    const ws = createWriteStream(inPath);
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          written += value.byteLength;
          if (written > MAX_LOCAL_BYTES) {
            throw new Error('FILE_TOO_LARGE');
          }
          if (!ws.write(value)) {
            await new Promise<void>((res, rej) => {
              ws.once('drain', res);
              ws.once('error', rej);
            });
          }
        }
      }
      await new Promise<void>((res, rej) => {
        ws.end(() => res());
        ws.once('error', rej);
      });
    } catch (err) {
      ws.destroy();
      throw err;
    }
  } catch (err) {
    await fs.unlink(inPath).catch(() => {});
    const msg = err instanceof Error ? err.message : 'UPLOAD_FAILED';
    return NextResponse.json({ ok: false, error: msg }, { status: msg === 'FILE_TOO_LARGE' ? 413 : 400 });
  }

  const encoder = new TextEncoder();
  const startedAt = Date.now();
  const totalDurInitial = opts.durationSec && opts.durationSec > 0 ? opts.durationSec : 30;
  const targetBytes = opts.targetSizeMb * 1024 * 1024;
  const totalKbps = Math.floor((opts.targetSizeMb * 0.92 * 8192) / Math.max(1, totalDurInitial));
  const audioKbps = opts.targetFormat === 'mp3'
    ? Math.min(320, Math.max(48, Math.floor((opts.targetSizeMb * 0.95 * 8192) / Math.max(1, totalDurInitial))))
    : opts.muteVideo
      ? 0
      : Math.min(128, Math.max(48, Math.round(totalKbps / 5)));
  const videoKbps = Math.max(140, Math.min(18000, totalKbps - audioKbps));
  const autoRes =
    opts.maxResolution === 'auto'
      ? videoKbps < 380
        ? '480p'
        : videoKbps < 1100
          ? '720p'
          : '1080p'
      : opts.maxResolution;

  const args: string[] = ['-y'];
  if (opts.tool === 'gif' && opts.startTime && /^\d+(?::\d{1,2}){0,2}(?:\.\d+)?$/.test(opts.startTime)) {
    args.push('-ss', opts.startTime);
  }
  args.push('-i', inPath);
  if (opts.tool === 'gif' && opts.durationSec) {
    args.push('-t', String(Math.min(60, Math.max(0.5, opts.durationSec))));
  }

  if (opts.tool === 'audio_encode' || opts.tool === 'extract_audio') {
    const codecMap: Record<string, string[]> = {
      mp3: ['-c:a', 'libmp3lame', '-b:a', `${opts.bitrateKbps}k`],
      aac: ['-c:a', 'aac', '-b:a', `${opts.bitrateKbps}k`, '-movflags', '+faststart'],
      m4a: ['-c:a', 'aac', '-b:a', `${opts.bitrateKbps}k`, '-movflags', '+faststart'],
      flac: ['-c:a', 'flac'],
      ogg: ['-c:a', 'libvorbis', '-b:a', `${opts.bitrateKbps}k`],
      wav: ['-c:a', 'pcm_s16le'],
    };
    args.push('-vn', ...(codecMap[opts.targetFormat] || codecMap.mp3));
    if (opts.metaTitle) args.push('-metadata', `title=${opts.metaTitle}`);
    if (opts.metaArtist) args.push('-metadata', `artist=${opts.metaArtist}`);
    if (opts.metaAlbum) args.push('-metadata', `album=${opts.metaAlbum}`);
    if (opts.metaComment) args.push('-metadata', `comment=${opts.metaComment}`);
    args.push('-threads', '0', '-progress', 'pipe:1', outPath);
  } else if (opts.tool === 'normalizer') {
    const isAudioOnly = ['.mp3', '.flac', '.wav', '.m4a', '.ogg'].includes(outExt);
    args.push(
      ...(isAudioOnly ? ['-vn'] : ['-c:v', 'copy']),
      '-af',
      `loudnorm=I=${opts.targetLufs}:TP=-1:LRA=11`,
      '-threads',
      '0',
      '-progress',
      'pipe:1',
      outPath
    );
  } else if (opts.tool === 'aspect') {
    const dims =
      opts.aspectRatio === '1:1'
        ? { w: 720, h: 720 }
        : opts.aspectRatio === '4:5'
          ? { w: 720, h: 900 }
          : opts.aspectRatio === '16:9'
            ? { w: 1280, h: 720 }
            : { w: 720, h: 1280 };
    const vf =
      opts.fillMode === 'crop'
        ? `scale=${dims.w}:${dims.h}:force_original_aspect_ratio=increase,crop=${dims.w}:${dims.h},setsar=1`
        : opts.fillMode === 'blur'
          ? `split[a][b];[a]scale=${dims.w}:${dims.h}:force_original_aspect_ratio=increase,crop=${dims.w}:${dims.h},boxblur=16:2[bg];[b]scale=${dims.w}:${dims.h}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1`
          : `scale=${dims.w}:${dims.h}:force_original_aspect_ratio=decrease,pad=${dims.w}:${dims.h}:(ow-iw)/2:(oh-ih)/2,setsar=1`;
    args.push('-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-threads', '0', '-c:a', 'copy', '-movflags', '+faststart', '-progress', 'pipe:1', outPath);
  } else if (opts.tool === 'speed_reverse') {
    const vFilters: string[] = [];
    if (opts.reverseVideo) vFilters.push('reverse');
    if (Math.abs(opts.speed - 1) > 0.01) vFilters.push(`setpts=${(1 / opts.speed).toFixed(4)}*PTS`);
    if (!vFilters.length) vFilters.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');
    const aFilters: string[] = [];
    if (!opts.muteVideo) {
      if (opts.reverseVideo) aFilters.push('areverse');
      if (Math.abs(opts.speed - 1) > 0.01) {
        let rem = opts.speed;
        while (rem > 2.0) { aFilters.push('atempo=2.0'); rem /= 2.0; }
        while (rem < 0.5) { aFilters.push('atempo=0.5'); rem /= 0.5; }
        aFilters.push(`atempo=${rem.toFixed(3)}`);
      }
    }
    args.push('-vf', vFilters.join(','), '-c:v', 'libx264', '-preset', 'veryfast', '-threads', '0');
    if (opts.muteVideo) args.push('-an');
    else if (aFilters.length) args.push('-af', aFilters.join(','), '-c:a', 'aac');
    else args.push('-c:a', 'copy');
    args.push('-movflags', '+faststart', '-progress', 'pipe:1', outPath);
  } else if (opts.tool === 'gif') {
    const vf =
      outExt === '.webp'
        ? `fps=${opts.fps},scale=${opts.width}:-1:flags=lanczos`
        : `fps=${opts.fps},scale=${opts.width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer`;
    args.push('-vf', vf, '-loop', '0', '-threads', '0', '-progress', 'pipe:1', outPath);
  } else if (opts.targetFormat === 'mp3') {
    args.push('-vn', '-c:a', 'libmp3lame', '-b:a', `${audioKbps}k`, '-threads', '0', '-progress', 'pipe:1', outPath);
  } else {
    const scaleFilter =
      autoRes === '480p'
        ? 'scale=-2:min(ih\\,480):flags=bilinear'
        : autoRes === '720p'
          ? 'scale=-2:min(ih\\,720):flags=bilinear'
          : 'scale=-2:min(ih\\,1080):flags=bilinear';
    args.push(
      '-vf',
      scaleFilter,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-threads',
      '0',
      '-b:v',
      `${videoKbps}k`,
      '-maxrate',
      `${Math.round(videoKbps * 1.15)}k`,
      '-bufsize',
      `${Math.round(videoKbps * 1.6)}k`,
      ...(opts.muteVideo ? ['-an'] : ['-c:a', 'aac', '-b:a', `${audioKbps}k`]),
      '-movflags',
      '+faststart',
      '-progress',
      'pipe:1',
      outPath
    );
  }

  const outLabel = opts.tool === 'compress' ? `${safeStem}-${opts.targetSizeMb}mb${outExt}` : `${safeStem}${outExt}`;
  const commandPreview = `ffmpeg ${args
    .map((a) => (a === inPath ? opts.fileName : a === outPath ? outLabel : a))
    .join(' ')}`;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let detectedDur = totalDurInitial;
      let lastSpeed = '';
      let lastEmittedPct = 5;
      const stderrLines: string[] = [];

      const sendLine = (obj: Record<string, unknown>) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
        } catch {
          closed = true;
        }
      };

      activeLocalCompressCount += 1;
      let slotReleased = false;
      const releaseCompressSlot = () => {
        if (!slotReleased) {
          slotReleased = true;
          activeLocalCompressCount = Math.max(0, activeLocalCompressCount - 1);
        }
      };

      const child = spawn(ffmpegBin, args, { shell: false, windowsHide: true });

      const onAbort = () => {
        releaseCompressSlot();
        try {
          child.kill('SIGKILL');
        } catch {}
        void fs.unlink(inPath).catch(() => {});
        void fs.unlink(outPath).catch(() => {});
      };
      req.signal.addEventListener('abort', onAbort, { once: true });

      sendLine({ type: 'progress', percent: 5, message: 'Native multi-core FFmpeg started…' });

      let stdoutBuf = '';
      child.stdout?.on('data', (chunk: Buffer) => {
        stdoutBuf += chunk.toString('utf8');
        const lines = stdoutBuf.split(/\r?\n/);
        stdoutBuf = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          if (line.startsWith('speed=')) {
            lastSpeed = line.slice(6).trim();
          }
          const sec = parseOutTimeUs(line);
          if (sec !== null && detectedDur > 0) {
            const pct = Math.max(lastEmittedPct, Math.min(97, Math.round((sec / detectedDur) * 100)));
            if (pct > lastEmittedPct) {
              lastEmittedPct = pct;
              sendLine({
                type: 'progress',
                percent: pct,
                speed: lastSpeed || undefined,
                timeSeconds: Number(sec.toFixed(1)),
              });
            }
          }
        }
      });

      child.stderr?.on('data', (chunk: Buffer) => {
        const txt = chunk.toString('utf8');
        const parsedDur = parseDurationSecondsFromStderr(txt);
        if (parsedDur) detectedDur = parsedDur;
        for (const line of txt.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (trimmed) {
            stderrLines.push(trimmed);
            if (stderrLines.length > 8) stderrLines.shift();
          }
        }
      });

      child.on('error', async (err) => {
        releaseCompressSlot();
        req.signal.removeEventListener('abort', onAbort);
        await fs.unlink(inPath).catch(() => {});
        await fs.unlink(outPath).catch(() => {});
        sendLine({ type: 'error', error: err.message });
        if (!closed) {
          closed = true;
          controller.close();
        }
      });

      child.on('close', async (code) => {
        releaseCompressSlot();
        req.signal.removeEventListener('abort', onAbort);
        await fs.unlink(inPath).catch(() => {});
        if (code !== 0) {
          await fs.unlink(outPath).catch(() => {});
          sendLine({
            type: 'error',
            error: `Native FFmpeg exited with code ${code}: ${stderrLines.slice(-3).join(' | ')}`,
          });
          if (!closed) {
            closed = true;
            controller.close();
          }
          return;
        }
        try {
          const stat = await fs.stat(outPath);
          const token = randomUUID();
          const outFileName = outLabel;
          const mimeType = outMimeType;
          resultStore.set(token, {
            filePath: outPath,
            fileName: outFileName,
            mimeType,
            sizeBytes: stat.size,
            createdAt: Date.now(),
          });
          sendLine({
            type: 'done',
            token,
            fileName: outFileName,
            mimeType,
            sizeBytes: stat.size,
            targetBytes,
            elapsedMs: Date.now() - startedAt,
            command: commandPreview,
          });
        } catch (statErr) {
          await fs.unlink(outPath).catch(() => {});
          sendLine({
            type: 'error',
            error: statErr instanceof Error ? statErr.message : 'Output file missing.',
          });
        } finally {
          if (!closed) {
            closed = true;
            controller.close();
          }
        }
      });
    },
  });

  return new NextResponse(stream, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
