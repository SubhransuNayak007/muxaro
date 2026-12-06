'use client';

import React from 'react';
import { FileText, ArrowUpRight } from 'lucide-react';
import { BottomSheet } from '@/components/ds';
import type { CitationRef } from '@/lib/ai/types';

export interface CitationBottomSheetProps {
  citation: CitationRef | null;
  onClose: () => void;
  onJumpToCitation?: (pageNumber: number, rects: CitationRef['rects']) => void;
}

export default function CitationBottomSheet({
  citation,
  onClose,
  onJumpToCitation,
}: CitationBottomSheetProps) {
  return (
    <BottomSheet
      open={Boolean(citation)}
      onClose={onClose}
      overlayId="v2-citation-sheet"
      title={citation ? `${citation.fileName} (Page ${citation.pageNumber})` : 'Source Snippet'}
      subtitle={citation?.sectionTitle || 'Grounded document excerpt'}
      footer={
        citation && onJumpToCitation ? (
          <button
            type="button"
            onClick={() => {
              onJumpToCitation(citation.pageNumber, citation.rects);
              onClose();
            }}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-brand text-brand-fg text-xs font-semibold inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <span>Jump to Page {citation.pageNumber} in Reader</span>
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : null
      }
    >
      {citation && (
        <div className="space-y-3 text-xs">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-brand/10 border border-brand/25 text-brand font-medium">
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Page {citation.pageNumber}</span>
          </div>
          <blockquote className="p-3.5 rounded-xl bg-surface-elevated border border-line text-sm text-content leading-relaxed whitespace-pre-wrap">
            {citation.snippet}
          </blockquote>
        </div>
      )}
    </BottomSheet>
  );
}
