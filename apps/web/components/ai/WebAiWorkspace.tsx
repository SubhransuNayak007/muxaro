'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  ArrowUpRight,
  Download,
  MessageSquare,
  PanelLeftClose,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  CHAT_SESSIONS_HYDRATED_EVENT,
  deleteChatSession,
  deriveChatTitle,
  exportChatAsMarkdown,
  getActiveChatSessionId,
  groupSessionsByDate,
  hydrateChatSessionsFromIdb,
  loadChatSessions,
  setActiveChatSessionId,
  upsertChatSession,
} from '@/lib/ai/chat-history';
import type {
  ChatSessionRecord,
  SavedAttachmentRef,
  StoredChatMessage,
} from '@/lib/ai/types';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import ChatWorkspace from '@/components/chat-v2/ChatWorkspace';

const ChatHistoryDrawer = dynamic(() => import('@/components/chat-v2/ChatHistoryDrawer'), {
  ssr: false,
});

const TraceInspectorDrawer = dynamic(() => import('@/components/ai/TraceInspectorDrawer'), {
  ssr: false,
});

const RAIL_STUDIO_LINKS = [
  { href: '/tools/video-compressor', label: 'Video Compressor' },
  { href: '/tools/pdf/compress', label: 'PDF Studio' },
  { href: '/tools/dev/schema-codegen', label: 'Schema Codegen' },
] as const;

export default function WebAiWorkspace() {
  const { artifact } = useOpenedArtifact();
  const [sessions, setSessions] = useState<ChatSessionRecord[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>(() => `sess-${Date.now()}`);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [desktopRailOpen, setDesktopRailOpen] = useState<boolean>(true);
  const [railFilter, setRailFilter] = useState<string>('');
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [initialPrompt, setInitialPrompt] = useState<string>('');

  useEffect(() => {
    const loaded = loadChatSessions();
    setSessions(loaded);
    const savedActiveId = getActiveChatSessionId('web');
    if (savedActiveId && loaded.some((s) => s.id === savedActiveId)) {
      setActiveSessionId(savedActiveId);
    } else if (loaded[0]) {
      setActiveSessionId(loaded[0].id);
      setActiveChatSessionId('web', loaded[0].id);
    }
    void hydrateChatSessionsFromIdb().then((merged) => {
      if (merged.length > 0) {
        setSessions(merged);
        setActiveSessionId((cur) => {
          if (merged.some((s) => s.id === cur)) return cur;
          const next = merged[0].id;
          setActiveChatSessionId('web', next);
          return next;
        });
      }
    });
    const onHydrated = (ev: Event) => {
      const detail = (ev as CustomEvent<ChatSessionRecord[]>).detail;
      if (Array.isArray(detail)) setSessions(detail);
    };
    window.addEventListener(CHAT_SESSIONS_HYDRATED_EVENT, onHydrated);
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const q = (sp.get('prompt') || '').trim();
      if (q) setInitialPrompt(q);
    }
    return () => window.removeEventListener(CHAT_SESSIONS_HYDRATED_EVENT, onHydrated);
  }, []);

  useEffect(() => {
    setActiveChatSessionId('web', activeSessionId);
  }, [activeSessionId]);

  const currentSession = sessions.find((s) => s.id === activeSessionId);

  const visibleSessions = useMemo(() => {
    const nonEmpty = sessions.filter(
      (s) => s.messages.length > 0 || s.activeFiles.length > 0 || s.id === activeSessionId
    );
    const q = railFilter.trim().toLowerCase();
    if (!q) return nonEmpty;
    return nonEmpty.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [sessions, activeSessionId, railFilter]);

  const groupedSessions = useMemo(() => groupSessionsByDate(visibleSessions), [visibleSessions]);

  const handleNewChat = () => {
    const freshId = `sess-${Date.now()}`;
    setActiveSessionId(freshId);
    setActiveChatSessionId('web', freshId);
    setResetSignal((n) => n + 1);
  };

  const handleMessagesChange = useCallback(
    (messages: StoredChatMessage[], activeFiles: SavedAttachmentRef[]) => {
      const hasAttachment = activeFiles.length > 0 || Boolean(artifact?.file);
      if (messages.length === 0 && !hasAttachment) return;
      const existing = loadChatSessions().find((s) => s.id === activeSessionId);
      const firstUserText = messages.find((m) => m.role === 'user' && m.text.trim())?.text || '';
      const resolvedFiles = activeFiles.length ? activeFiles : existing?.activeFiles || [];
      const title =
        existing?.title && existing.title !== 'New conversation'
          ? existing.title
          : deriveChatTitle(firstUserText, resolvedFiles);
      const updated = upsertChatSession({
        id: activeSessionId,
        title,
        pinned: existing?.pinned ?? false,
        createdAt: existing?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
        messages,
        activeFiles: resolvedFiles,
      });
      setSessions(updated);
    },
    [activeSessionId, artifact]
  );

  const handleDeleteSession = (id: string) => {
    const { updated } = deleteChatSession(id);
    setSessions(updated);
    if (id === activeSessionId) {
      if (updated[0]) setActiveSessionId(updated[0].id);
      else handleNewChat();
    }
  };

  const handleExportSession = (sess: ChatSessionRecord) => {
    const md = exportChatAsMarkdown(sess);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sess.title.replace(/[^\w-]+/g, '_').slice(0, 40) || 'chat'}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="min-h-[calc(100dvh-4.5rem)] h-[calc(100dvh-4.5rem)] w-full flex overflow-hidden bg-base pb-[96px] lg:pb-0">
      {/* Desktop Session Sidebar */}
      {desktopRailOpen && (
        <aside
          aria-label="Workspace sessions"
          className="hidden lg:flex w-[256px] shrink-0 flex-col border-r border-line bg-surface/50"
        >
          <div className="h-12 px-3 border-b border-line-subtle flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="h-8 flex-1 px-2.5 rounded-lg border border-line bg-surface hover:border-line-hover text-xs font-medium text-content inline-flex items-center justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <span className="inline-flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                <span>New thread</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDesktopRailOpen(false)}
              aria-label="Collapse sessions sidebar"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-content-tertiary hover:text-content hover:bg-surface-elevated shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="px-2.5 pt-2.5 pb-1 shrink-0">
            <div className="h-8 px-2.5 rounded-lg border border-line bg-surface flex items-center gap-1.5 focus-within:border-line-focus transition-colors">
              <Search className="w-3 h-3 text-content-tertiary shrink-0" aria-hidden="true" />
              <input
                type="search"
                value={railFilter}
                onChange={(e) => setRailFilter(e.target.value)}
                placeholder="Search threads…"
                aria-label="Filter workspace threads"
                className="muxaro-bare-input w-full min-w-0 bg-transparent text-xs text-content placeholder:text-content-tertiary focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-4">
            {groupedSessions.length === 0 ? (
              <div className="px-2 py-4 text-[11px] text-content-tertiary leading-relaxed">
                Conversations save privately to your browser as you work.
              </div>
            ) : (
              groupedSessions.map((grp) => (
                <div key={grp.group} className="space-y-0.5">
                  <div className="px-2 pb-1 text-[11px] font-medium text-content-tertiary">
                    {grp.group}
                  </div>
                  <div className="space-y-0.5">
                    {grp.items.map((sess) => {
                      const active = sess.id === activeSessionId;
                      return (
                        <div
                          key={sess.id}
                          className={`group rounded-md border px-2 py-1.5 flex items-center justify-between gap-1.5 motion-safe:transition-[background-color,border-color,color] motion-safe:duration-150 ${
                            active
                              ? 'border-brand/15 bg-brand/[0.055] text-content'
                              : 'border-transparent text-content-secondary hover:bg-black/[0.035] dark:hover:bg-white/[0.045] hover:text-content'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setActiveSessionId(sess.id)}
                            aria-pressed={active}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
                          >
                            <span
                              aria-hidden="true"
                              className={`w-1 h-4 rounded-full shrink-0 motion-safe:transition-[background-color,transform] motion-safe:duration-150 ${
                                active ? 'bg-brand scale-y-100' : 'bg-transparent scale-y-50 group-hover:bg-black/20 dark:group-hover:bg-white/25'
                              }`}
                            />
                            <MessageSquare
                              className={`w-3.5 h-3.5 shrink-0 ${
                                active ? 'text-content' : 'text-content-tertiary'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="truncate text-xs font-medium">{sess.title}</span>
                          </button>
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                            <button
                              type="button"
                              onClick={() => handleExportSession(sess)}
                              aria-label={`Export ${sess.title}`}
                              className="p-1 rounded hover:bg-surface text-content-tertiary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                            >
                              <Download className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSession(sess.id)}
                              aria-label={`Delete ${sess.title}`}
                              className="p-1 rounded hover:bg-surface text-content-tertiary hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-2.5 border-t border-line-subtle space-y-1 shrink-0">
            <div className="px-2 pb-1 flex items-center justify-between text-[11px] font-medium text-content-tertiary">
              <span>Studios</span>
              <Link href="/tools" className="hover:text-content transition-colors">
                Directory
              </Link>
            </div>
            {RAIL_STUDIO_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group px-2 py-1.5 rounded-md hover:bg-surface-elevated flex items-center justify-between gap-2 text-xs text-content-secondary hover:text-content transition-colors"
              >
                <span className="truncate">{item.label}</span>
                <ArrowUpRight className="w-3 h-3 text-content-tertiary shrink-0 motion-safe:transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </aside>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <ChatWorkspace
          variant="embedded"
          sessionId={activeSessionId}
          initialMessages={currentSession?.messages}
          initialPrompt={initialPrompt}
          inspectorOpen={inspectorOpen}
          onToggleInspector={() => setInspectorOpen((v) => !v)}
          desktopRailOpen={desktopRailOpen}
          onToggleDesktopRail={() => setDesktopRailOpen((v) => !v)}
          onMessagesChange={handleMessagesChange}
          onOpenHistoryDrawer={() => setHistoryOpen(true)}
          onNewSession={handleNewChat}
          resetSignal={resetSignal}
        />
      </div>

      <TraceInspectorDrawer open={inspectorOpen} onClose={() => setInspectorOpen(false)} />

      <ChatHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={setActiveSessionId}
        onNewSession={handleNewChat}
        onDeleteSession={handleDeleteSession}
      />
    </div>
  );
}
