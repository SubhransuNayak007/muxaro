'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';

const HomeInteractiveBento = dynamic(() => import('@/components/HomeInteractiveBento'), {
  ssr: false,
  loading: () => <BentoSkeleton />,
});

function BentoSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pb-14"
    >
      <div className="min-h-[760px] rounded-2xl border border-line bg-surface/60" />
    </div>
  );
}

/**
 * Defers downloading and hydrating the below-the-fold interactive studio bento
 * until the user scrolls near it or initial main-thread hydration has settled.
 */
export default function HomeInteractiveBentoLazy() {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    if (shouldLoad) return;

    const el = anchorRef.current;
    let observer: IntersectionObserver | null = null;
    if (el && typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            setShouldLoad(true);
            observer?.disconnect();
          }
        },
        { rootMargin: '360px 0px' }
      );
      observer.observe(el);
    }

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => setShouldLoad(true), { timeout: 6500 });
      return () => {
        observer?.disconnect();
        win.cancelIdleCallback?.(idleId);
      };
    }

    const timer = setTimeout(() => setShouldLoad(true), 5000);
    return () => {
      observer?.disconnect();
      clearTimeout(timer);
    };
  }, [shouldLoad]);

  return (
    <div ref={anchorRef}>
      {shouldLoad ? <HomeInteractiveBento /> : <BentoSkeleton />}
    </div>
  );
}
