'use client';

import { getRuntimePlatform, isCapacitorApp, isDesktopApp } from '@/lib/native-bridge';

export type MediaProcessingEngine =
  | 'native-android'
  | 'native-desktop'
  | 'webcodecs'
  | 'wasm-mt-worker'
  | 'wasm-simd-worker'
  | 'wasm-worker'
  | 'remote-worker';

export interface MediaProcessingCapabilities {
  platform: 'android-apk' | 'desktop-exe' | 'web';
  crossOriginIsolated: boolean;
  sharedArrayBuffer: boolean;
  webAssembly: boolean;
  webAssemblySimd: boolean;
  webCodecs: boolean;
  videoEncoder: boolean;
  videoDecoder: boolean;
  offscreenCanvas: boolean;
  opfs: boolean;
  hardwareConcurrency: number | null;
  deviceMemoryGb: number | null;
  nativeAndroidMediaMux: boolean;
  nativeDesktopFfmpeg: boolean;
  recommendedEngine: MediaProcessingEngine;
  recommendationReason: string;
}

const SIMD_PROBE = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
  0x03, 0x02, 0x01, 0x00,
  0x0a, 0x0a, 0x01, 0x08, 0x00, 0x41, 0x00, 0xfd, 0x0f, 0x1a, 0x0b,
]);

function supportsWasmSimd(): boolean {
  try {
    return typeof WebAssembly !== 'undefined' && WebAssembly.validate(SIMD_PROBE);
  } catch {
    return false;
  }
}

function chooseRecommendation(input: Omit<MediaProcessingCapabilities, 'recommendedEngine' | 'recommendationReason'>): {
  engine: MediaProcessingEngine;
  reason: string;
} {
  if (input.nativeAndroidMediaMux) {
    return {
      engine: 'native-android',
      reason: 'Android native media muxing is available for direct stream downloads and avoids browser memory copies.',
    };
  }
  if (input.nativeDesktopFfmpeg) {
    return {
      engine: 'native-desktop',
      reason: 'The desktop shell exposes a local FFmpeg binary, which is the highest-throughput local path.',
    };
  }
  if (input.webCodecs && input.videoEncoder && input.videoDecoder) {
    return {
      engine: 'webcodecs',
      reason: 'WebCodecs is available for hardware-assisted frame work; a container muxer is still required for final files.',
    };
  }
  if (input.crossOriginIsolated && input.sharedArrayBuffer && input.webAssemblySimd) {
    return {
      engine: 'wasm-mt-worker',
      reason: 'Cross-origin isolation, SharedArrayBuffer, and SIMD allow a future threaded WASM core without blocking the UI.',
    };
  }
  if (input.webAssemblySimd) {
    return {
      engine: 'wasm-simd-worker',
      reason: 'SIMD WASM in a worker is available; threaded WASM is not safe until cross-origin isolation is confirmed.',
    };
  }
  return {
    engine: 'remote-worker',
    reason: 'Use a remote worker for heavy transcodes because this device lacks a safe accelerated local path.',
  };
}

/**
 * Read-only capability detection. It deliberately does not run a benchmark or
 * upload any file. Routing must use observed capabilities, not guessed device
 * names or hardcoded speed claims.
 */
export function detectMediaProcessingCapabilities(): MediaProcessingCapabilities {
  const hasWindow = typeof window !== 'undefined';
  const hasNavigator = typeof navigator !== 'undefined';
  const nav = hasNavigator ? (navigator as Navigator & { deviceMemory?: number }) : null;
  const videoEncoder = hasWindow && typeof (window as Window & { VideoEncoder?: unknown }).VideoEncoder === 'function';
  const videoDecoder = hasWindow && typeof (window as Window & { VideoDecoder?: unknown }).VideoDecoder === 'function';
  const webCodecs = videoEncoder || videoDecoder;
  const hardwareConcurrency = nav && Number.isFinite(nav.hardwareConcurrency) ? nav.hardwareConcurrency : null;
  const deviceMemoryGb = nav && typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)
    ? nav.deviceMemory
    : null;
  const opfs = Boolean(nav && typeof nav.storage?.getDirectory === 'function');
  const base = {
    platform: getRuntimePlatform(),
    crossOriginIsolated: hasWindow && window.crossOriginIsolated === true,
    sharedArrayBuffer: hasWindow && typeof SharedArrayBuffer !== 'undefined',
    webAssembly: typeof WebAssembly !== 'undefined',
    webAssemblySimd: supportsWasmSimd(),
    webCodecs,
    videoEncoder,
    videoDecoder,
    offscreenCanvas: hasWindow && typeof OffscreenCanvas !== 'undefined',
    opfs,
    hardwareConcurrency,
    deviceMemoryGb,
    nativeAndroidMediaMux: isCapacitorApp() && Boolean(window.Capacitor?.Plugins?.MuxaroMedia?.downloadMedia),
    nativeDesktopFfmpeg: isDesktopApp() && Boolean(window.muxaroDesktop?.hasLocalFfmpeg),
  } satisfies Omit<MediaProcessingCapabilities, 'recommendedEngine' | 'recommendationReason'>;
  const recommendation = chooseRecommendation(base);
  return {
    ...base,
    recommendedEngine: recommendation.engine,
    recommendationReason: recommendation.reason,
  };
}

export function getActualWasmEngine(): 'wasm-worker' | 'wasm-fallback' {
  return 'wasm-worker';
}

export interface DeviceMemoryGuardrail {
  level: 'ok' | 'warn';
  isMobileBrowser: boolean;
  deviceMemoryGb: number | null;
  safeLimitMb: number;
  message: string | null;
}

/**
 * Evaluates pre-flight memory headroom before allocating large ArrayBuffers
 * in mobile Safari / 4–6 GB Android browsers (where tabs often OOM at 100–200 MB).
 */
export function assessDeviceMemoryGuardrail(
  fileBytes: number,
  engine: 'ffmpeg' | 'onnx' | 'pdf'
): DeviceMemoryGuardrail {
  const hasNav = typeof navigator !== 'undefined';
  const nav = hasNav ? (navigator as Navigator & { deviceMemory?: number }) : null;
  const ua = hasNav ? navigator.userAgent || '' : '';
  const isMobileBrowser = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const deviceMemoryGb =
    nav && typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)
      ? nav.deviceMemory
      : null;

  const isConstrained = isMobileBrowser || (deviceMemoryGb !== null && deviceMemoryGb <= 4);
  const safeLimitMb =
    engine === 'ffmpeg'
      ? isConstrained ? 120 : 500
      : engine === 'onnx'
        ? isConstrained ? 24 : 80
        : isConstrained ? 100 : 350;

  const fileMb = fileBytes / (1024 * 1024);
  if (fileMb > safeLimitMb) {
    const scope = isConstrained ? 'a mobile or 4 GB browser tab' : 'browser WASM memory';
    return {
      level: 'warn',
      isMobileBrowser,
      deviceMemoryGb,
      safeLimitMb,
      message: `Large file (${Math.round(fileMb)} MB) for ${scope} (safe guideline <= ${safeLimitMb} MB). Keep other tabs closed or use Safe Mode / our native Desktop or Android app to prevent tab crashes.`,
    };
  }

  return {
    level: 'ok',
    isMobileBrowser,
    deviceMemoryGb,
    safeLimitMb,
    message: null,
  };
}

