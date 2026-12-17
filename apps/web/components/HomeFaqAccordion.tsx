'use client';

import React, { useState } from 'react';
import { Plus } from 'lucide-react';

export interface FaqEntry {
  question: string;
  answer: string;
}

/**
 * Smooth GPU-eased FAQ accordion using CSS grid-template-rows animation
 * (zero abrupt height jumps, full keyboard & screen-reader semantics).
 */
export function HomeFaqAccordion({ items }: { items: readonly FaqEntry[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="border-t border-b border-line divide-y divide-line">
      {items.map((item, idx) => {
        const isOpen = openIndex === idx;
        const panelId = `home-faq-panel-${idx}`;
        const btnId = `home-faq-btn-${idx}`;
        return (
          <div key={item.question} className="py-1">
            <button
              id={btnId}
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => setOpenIndex((cur) => (cur === idx ? null : idx))}
              className="w-full py-4 flex items-center justify-between gap-4 text-left text-[15px] sm:text-base font-medium text-content hover:text-brand transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
            >
              <span>{item.question}</span>
              <span
                aria-hidden="true"
                className={`w-7 h-7 rounded-full border border-line bg-surface inline-flex items-center justify-center shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  isOpen ? 'rotate-45 border-line-hover text-brand' : 'text-content-secondary'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
              </span>
            </button>
            <div
              id={panelId}
              role="region"
              aria-labelledby={btnId}
              data-open={isOpen ? 'true' : 'false'}
              className="muxaro-faq-panel"
            >
              <div className="muxaro-faq-inner">
                <p className="pb-4 text-sm text-content-secondary leading-[1.65] max-w-[66ch]">
                  {item.answer}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
