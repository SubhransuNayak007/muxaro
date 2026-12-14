'use client';

import React from 'react';
import { Leaf } from 'lucide-react';
import { AdaptiveGlassButton } from '@/components/glass/AdaptiveGlass';
import { toggleOffVsGlass, useGlassAppearance } from '@/lib/glass-mode';

export interface EcoModeToggleProps {
  className?: string;
  showLabel?: boolean;
}

/**
 * Eco / Glass-Off Switcher.
 * Toggles between `<html data-glass-mode="off">` (zero blur/WebGL/animations for max battery)
 * and the user's selected glass tier (Frost / Liquid Glass).
 */
export function EcoModeToggle({ className = '', showLabel = false }: EcoModeToggleProps) {
  const { mode, mounted } = useGlassAppearance();

  const active = mounted ? mode === 'off' : false;
  const label = active
    ? 'Glass Off / Eco active (solid surfaces, zero blur & zero WebGL) — click to restore glass'
    : 'Turn off liquid glass & blur across the website (max speed & battery)';

  return (
    <AdaptiveGlassButton
      size="md"
      material={active ? 'tinted' : 'clear'}
      onClick={() => toggleOffVsGlass()}
      title={label}
      aria-label={label}
      aria-pressed={active}
      icon={<Leaf aria-hidden="true" />}
      iconPosition="start"
      className={`${showLabel ? '!px-3.5 min-w-[114px] justify-center whitespace-nowrap text-xs' : 'w-10 !px-0'} ${
        active
          ? 'border border-emerald-500/40 bg-emerald-600/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
          : 'border border-transparent'
      } ${className}`}
    >
      {showLabel ? <span>{active ? 'Glass Off' : 'Eco'}</span> : null}
    </AdaptiveGlassButton>
  );
}
