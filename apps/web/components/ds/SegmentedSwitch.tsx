'use client';

import React from 'react';
import { AdaptiveGlassTabs } from '@/components/glass/AdaptiveGlass';
import { triggerHapticTap } from '@/lib/native-bridge';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

export interface SegmentedSwitchProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * WebGL2 Liquid Glass segmented switch backed by GlassTabs (sliding optical lens + haptic tap).
 */
export default function SegmentedSwitch<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  className = '',
}: SegmentedSwitchProps<T>) {
  return (
    <AdaptiveGlassTabs<T>
      aria-label={ariaLabel}
      size={size}
      value={value}
      onValueChange={(next) => {
        void triggerHapticTap();
        onChange(next);
      }}
      options={options.map((opt) => ({
        value: opt.id,
        label: opt.label,
      }))}
      className={`border border-black/[0.06] dark:border-white/[0.10] max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
      highlightClassName="bg-white dark:bg-zinc-800 shadow-sm ring-1 ring-black/[0.06] dark:ring-white/[0.12]"
    />
  );
}
