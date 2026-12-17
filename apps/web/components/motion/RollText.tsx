import React from 'react';

/**
 * Pure-CSS rolling text hover micro-interaction (zero JavaScript listeners or RAF loops).
 * Characters glide vertically via GPU transforms on hover/focus-visible.
 */
export function RollText({ text, className = '' }: { text: string; className?: string }) {
  return (
    <span className={`muxaro-roll ${className}`.trim()}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="muxaro-roll-line">
        {[...text].map((ch, i) => (
          <span
            key={i}
            className="muxaro-roll-ch"
            style={{ '--i': Math.min(i, 12) } as React.CSSProperties}
          >
            {ch === ' ' ? '\u00a0' : ch}
          </span>
        ))}
      </span>
    </span>
  );
}
