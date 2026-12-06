'use client';

import React from 'react';

export interface MuxaroLogoProps {
  className?: string;
  size?: number;
}

/**
 * Architectural geometric MUXARO monogram crafted after minimalist hardware
 * principles: pure monochrome `currentColor` form, zero gradients or chrome,
 * razor-clean optical miter cuts that hold clarity from 14 px to billboard scale.
 */
export function MuxaroLogo({ className = '', size = 24 }: MuxaroLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Left architectural pillar + mitered descent */}
      <path
        d="M5 26V6.4C5 5.63 5.93 5.24 6.48 5.79L14.55 13.86V20.22L9.2 14.87V26H5Z"
        fill="currentColor"
      />
      {/* Right folded optical wing — clean negative-space gap separates planes */}
      <path
        d="M27 26V6.4C27 5.63 26.07 5.24 25.52 5.79L16 15.31V21.67L22.8 14.87V26H27Z"
        fill="currentColor"
        fillOpacity="0.72"
      />
    </svg>
  );
}

export default MuxaroLogo;
