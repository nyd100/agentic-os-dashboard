"use client";

import React from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Circle,
  Clock,
  Cpu,
  DollarSign,
  FolderGit2,
  GitBranch,
  Layers,
  ListTodo,
  Loader2,
  MessageSquare,
  Network,
  Wrench,
  X,
} from "lucide-react";
import { formatDuration, formatRelativeAgo, useI18n } from "@/lib/i18n";
import type { AgentSession } from "@/lib/types";
import { formatTokensCompact, formatUsd, LaneBadge, PROVIDER_THEMES, ProviderIcon } from "./shared";

export default function SessionInspector({
  session,
  nowMs,
  onClose,
  onViewFlow,
}: {
  session: AgentSession | null;
  nowMs: number;
  onClose: () => void;
  onViewFlow?: (sessionId: string) => void;
}) {
  const { t, locale, dir } = useI18n();
  if (!session) return null;

  const theme = PROVIDER_THEMES[session.provider];
  const cacheDenom =
    session.tokens.input + session.tokens.cacheRead + session.tokens.cacheWrite;
  const cachePct =
    cacheDenom > 0 ? Math.round((session.tokens.cacheRead / cacheDenom) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm backdrop-fade" dir={dir}>
      <div className="absolute inset-0" onClick={onClose} />
      <aside className="drawer-panel relative z-10 flex h-full w-full max-w-2xl flex-col border-s border-white/10 bg-[#0b0d14] shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] p-5">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${theme.badgeBg}`}
            >
              <ProviderIcon id={session.provider} className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <LaneBadge lane={session.lane} />
                {session.model && (
                  <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[11px] text-zinc-300" dir="ltr">
                    {session.model}
                  </span>
                )}
              </div>
              <h2 className="text-base font-bold text-white leading-snug break-words">
                {session.title}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1">
                  <FolderGit2 className="h-3.5 w-3.5 text-zinc-500" />
                  <span dir="ltr">{session.project}</span>
                </span>
                {session.gitBranch && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-sky-300/80" dir="ltr">
                    <GitBranch className="h-3 w-3" />
                    {session.gitBranch}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-zinc-500" />
                  {formatRelativeAgo(session.lastActivityAt, nowMs, locale)} ({formatDuration(session.durationSec, locale)})
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onViewFlow && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewFlow(session.id);
                }}
                className="pressable inline-flex items-center gap-1.5 rounded-xl border border-blue-500/35 bg-blue-500/15 px-2.5 py-2 text-xs font-semibold text-blue-200 hover:bg-blue-500/25"
              >
                <Network className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.viewFlowTrace}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="pressable rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label={t.close}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Key Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
              <div className="text-[11px] text-zinc-400 flex items-center gap-1">
                <DollarSign className="h-3.5 w-3.5 text-emerald-400" />
                {t.estCostValue}
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-white">
                {formatUsd(session.estimatedCostUsd)}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
              <div className="text-[11px] text-zinc-400 flex items-center gap-1">
                <Cpu className="h-3.5 w-3.5 text-sky-400" />
                {t.totalTokens}
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-white">
                {formatTokensCompact(session.tokens.total)}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
              <div className="text-[11px] text-zinc-400 flex items-center gap-1">
                <Wrench className="h-3.5 w-3.5 text-amber-400" />
                {t.toolCallsLabel}
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-white">
                {session.toolCallsCount}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
              <div className="text-[11px] text-zinc-400 flex items-center gap-1">
                <Layers className="h-3.5 w-3.5 text-violet-400" />
                {t.cacheEfficiency}
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-white">
                {cachePct}%
              </div>
            </div>
          </div>

          {/* Token Breakdown */}
          {session.tokens.total > 0 && (
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
              <h3 className="text-xs font-semibold text-zinc-300 mb-3">{t.tokenBreakdown}</h3>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 text-xs">
                <div className="rounded-lg bg-black/35 p-2.5">
                  <div className="text-[10px] text-zinc-500">Input</div>
                  <div className="font-mono font-semibold text-zinc-200">
                    {formatTokensCompact(session.tokens.input)}
                  </div>
                </div>
                <div className="rounded-lg bg-black/35 p-2.5">
                  <div className="text-[10px] text-zinc-500">Output</div>
                  <div className="font-mono font-semibold text-zinc-200">
                    {formatTokensCompact(session.tokens.output)}
                  </div>
                </div>
                <div className="rounded-lg bg-black/35 p-2.5">
                  <div className="text-[10px] text-zinc-500">Cache Read</div>
                  <div className="font-mono font-semibold text-emerald-300">
                    {formatTokensCompact(session.tokens.cacheRead)}
                  </div>
                </div>
                <div className="rounded-lg bg-black/35 p-2.5">
                  <div className="text-[10px] text-zinc-500">Cache Write</div>
                  <div className="font-mono font-semibold text-amber-300">
                    {formatTokensCompact(session.tokens.cacheWrite)}
                  </div>
                </div>
                <div className="rounded-lg bg-black/35 p-2.5">
                  <div className="text-[10px] text-zinc-500">Reasoning</div>
                  <div className="font-mono font-semibold text-violet-300">
                    {formatTokensCompact(session.tokens.reasoning)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Task / Todo Progress Panel */}
          {session.todos && session.todos.length > 0 && (() => {
            const total = session.todos.length;
            const completed = session.todos.filter((td) => td.status === "completed").length;
            const inProgress = session.todos.filter((td) => td.status === "in_progress").length;
            const pending = total - completed - inProgress;
            const donePct = Math.round((completed / total) * 100);
            const progPct = Math.round((inProgress / total) * 100);
            return (
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.03] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-emerald-200 flex items-center gap-1.5">
                    <ListTodo className="h-4 w-4 text-emerald-400" />
                    {t.tasksProgress}
                  </h3>
                  <div className="flex items-center gap-2 font-mono text-[10px] tabular-nums">
                    <span className="text-emerald-300">{completed}✓</span>
                    {inProgress > 0 && <span className="text-sky-300">{inProgress}↻</span>}
                    {pending > 0 && <span className="text-slate-400">{pending}○</span>}
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-white font-bold">
                      {donePct}%
                    </span>
                  </div>
                </div>
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                  {donePct > 0 && (
                    <div className="h-full bg-emerald-400 transition-all" style={{ width: `${donePct}%` }} />
                  )}
                  {progPct > 0 && (
                    <div className="h-full bg-sky-400 transition-all" style={{ width: `${progPct}%` }} />
                  )}
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pe-1">
                  {session.todos.map((td) => (
                    <div
                      key={td.id}
                      className="flex items-start gap-2 rounded-lg border border-white/[0.05] bg-black/30 px-2.5 py-1.5 text-xs"
                    >
                      {td.status === "completed" ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : td.status === "in_progress" ? (
                        <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400 animate-spin" />
                      ) : (
                        <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                      )}
                      <span
                        className={`leading-relaxed break-words ${
                          td.status === "completed"
                            ? "text-slate-400 line-through"
                            : td.status === "in_progress"
                              ? "text-sky-100 font-medium"
                              : "text-zinc-200"
                        }`}
                      >
                        {td.content}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Subagent Hierarchy */}
          {session.subagents.length > 0 && (
            <div className="rounded-2xl border border-violet-500/20 bg-violet-500/[0.04] p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-violet-200 flex items-center gap-1.5">
                  <Bot className="h-4 w-4 text-violet-400" />
                  {t.subagentTree(session.subagents.length)}
                </h3>
              </div>
              <div className="space-y-2">
                {session.subagents.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-black/35 px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          sub.status === "active"
                            ? "bg-emerald-400 animate-pulse"
                            : "bg-zinc-500"
                        }`}
                      />
                      <span className="font-medium text-zinc-100">{sub.name}</span>
                      {sub.role && sub.role !== sub.name && (
                        <span className="text-[11px] text-zinc-500">({sub.role})</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-400">
                      <span>{t.toolsCount(sub.toolCalls)}</span>
                      {sub.tokens > 0 && <span>{formatTokensCompact(sub.tokens)} tok</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Top Tools */}
          {session.topTools.length > 0 && (
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
              <h3 className="text-xs font-semibold text-zinc-300 mb-3">{t.topToolsInSession}</h3>
              <div className="flex flex-wrap gap-2">
                {session.topTools.map((tool) => (
                  <span
                    key={tool.name}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 font-mono text-xs text-zinc-200"
                    dir="ltr"
                  >
                    <span>{tool.name}</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-sky-300">
                      {tool.count}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Recent Execution Timeline */}
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
            <h3 className="text-xs font-semibold text-zinc-300 mb-3 flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-sky-400" />
              {t.recentTimeline}
            </h3>
            {session.timeline.length === 0 ? (
              <p className="text-xs text-zinc-500">{t.noTimelineEvents}</p>
            ) : (
              <div className="space-y-2.5">
                {session.timeline.map((ev, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-white/[0.06] bg-black/35 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          ev.kind === "user"
                            ? "text-sky-300"
                            : ev.kind === "tool"
                              ? "text-amber-300 font-mono"
                              : ev.kind === "subagent"
                                ? "text-violet-300"
                                : ev.kind === "error"
                                  ? "text-rose-400"
                                  : "text-emerald-300"
                        }`}
                      >
                        {ev.kind === "error" && <AlertTriangle className="h-3.5 w-3.5" />}
                        {ev.label}
                      </span>
                      {ev.at && (
                        <span className="font-mono text-[10px] text-zinc-500" dir="ltr">
                          {new Date(ev.at).toLocaleTimeString(locale === "he" ? "he-IL" : "en-US", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                    </div>
                    {ev.detail && (
                      <p className="text-zinc-300 leading-relaxed break-words">{ev.detail}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
