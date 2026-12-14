'use client';

import React from 'react';
import { useEffect, useState } from 'react';

export function ClientModuleLoading({
  moduleName,
  timeoutMs = 15_000,
}: {
  moduleName: string;
  timeoutMs?: number;
}) {
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setTimedOut(true), timeoutMs);
    return () => window.clearTimeout(timer);
  }, [timeoutMs]);

  if (timedOut) {
    return (
      <section role="alert" className="mx-auto max-w-3xl p-6 sm:p-8">
        <div className="rounded-2xl border border-line bg-surface p-6 space-y-3">
          <h2 className="text-base font-semibold text-content">{moduleName} is taking too long to load</h2>
          <p className="text-sm text-content-secondary">Check your connection and reload the tool.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-10 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-white"
          >
            Reload tool
          </button>
        </div>
      </section>
    );
  }

  return (
    <div role="status" aria-live="polite" className="min-h-48 rounded-2xl border border-line bg-surface p-6 text-sm text-content-secondary">
      Loading {moduleName}…
    </div>
  );
}

interface ClientModuleBoundaryProps {
  children: React.ReactNode;
  moduleName: string;
}

interface ClientModuleBoundaryState {
  failed: boolean;
}

export default class ClientModuleBoundary extends React.Component<
  ClientModuleBoundaryProps,
  ClientModuleBoundaryState
> {
  state: ClientModuleBoundaryState = { failed: false };

  static getDerivedStateFromError(): ClientModuleBoundaryState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <section role="alert" className="mx-auto max-w-3xl p-6 sm:p-8">
          <div className="rounded-2xl border border-line bg-surface p-6 space-y-3">
            <h2 className="text-base font-semibold text-content">{this.props.moduleName} did not load</h2>
            <p className="text-sm text-content-secondary">
              The tool bundle failed to start. Retry once the page has finished loading.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-10 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-white"
            >
              Reload tool
            </button>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}
