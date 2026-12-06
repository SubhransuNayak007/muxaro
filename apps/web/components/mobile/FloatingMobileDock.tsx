'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquare, FileText, Layers, FolderOpen, Search, type LucideIcon } from 'lucide-react';
import { GlassButton, GlassTabs } from '@/components/liquid-glass';
import { triggerHapticTap } from '@/lib/native-bridge';
import type { MobileAppTab } from '@/lib/native-navigation';

export interface FloatingMobileDockProps {
  activeTab: MobileAppTab;
  onSelectTab: (tab: MobileAppTab) => void;
  activeJobCount?: number;
  onQuickSearch?: () => void;
}

const DOCK_ITEMS: ReadonlyArray<{
  id: MobileAppTab;
  label: string;
  icon: LucideIcon;
}> = [
  { id: 'studio', label: 'Chat', icon: MessageSquare },
  { id: 'pdf', label: 'PDF', icon: FileText },
  { id: 'media', label: 'Studio', icon: Layers },
  { id: 'saved', label: 'Vault', icon: FolderOpen },
];

/**
 * Real iOS 26 / 60fps.design Liquid Glass Floating Navigation Dock
 * paired with a detached thumb-zone quick-action glass orb.
 */
export default function FloatingMobileDock({
  activeTab,
  onSelectTab,
  activeJobCount = 0,
  onQuickSearch,
}: FloatingMobileDockProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const navContent = (
    <nav
      aria-label="Mobile workspace navigation"
      className="muxaro-floating-dock fixed left-3 right-3 z-40 max-w-md mx-auto pointer-events-none flex items-center justify-center gap-2.5"
      style={{ bottom: 'calc(0.65rem + env(safe-area-inset-bottom, 0px))' }}
    >
      <div className="pointer-events-auto shadow-lg rounded-full">
        <GlassTabs<MobileAppTab>
          aria-label="Mobile studio destinations"
          size="lg"
          value={activeTab}
          onValueChange={(nextTab) => {
            void triggerHapticTap();
            onSelectTab(nextTab);
          }}
          className="bg-white/75 dark:bg-[#131620]/82 border border-black/[0.08] dark:border-white/[0.14] shadow-[0_14px_34px_-12px_rgba(18,16,12,0.28)]"
          highlightClassName="bg-white dark:bg-zinc-800 shadow-sm ring-1 ring-black/[0.08] dark:ring-white/[0.14]"
          options={DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            return {
              value: item.id,
              'aria-label': item.label,
              label: (
                <span className="inline-flex items-center gap-1.5 relative">
                  <Icon aria-hidden="true" />
                  <span className="text-xs font-semibold">{item.label}</span>
                  {item.id === 'saved' && activeJobCount > 0 && (
                    <span
                      className="min-w-[15px] h-[15px] px-1 rounded-full bg-brand text-brand-fg text-[9px] font-bold inline-flex items-center justify-center tabular-nums"
                      aria-label={`${activeJobCount} active tasks`}
                    >
                      {activeJobCount > 9 ? '9+' : activeJobCount}
                    </span>
                  )}
                </span>
              ),
            };
          })}
        />
      </div>

      {onQuickSearch && (
        <div className="pointer-events-auto shrink-0 shadow-lg rounded-full">
          <GlassButton
            size="lg"
            material="clear"
            onClick={() => {
              void triggerHapticTap();
              onQuickSearch();
            }}
            aria-label="Quick search tools"
            className="w-12 !px-0 bg-white/75 dark:bg-[#131620]/82 border border-black/[0.08] dark:border-white/[0.14]"
          >
            <Search aria-hidden="true" />
          </GlassButton>
        </div>
      )}
    </nav>
  );

  if (mounted && typeof document !== 'undefined') {
    return createPortal(navContent, document.body);
  }

  return navContent;
}
