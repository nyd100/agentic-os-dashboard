"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  FolderGit2,
  GitBranch,
  Loader2,
  Wrench,
} from "lucide-react";
import { formatRelativeAgo, useI18n } from "@/lib/i18n";
import type { AgentSession, SessionLane } from "@/lib/types";
import { formatTokensCompact, formatUsd, PROVIDER_THEMES, ProviderIcon } from "./shared";

function SessionCard({
  session,
  nowMs,
  onSelect,
}: {
  session: AgentSession;
  nowMs: number;
  onSelect: () => void;
}) {
  const { locale } = useI18n();
  const theme = PROVIDER_THEMES[session.provider];
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full text-start rounded-xl border ${theme.borderTint} bg-[#10131d]/90 p-3.5 transition-all hover:bg-[#141826] active:scale-[0.99] ${theme.borderHover} shadow-sm`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${theme.badgeBg} ${theme.badgeText}`}
        >
          <ProviderIcon id={session.provider} className="h-3 w-3" />
          {theme.shortName}
        </span>
        <span className="text-[11px] text-zinc-500">
          {formatRelativeAgo(session.lastActivityAt, nowMs, locale)}
        </span>
      </div>

      <div className="text-xs font-semibold text-zinc-100 line-clamp-2 leading-relaxed">
        {session.title}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
        <span className="inline-flex items-center gap-1 truncate max-w-[160px]">
          <FolderGit2 className="h-3 w-3 shrink-0 text-zinc-500" />
          <span className="truncate" dir="ltr">
            {session.project}
          </span>
        </span>
        {session.gitBranch && (
          <span
            className="inline-flex items-center gap-1 font-mono text-[10px] text-sky-300/80 truncate max-w-[110px]"
            dir="ltr"
          >
            <GitBranch className="h-3 w-3 shrink-0" />
            {session.gitBranch}
          </span>
        )}
      </div>

      {session.todos && session.todos.length > 0 && (() => {
        const done = session.todos.filter((td) => td.status === "completed").length;
        const total = session.todos.length;
        const inProg = session.todos.filter((td) => td.status === "in_progress").length;
        const donePct = Math.round((done / total) * 100);
        const progPct = Math.round((inProg / total) * 100);
        return (
          <div className="mt-2 flex items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 tabular-nums">
              <CheckCircle2 className="h-2.5 w-2.5" />
              {done}/{total}
            </span>
            <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
              {donePct > 0 && (
                <div className="h-full bg-emerald-400" style={{ width: `${donePct}%` }} />
              )}
              {progPct > 0 && (
                <div className="h-full bg-sky-400" style={{ width: `${progPct}%` }} />
              )}
            </div>
          </div>
        );
      })()}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-[11px]">
        <div className="flex items-center gap-2.5 text-zinc-400 font-mono">
          <span className="inline-flex items-center gap-1">
            <Wrench className="h-3 w-3 text-zinc-500" />
            {session.toolCallsCount}
          </span>
          {session.subagents.length > 0 && (
            <span className="inline-flex items-center gap-1 text-violet-300">
              <Bot className="h-3 w-3" />
              {session.subagents.length}
            </span>
          )}
          {session.tokens.total > 0 && <span>{formatTokensCompact(session.tokens.total)}</span>}
        </div>
        {session.estimatedCostUsd > 0 && (
          <span className={`font-mono font-semibold ${theme.metricText}`}>
            {formatUsd(session.estimatedCostUsd)}
          </span>
        )}
      </div>
    </button>
  );
}

export default function KanbanBoard({
  sessions,
  nowMs,
  initialLane,
  onSelectSession,
}: {
  sessions: AgentSession[];
  nowMs: number;
  initialLane?: SessionLane | "all";
  onSelectSession: (s: AgentSession) => void;
}) {
  const { t, dir } = useI18n();
  const [mobileLane, setMobileLane] = useState<SessionLane | "all">(initialLane ?? "all");

  const lanes: Array<{
    id: SessionLane;
    title: string;
    shortTitle: string;
    subtitle: string;
    accent: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "active",
      title: t.laneActiveTitle,
      shortTitle: t.laneActiveShort,
      subtitle: t.laneActiveSub,
      accent: "border-emerald-500/30 bg-emerald-500/[0.06]",
      icon: <Loader2 className="h-4 w-4 text-emerald-400 animate-spin" />,
    },
    {
      id: "waiting",
      title: t.laneWaitingTitle,
      shortTitle: t.laneWaitingShort,
      subtitle: t.laneWaitingSub,
      accent: "border-amber-500/30 bg-amber-500/[0.06]",
      icon: <Clock className="h-4 w-4 text-amber-400" />,
    },
    {
      id: "needs_attention",
      title: t.laneAttentionTitle,
      shortTitle: t.laneAttentionShort,
      subtitle: t.laneAttentionSub,
      accent: "border-rose-500/30 bg-rose-500/[0.06]",
      icon: <AlertTriangle className="h-4 w-4 text-rose-400" />,
    },
    {
      id: "completed",
      title: t.laneCompletedTitle,
      shortTitle: t.laneCompletedShort,
      subtitle: t.laneCompletedSub,
      accent: "border-white/10 bg-white/[0.03]",
      icon: <CheckCircle2 className="h-4 w-4 text-zinc-400" />,
    },
  ];

  React.useEffect(() => {
    if (initialLane) setMobileLane(initialLane);
  }, [initialLane]);

  const visibleMobileLanes =
    mobileLane === "all"
      ? lanes.filter((l) => sessions.some((s) => s.lane === l.id))
      : lanes.filter((l) => l.id === mobileLane);
  const mobileLanesToRender = visibleMobileLanes.length > 0 ? visibleMobileLanes : [lanes[0]];

  return (
    <div dir={dir}>
      {/* Mobile Lane Switcher (< md): "All" + 4 color-coded Kanban lanes */}
      <div className="md:hidden space-y-3">
        <div className="grid grid-cols-5 gap-1 rounded-2xl border border-white/[0.08] bg-[#0b0d14] p-1.5">
          <button
            type="button"
            onClick={() => setMobileLane("all")}
            className={`pressable flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 px-1 text-[10.5px] font-semibold transition ${
              mobileLane === "all"
                ? "bg-blue-500/20 text-blue-200 ring-1 ring-inset ring-blue-500/40"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <span>{t.all}</span>
            <span className="font-mono text-[10px] tabular-nums">{sessions.length}</span>
          </button>
          {lanes.map((lane) => {
            const count = sessions.filter((s) => s.lane === lane.id).length;
            const selected = mobileLane === lane.id;
            return (
              <button
                key={lane.id}
                type="button"
                onClick={() => setMobileLane(lane.id)}
                className={`pressable flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 px-1 text-[10.5px] font-medium transition ${
                  selected
                    ? "bg-white/15 text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <span className="truncate max-w-full">{lane.shortTitle}</span>
                <span className="font-mono text-[10px] text-zinc-300 tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-3">
          {mobileLanesToRender.map((laneObj) => {
            const laneItems = sessions.filter((s) => s.lane === laneObj.id);
            return (
              <div
                key={laneObj.id}
                className="rounded-2xl border border-white/[0.08] bg-[#0b0d14]/90 overflow-hidden"
              >
                <div className={`border-b px-4 py-3 ${laneObj.accent}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {laneObj.icon}
                      <h3 className="text-sm font-bold text-white">{laneObj.title}</h3>
                    </div>
                    <span className="rounded-full border border-white/10 bg-black/40 px-2.5 py-0.5 font-mono text-xs text-zinc-200 tabular-nums">
                      {laneItems.length}
                    </span>
                  </div>
                </div>
                <div className="space-y-2.5 p-3">
                  {laneItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/[0.07] py-8 text-center text-xs text-zinc-500">
                      {t.emptyLane}
                    </div>
                  ) : (
                    laneItems.map((session) => (
                      <SessionCard
                        key={session.id}
                        session={session}
                        nowMs={nowMs}
                        onSelect={() => onSelectSession(session)}
                      />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Desktop / Tablet 4-column Kanban (md+) */}
      <div className="hidden md:grid md:grid-cols-2 xl:grid-cols-4 gap-4">
        {lanes.map((lane) => {
          const items = sessions.filter((s) => s.lane === lane.id);
          return (
            <div
              key={lane.id}
              className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#0b0d14]/90 overflow-hidden"
            >
              <div className={`border-b px-4 py-3.5 ${lane.accent}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {lane.icon}
                    <h3 className="text-sm font-bold text-white">{lane.title}</h3>
                  </div>
                  <span className="rounded-full border border-white/10 bg-black/40 px-2.5 py-0.5 font-mono text-xs font-semibold text-zinc-200">
                    {items.length}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">{lane.subtitle}</p>
              </div>

              <div className="flex-1 space-y-2.5 p-3 max-h-[680px] overflow-y-auto">
                {items.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/[0.07] py-10 text-center text-xs text-zinc-500">
                    {t.emptyLane}
                  </div>
                ) : (
                  items.map((session) => (
                    <SessionCard
                      key={session.id}
                      session={session}
                      nowMs={nowMs}
                      onSelect={() => onSelectSession(session)}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
