'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';

export default function ToolsErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[ToolsErrorBoundary]', error);
  }, [error]);

  return (
    <section role="alert" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8 space-y-4">
        <h1 className="text-xl font-semibold text-content">
          Something stopped this tool from running
        </h1>
        <p className="text-sm text-content-secondary">
          Your browser files were not uploaded. Try resetting the workspace or returning to all tools.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-10 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-fg hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Try again
          </button>
          <Link
            href="/tools"
            className="inline-flex min-h-10 items-center rounded-xl border border-line bg-surface-elevated px-4 text-sm font-semibold text-content hover:border-line-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Back to all tools
          </Link>
        </div>
      </div>
    </section>
  );
}
