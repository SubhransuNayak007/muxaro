'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { AdaptiveGlassButton } from '@/components/glass/AdaptiveGlass';
import { useBackOverlay } from '@/lib/native-navigation';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  overlayId: string;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Tactile M3 Expressive contextual sheet anchored in thumb reach.
 * Covers bottom navigation cleanly on mobile and centers cleanly as a dialog on desktop.
 */
export default function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  overlayId,
  maxWidthClass = 'max-w-xl',
  children,
  footer,
}: BottomSheetProps) {
  const [mounted, setMounted] = useState(false);
  useBackOverlay(open, overlayId, onClose);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`v2-sheet-enter w-full ${maxWidthClass} max-h-[88dvh] bg-surface border-t sm:border border-line rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden`}
        style={{
          boxShadow: 'var(--v2-shadow-sheet)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {/* Drag handle for mobile affordance */}
        <div className="pt-2.5 pb-1 flex justify-center sm:hidden" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-line-hover" />
        </div>

        <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-content truncate">{title}</h2>
            {subtitle && (
              <p className="text-xs text-content-secondary truncate mt-0.5">{subtitle}</p>
            )}
          </div>
          <AdaptiveGlassButton
            size="sm"
            material="clear"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="w-8 !px-0 shrink-0"
          >
            <X aria-hidden="true" />
          </AdaptiveGlassButton>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4">{children}</div>

        {footer && (
          <div className="px-4 py-3 border-t border-line bg-surface-elevated shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
