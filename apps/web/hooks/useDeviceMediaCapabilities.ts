'use client';

import { useCallback, useEffect, useState } from 'react';
import { detectAiRuntimeStatus } from '@/lib/ai/model-router';
import type { AiRuntimeStatus } from '@/lib/ai/types';
import { isCapacitorApp, isDesktopApp } from '@/lib/native-bridge';
import { getNativeRuntimeModeSync } from '@/lib/native-navigation';
import {
  detectMediaProcessingCapabilities,
  type MediaProcessingCapabilities,
} from '@/lib/media/processing-capabilities';

export interface DeviceMediaCapabilities {
  platform: 'apk' | 'exe' | 'web';
  online: boolean;
  runtime: AiRuntimeStatus | null;
  media: MediaProcessingCapabilities | null;
  engineLabel: string;
  refreshRuntime: () => Promise<void>;
}

/**
 * Shared runtime/connectivity detector for v2 Chat, PDF, Video, and Studio shells.
 */
export function useDeviceMediaCapabilities(): DeviceMediaCapabilities {
  const [platform, setPlatform] = useState<'apk' | 'exe' | 'web'>('web');
  const [online, setOnline] = useState<boolean>(true);
  const [runtime, setRuntime] = useState<AiRuntimeStatus | null>(null);
  const [media, setMedia] = useState<MediaProcessingCapabilities | null>(null);

  const refreshRuntime = useCallback(async () => {
    try {
      const status = await detectAiRuntimeStatus();
      setRuntime(status);
    } catch {
      // Non-fatal probe timeout
    }
  }, []);

  useEffect(() => {
    if (isDesktopApp()) setPlatform('exe');
    else if (isCapacitorApp()) setPlatform('apk');
    else {
      const cached = getNativeRuntimeModeSync();
      setPlatform(cached ?? 'web');
    }

    if (typeof navigator !== 'undefined') {
      setOnline(navigator.onLine !== false);
    }
    setMedia(detectMediaProcessingCapabilities());

    const onOnline = () => {
      setOnline(true);
      void refreshRuntime();
    };
    const onOffline = () => setOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    void refreshRuntime();

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshRuntime]);

  const engineLabel = runtime?.ollamaAvailable
    ? `Ollama ${runtime.ollamaModels[0] || 'Ready'}`
    : runtime?.lmStudioAvailable
      ? 'LM Studio Ready'
      : runtime?.lanMeshReachable
        ? 'PC AI Mesh'
        : runtime?.webgpuSupported
          ? 'WebGPU Ready'
          : runtime?.byokConfigured
            ? `${(runtime.byokProvider || 'Cloud').toUpperCase()} Key`
            : 'Local Studio';

  return {
    platform,
    online,
    runtime,
    media,
    engineLabel,
    refreshRuntime,
  };
}
