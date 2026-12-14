'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Camera,
  FolderDown,
  FileText,
  Film,
  Home,
  Settings,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import MobileBottomGlassNav from '@/components/mobile/MobileBottomGlassNav';
import { ThemeToggle } from '@/components/ThemeToggle';
import {
  AdaptiveGlassButton,
  AdaptiveGlassButtonGroup,
  AdaptiveGlassButtonGroupItem,
  AdaptiveGlassToaster,
} from '@/components/glass/AdaptiveGlass';

const FloatingMobileDock = dynamic(
  () => import('@/components/mobile/FloatingMobileDock'),
  { ssr: false }
);
import {
  isCapacitorApp,
  isDesktopApp,
  triggerHapticTap,
} from '@/lib/native-bridge';
import {
  getActiveTabForPathname,
  getMobileHeaderTitle,
  getNativeRuntimeModeSync,
  setSavedMobileTab,
} from '@/lib/native-navigation';

function useNativeRuntimeMode() {
  const pathname = usePathname();
  const [nativeMode, setNativeMode] = useState<'apk' | 'exe' | null>(null);

  useEffect(() => {
    if (isDesktopApp()) {
      setNativeMode('exe');
    } else if (isCapacitorApp()) {
      setNativeMode('apk');
    } else {
      const sync = getNativeRuntimeModeSync();
      setNativeMode(sync);
    }
  }, [pathname]);

  return { pathname, nativeMode };
}

export function LayoutHeader({
  toolCount,
  categoryCounts,
}: {
  toolCount?: number;
  categoryCounts?: Record<string, number>;
}) {
  const { pathname, nativeMode } = useNativeRuntimeMode();

  const isWorkspaceAlias =
    pathname === '/m' ||
    pathname?.startsWith('/m/') ||
    pathname === '/app' ||
    pathname?.startsWith('/app/');

  // Browser routes keep one shared site navigation. Native app aliases use
  // their own workspace chrome so the website header never appears twice.
  if (isWorkspaceAlias && nativeMode) {
    return null;
  }

  // Dedicated Desktop App Top Bar (only inside Windows .exe, never in browser)
  if (nativeMode === 'exe') {
    return (
      <header className="sticky top-0 z-40 w-full muxaro-refraction-band border-b border-line bg-surface/95 backdrop-blur-xl">
        <div className="max-w-sheet mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AdaptiveGlassButton asChild size="sm" material="clear" className="!px-3 text-xs font-semibold">
              <Link href="/app">
                <Home className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                <span>Workstation</span>
              </Link>
            </AdaptiveGlassButton>
            <div className="hidden sm:inline-flex">
              <AdaptiveGlassButtonGroup size="sm" material="clear" aria-label="Desktop app suites">
                <AdaptiveGlassButtonGroupItem asChild>
                  <Link href="/tools/pdf/make-pdf">
                    <Camera className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                    <span>Camera Scan</span>
                  </Link>
                </AdaptiveGlassButtonGroupItem>
                <AdaptiveGlassButtonGroupItem asChild>
                  <Link href="/tools/pdf/view">
                    <FileText className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                    <span>Reader</span>
                  </Link>
                </AdaptiveGlassButtonGroupItem>
                <AdaptiveGlassButtonGroupItem asChild>
                  <Link href="/tools">
                    <Film className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                    <span>All Tools</span>
                  </Link>
                </AdaptiveGlassButtonGroupItem>
              </AdaptiveGlassButtonGroup>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <AdaptiveGlassButton
              size="md"
              material="clear"
              onClick={() => void window.muxaroDesktop?.openDownloadsFolder()}
              className="!px-3.5 text-xs font-medium"
            >
              <FolderDown className="w-4 h-4 text-brand" aria-hidden="true" />
              <span className="hidden sm:inline">Downloads</span>
            </AdaptiveGlassButton>
            <ThemeToggle />
          </div>
        </div>
      </header>
    );
  }

  // Unified Mobile Header when inside APK sub-tools (uses true internal Back stack + page title)
  if (nativeMode === 'apk') {
    const title = getMobileHeaderTitle(pathname);
    return (
      <header
        className="sticky top-0 z-40 w-full muxaro-refraction-band border-b border-line bg-surface/95 backdrop-blur-xl"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="px-3.5 min-h-[54px] py-1 flex items-center justify-between gap-2 max-w-2xl mx-auto">
          <div className="flex items-center gap-2.5 min-w-0">
            <AdaptiveGlassButton
              size="md"
              material="clear"
              onClick={() => {
                void triggerHapticTap();
                window.dispatchEvent(new Event('muxaro-app-back'));
              }}
              aria-label="Go back"
              icon={<ArrowLeft className="text-brand" aria-hidden="true" />}
              iconPosition="start"
              className="!px-3.5 text-xs font-semibold shrink-0"
            >
              <span>Back</span>
            </AdaptiveGlassButton>
            <span className="text-sm font-semibold text-content truncate">{title}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {pathname !== '/settings' && (
              <AdaptiveGlassButton
                asChild
                size="md"
                material="clear"
                aria-label="App and AI settings"
                className="w-10 !px-0"
              >
                <Link href="/settings" onClick={() => void triggerHapticTap()}>
                  <Settings aria-hidden="true" />
                </Link>
              </AdaptiveGlassButton>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>
    );
  }

  return (
    <div
      className={
        pathname === '/'
          ? 'muxaro-web-only-chrome relative z-40'
          : 'muxaro-web-only-chrome sticky top-0 z-40'
      }
    >
      <Navbar toolCount={toolCount} categoryCounts={categoryCounts} />
    </div>
  );
}

export function LayoutFooter({ toolCount }: { toolCount?: number }) {
  const router = useRouter();
  const { pathname, nativeMode } = useNativeRuntimeMode();

  const hideMobileDock =
    pathname?.startsWith('/m') ||
    pathname?.startsWith('/app') ||
    pathname?.startsWith('/tools/video-editor') ||
    pathname?.startsWith('/tools/pdf/view');

  if (nativeMode === 'exe') {
    return null;
  }

  if (nativeMode === 'apk') {
    if (hideMobileDock) return null;
    const activeTab = getActiveTabForPathname(pathname);
    return (
      <FloatingMobileDock
        activeTab={activeTab}
        onSelectTab={(nextTab) => {
          setSavedMobileTab(nextTab);
          router.push(`/m?tab=${nextTab}`);
        }}
      />
    );
  }

  if (hideMobileDock && !nativeMode) {
    return null;
  }

  return (
    <div className="muxaro-web-only-chrome">
      <Footer toolCount={toolCount} />
      {!hideMobileDock && <MobileBottomGlassNav />}
    </div>
  );
}

export function WebWorkbenchShell({
  children,
  toolCount,
  categoryCounts,
}: {
  children: React.ReactNode;
  toolCount?: number;
  categoryCounts?: Record<string, number>;
}) {
  useEffect(() => {
    if (
      typeof document !== 'undefined' &&
      (document.documentElement.getAttribute('data-native-app') ||
        document.documentElement.getAttribute('data-glass-mode') === 'liquid')
    ) {
      void import('@/components/liquid-glass').then((m) => m.setGlassTempo('quick'));
    }
  }, []);

  return (
    <div className="w-full min-w-0 max-w-full min-h-[100dvh] flex flex-col justify-between">
      <div className="w-full min-w-0 max-w-full">
        <LayoutHeader toolCount={toolCount} categoryCounts={categoryCounts} />
        <main id="main-content" className="w-full min-w-0 max-w-full">
          {children}
        </main>
      </div>
      <LayoutFooter toolCount={toolCount} />
      <div className="muxaro-web-only-chrome">
        <AdaptiveGlassToaster side="top" align="end" />
      </div>
    </div>
  );
}
