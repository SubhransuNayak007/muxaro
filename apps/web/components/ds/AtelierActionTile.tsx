'use client';

import React from 'react';
import { ArrowUpRight, type LucideIcon } from 'lucide-react';

export type AtelierTileTone = 'persimmon' | 'saffron' | 'sage' | 'linen';

const TONE_WELL_MAP: Record<AtelierTileTone, string> = {
  persimmon: 'bg-brand/12 text-brand border-brand/20',
  saffron: 'bg-warning-bg text-warning border-warning/25',
  sage: 'bg-success-bg text-success border-success/20',
  linen: 'bg-surface-elevated text-content border-line',
};

export interface AtelierActionTileProps {
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  tone?: AtelierTileTone;
  onClick: () => void;
  compact?: boolean;
  ariaLabel?: string;
}

/**
 * Tactile Warm Atelier quick-action tile pairing Apple iOS curvature (20px)
 * with soft pastel icon wells and spring press feedback.
 */
export default function AtelierActionTile({
  title,
  subtitle,
  icon: Icon,
  tone = 'persimmon',
  onClick,
  compact = false,
  ariaLabel,
}: AtelierActionTileProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel || title}
      className={`group w-full ${
        compact ? 'p-3' : 'p-3.5 sm:p-4'
      } rounded-[20px] border border-line bg-surface hover:border-brand/40 shadow-sm hover:shadow-md text-left flex items-start justify-between gap-2.5 transition-[border-color,box-shadow,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`}
    >
      <div className="flex flex-col gap-2.5 min-w-0">
        <span
          className={`w-9 h-9 rounded-2xl border flex items-center justify-center shrink-0 ${TONE_WELL_MAP[tone]}`}
        >
          <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="text-xs sm:text-[13px] font-semibold text-content leading-snug line-clamp-2">
            {title}
          </div>
          {subtitle && (
            <div className="text-[11px] text-content-secondary leading-snug mt-0.5 line-clamp-1">
              {subtitle}
            </div>
          )}
        </div>
      </div>
      <ArrowUpRight
        className="w-3.5 h-3.5 text-content-tertiary group-hover:text-brand shrink-0 mt-0.5 transition-colors"
        aria-hidden="true"
      />
    </button>
  );
}
