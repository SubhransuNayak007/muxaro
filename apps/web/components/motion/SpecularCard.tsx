'use client';

import React, { useEffect, useRef } from 'react';

interface SpecularCardProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Hardware-crafted optical surface wrapper. Tracks fine-pointer coordinates via
 * CSS custom properties in requestAnimationFrame without triggering React renders.
 */
export default function SpecularCard({ children, className = '' }: SpecularCardProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const host = hostRef.current;
    if (!host) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const rect = host.getBoundingClientRect();
      host.style.setProperty('--mx', `${Math.round(clientX - rect.left)}px`);
      host.style.setProperty('--my', `${Math.round(clientY - rect.top)}px`);
    });
  };

  return (
    <div
      ref={hostRef}
      onPointerMove={handlePointerMove}
      className={`muxaro-specular-host ${className}`.trim()}
    >
      <div aria-hidden="true" className="muxaro-specular-sheen" />
      {children}
    </div>
  );
}
