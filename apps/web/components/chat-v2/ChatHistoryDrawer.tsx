'use client';

import React, { useMemo, useState } from 'react';
import { Download, MessageSquare, Plus, Search, Trash2 } from 'lucide-react';
import { BottomSheet } from '@/components/ds';
import { exportChatAsMarkdown, groupSessionsByDate } from '@/lib/ai/chat-history';
import type { ChatSessionRecord } from '@/lib/ai/types';

export interface ChatHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  sessions: ChatSessionRecord[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onDeleteSession: (id: string) => void;
}

export default function ChatHistoryDrawer({
  open,
  onClose,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  onDeleteSession,
}: ChatHistoryDrawerProps) {
  const [filter, setFilter] = useState('');

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [sessions, filter]);

  const groups = useMemo(() => groupSessionsByDate(filtered), [filtered]);

  const handleExport = (sess: ChatSessionRecord) => {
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
    <BottomSheet
      open={open}
      onClose={onClose}
      overlayId="v2-chat-history-drawer"
      title="Conversations"
      subtitle={`${sessions.length} saved on this device`}
      footer={
        <button
          type="button"
          onClick={() => {
            onNewSession();
            onClose();
          }}
          className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-brand text-brand-fg text-xs font-semibold inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New Conversation</span>
        </button>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-elevated border border-line">
          <Search className="w-4 h-4 text-content-tertiary shrink-0" aria-hidden="true" />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search saved chats…"
            aria-label="Search conversation history"
            className="flex-1 min-w-0 bg-transparent text-xs text-content placeholder:text-content-tertiary focus:outline-none"
          />
        </div>

        {groups.length === 0 ? (
          <div className="py-10 text-center text-xs text-content-secondary">
            No conversations yet. Start a prompt to save history locally.
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map((grp) => (
              <div key={grp.group} className="space-y-1.5">
                <div className="px-1 text-xs font-semibold text-content-tertiary">
                  {grp.group}
                </div>
                <div className="space-y-1">
                  {grp.items.map((sess) => {
                    const active = sess.id === activeSessionId;
                    return (
                      <div
                        key={sess.id}
                        className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${
                          active
                            ? 'bg-brand/10 border-brand/35'
                            : 'bg-surface-elevated border-line hover:border-line-hover'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectSession(sess.id);
                            onClose();
                          }}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg"
                        >
                          <MessageSquare
                            className={`w-4 h-4 shrink-0 ${active ? 'text-brand' : 'text-content-tertiary'}`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-content truncate">{sess.title}</div>
                            <div className="text-[11px] text-content-secondary tabular-nums">
                              {sess.messages.length} messages
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleExport(sess)}
                            aria-label={`Export ${sess.title} as Markdown`}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-content-tertiary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSession(sess.id)}
                            aria-label={`Delete ${sess.title}`}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-content-tertiary hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
