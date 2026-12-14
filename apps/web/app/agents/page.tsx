import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Bot, Compass, ShieldCheck } from 'lucide-react';
import { constructMetadata } from '@/lib/seo';

export const metadata: Metadata = constructMetadata({
  title: 'AI Agents and MUXARO Copilot — Browser Use and MCP Guide',
  description:
    'Learn how people and browser agents can use MUXARO, how Copilot connects to user-configured MCP servers, and where to send feedback.',
  path: '/agents',
});

export default function AgentsPage() {
  return (
    <div className="min-h-[calc(100dvh-64px)] bg-base">
      <section className="muxaro-hero-surface border-b border-line">
        <div className="mx-auto w-full max-w-[1120px] px-5 py-12 sm:px-8 sm:py-16 lg:px-12">
          <header className="max-w-3xl space-y-5">
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-1.5 text-xs font-medium text-brand">
              <Bot className="h-3.5 w-3.5" aria-hidden="true" />
              Agent guide
            </p>
            <h1 className="font-serif text-4xl font-normal leading-[1.08] tracking-[-0.035em] text-content text-balance sm:text-5xl lg:text-6xl">
              Use MUXARO with AI agents
            </h1>
            <p className="max-w-2xl text-base leading-7 text-content-secondary sm:text-lg">
              MUXARO is a browser workbench for PDF, media, image, developer, data, and AI workflows.
              People and browser agents use the same visible interface.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                href="/all-tools"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-brand-fg transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Browse tools <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/ai"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line bg-surface/80 px-5 text-sm font-semibold text-content transition-colors hover:border-line-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Open Copilot <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </header>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-[1120px] gap-4 px-5 py-8 sm:px-8 sm:py-12 lg:grid-cols-2 lg:px-12">
        <section className="rounded-3xl border border-line bg-surface p-6 shadow-md sm:p-8" aria-labelledby="browser-use">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-brand/15 bg-brand/5 text-brand">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-medium text-content-tertiary">01 / Browse</p>
              <h2 id="browser-use" className="text-lg font-semibold tracking-[-0.02em] text-content">Browser agents</h2>
            </div>
          </div>
          <p className="text-sm leading-7 text-content-secondary">
            Open the <Link href="/all-tools" className="font-medium text-brand underline underline-offset-4">tool directory</Link>{' '}
            or <Link href="/tools" className="font-medium text-brand underline underline-offset-4">search the catalog</Link>, then
            follow the controls shown on the selected tool page. Ask the person using the browser before
            uploading, submitting, or downloading their files. Report the selected tool&apos;s processing
            limits and network requirements accurately.
          </p>
        </section>

        <section className="rounded-3xl border border-line bg-surface p-6 shadow-md sm:p-8" aria-labelledby="copilot-mcp">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-brand/15 bg-brand/5 text-brand">
              <Bot className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-medium text-content-tertiary">02 / Connect</p>
              <h2 id="copilot-mcp" className="text-lg font-semibold tracking-[-0.02em] text-content">Copilot and MCP</h2>
            </div>
          </div>
          <div className="space-y-3 text-sm leading-7 text-content-secondary">
            <p>
              MUXARO Copilot can connect to external Streamable HTTP MCP servers configured by the
              user. In <Link href="/settings" className="font-medium text-brand underline underline-offset-4">Settings</Link>, open
              AI &amp; Memory, enter a server name and URL under External MCP Servers, and choose{' '}
              <strong className="font-semibold text-content">Connect &amp; Pin</strong>. Review the server and its tools before using them.
            </p>
            <p>
              This feature makes MUXARO an MCP client. MUXARO does not currently publish its own MCP
              server or public tool-calling API. Agents that need to operate MUXARO should use its
              public browser interface.
            </p>
          </div>
        </section>

        <section className="rounded-3xl border border-line bg-surface p-6 shadow-md sm:p-8" aria-labelledby="feedback">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-brand/15 bg-brand/5 text-brand">
              <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-medium text-content-tertiary">03 / Share</p>
              <h2 id="feedback" className="text-lg font-semibold tracking-[-0.02em] text-content">Feedback and comments</h2>
            </div>
          </div>
          <p className="text-sm leading-7 text-content-secondary">
            MUXARO does not currently have a public comment form. Share feedback or feature requests
            in the{' '}
            <a href="https://github.com/SubhransuNayak007/muxaro/issues" className="font-medium text-brand underline underline-offset-4" target="_blank" rel="noreferrer">GitHub issue tracker</a>.
          </p>
        </section>

        <aside className="rounded-3xl border border-brand/15 bg-brand/[0.035] p-6 sm:p-8" aria-label="Privacy note">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-content">
            <ShieldCheck className="h-4 w-4 text-brand" aria-hidden="true" />
            Check the file path
          </div>
          <p className="text-sm leading-7 text-content-secondary">
            Many tools process files locally in the browser. Remote media inspection, server-backed
            tasks, and optional external AI providers may make network requests. See the{' '}
            <Link href="/privacy" className="font-medium text-brand underline underline-offset-4">privacy policy</Link> and the
            selected tool&apos;s documentation for details.
          </p>
        </aside>
      </div>
    </div>
  );
}
