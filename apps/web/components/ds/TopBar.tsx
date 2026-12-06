'use client';

import React from 'react';

export interface TopBarProps {
  left?: React.ReactNode;
  center?: React.ReactNode;
  right?: React.ReactNode;
  glowActive?: boolean;
  sticky?: boolean;
  className?: string;
}

/**
 * Single-row 52px application header enforcing one clean horizontal axis
 * and optional Gemini-inspired top-edge luminescence when executing tasks.
 */
export default function TopBar({
  left,
  center,
  right,
  glowActive = false,
  sticky = true,
  className = '',
}: TopBarProps) {
  return (
    <header
      className={`${sticky ? 'sticky top-0' : 'relative'} z-30 w-full muxaro-refraction-band border-b border-black/[0.07] dark:border-white/[0.10] bg-main/90 backdrop-blur-xl shrink-0 overflow-hidden ${className}`}
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      {glowActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-14 overflow-hidden v2-bezel-wash"
        >
          <div className="h-[2.5px] v2-bezel-beam" />
        </div>
      )}

      <div className="relative z-10 h-[var(--v2-topbar-h)] px-3 sm:px-5 max-w-6xl mx-auto flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 shrink">{left}</div>
        {center && <div className="flex items-center justify-center min-w-0 shrink">{center}</div>}
        <div className="flex items-center gap-1.5 shrink-0">{right}</div>
      </div>
    </header>
  );
}
