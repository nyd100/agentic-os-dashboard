"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  ChevronDown,
  ChevronUp,
  FolderGit2,
  Network,
  Search,
  User,
  Wrench,
} from "lucide-react";
import { formatRelativeAgo, useI18n } from "@/lib/i18n";
import type { AgentSession, ProviderId, TimelineEvent } from "@/lib/types";
import { PROVIDER_THEMES, ProviderIcon } from "./shared";

interface GlobalFeedEvent extends TimelineEvent {
  uid: string;
  session: AgentSession;
  sortMs: number;
}

const KIND_META: Record<
  TimelineEvent["kind"],
  { badge: string; icon: React.ComponentType<{ className?: string }>; label: string }
> = {
  user: { badge: "bg-sky-500/15 text-sky-300 border-sky-500/30", icon: User, label: "USER" },
  assistant: { badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30", icon: Bot, label: "REPLY" },
  tool: { badge: "bg-amber-500/15 text-amber-300 border-amber-500/30", icon: Wrench, label: "TOOL" },
  subagent: { badge: "bg-violet-500/15 text-violet-300 border-violet-500/30", icon: Network, label: "SUBAGENT" },
  error: { badge: "bg-rose-500/20 text-rose-300 border-rose-500/35", icon: AlertTriangle, label: "ERROR" },
};

export default function ActivityFeedView({
  sessions,
  nowMs,
  onSelectSession,
  onViewFlow,
}: {
  sessions: AgentSession[];
  nowMs: number;
  onSelectSession: (s: AgentSession) => void;
  onViewFlow: (sessionId: string) => void;
}) {
  const { t, locale, dir } = useI18n();
  const [kindFilter, setKindFilter] = useState<"all" | TimelineEvent["kind"]>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(30);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const projects = useMemo(
    () => [...new Set(sessions.map((s) => s.project))].sort(),
    [sessions]
  );

  const allEvents = useMemo<GlobalFeedEvent[]>(() => {
    const out: GlobalFeedEvent[] = [];
    for (const s of sessions) {
      const baseMs = new Date(s.lastActivityAt).getTime() || 0;
      const list = s.timeline || [];
      list.forEach((ev, idx) => {
        const ms = ev.at ? new Date(ev.at).getTime() || baseMs : baseMs - (list.length - idx) * 1000;
        out.push({
          ...ev,
          uid: `${s.id}:${idx}`,
          session: s,
          sortMs: ms,
        });
      });
    }
    return out.sort((a, b) => b.sortMs - a.sortMs);
  }, [sessions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEvents.filter((e) => {
      if (kindFilter !== "all" && e.kind !== kindFilter) return false;
      if (projectFilter !== "all" && e.session.project !== projectFilter) return false;
      if (!q) return true;
      return (
        e.label.toLowerCase().includes(q) ||
        (e.detail || "").toLowerCase().includes(q) ||
        e.session.title.toLowerCase().includes(q) ||
        e.session.project.toLowerCase().includes(q)
      );
    });
  }, [allEvents, kindFilter, projectFilter, query]);

  const visible = filtered.slice(0, limit);

  return (
    <div className="space-y-4" dir={dir}>
      <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-400" />
            {t.activityFeedTitle}
            <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
              {filtered.length}
            </span>
          </h3>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {(
              [
                { id: "all", label: t.allEvents },
                { id: "tool", label: t.toolsOnly },
                { id: "subagent", label: t.subagentsOnly },
                { id: "error", label: t.errorsOnly },
                { id: "user", label: "User" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setKindFilter(f.id);
                  setLimit(30);
                }}
                className={`pressable rounded-lg border px-2 py-1 font-medium ${
                  kindFilter === f.id
                    ? "border-white/25 bg-white/15 text-white"
                    : "border-white/[0.07] bg-white/[0.03] text-slate-400 hover:text-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchSessionOrProject}
              className="w-full rounded-xl border border-white/10 bg-black/50 py-1.5 ps-8 pe-3 text-xs text-white placeholder:text-slate-500 focus:border-blue-500/50 focus:outline-none"
            />
          </div>
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-xl border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-blue-500/50 focus:outline-none"
          >
            <option value="all">{t.allProjects}</option>
            {projects.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-10 text-center text-sm text-slate-400">
          {t.activityFeedEmpty}
        </div>
      ) : (
        <div className="space-y-2">
          {visible.map((ev) => {
            const meta = KIND_META[ev.kind] || KIND_META.tool;
            const Icon = meta.icon;
            const theme = PROVIDER_THEMES[ev.session.provider as ProviderId];
            const open = expandedId === ev.uid;
            return (
              <div
                key={ev.uid}
                className={`rounded-2xl border transition-colors ${
                  ev.kind === "error"
                    ? "border-rose-500/25 bg-rose-500/[0.04]"
                    : "border-white/[0.07] bg-[#0c0e15]/95"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(open ? null : ev.uid)}
                  className="flex w-full items-center gap-2.5 p-3 text-start hover:bg-white/[0.02] rounded-2xl"
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${meta.badge}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-white">{ev.label}</span>
                      <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] border ${theme.badgeBg} ${theme.badgeText}`}>
                        <ProviderIcon id={ev.session.provider} className="h-2.5 w-2.5" />
                        {theme.shortName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 font-mono" dir="ltr">
                        <FolderGit2 className="h-2.5 w-2.5" />
                        {ev.session.project}
                      </span>
                    </div>
                    {ev.detail && (
                      <p className="mt-0.5 truncate text-[11px] text-slate-400 font-mono" dir="ltr">
                        {ev.detail}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                    {formatRelativeAgo(new Date(ev.sortMs).toISOString(), nowMs, locale)}
                  </span>
                  {open ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>

                {open && (
                  <div className="border-t border-white/[0.06] px-3.5 py-3 space-y-2.5 text-xs">
                    <div className="text-[11px] text-slate-300">
                      <span className="text-slate-400">Session: </span>
                      <span className="font-semibold text-white">{ev.session.title}</span>
                    </div>
                    {ev.detail && (
                      <pre
                        className="whitespace-pre-wrap break-all rounded-xl border border-white/[0.07] bg-black/40 p-2.5 font-mono text-[11px] text-slate-200 max-h-40 overflow-y-auto"
                        dir="ltr"
                      >
                        {ev.detail}
                      </pre>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectSession(ev.session)}
                        className="pressable rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
                      >
                        {t.jumpToSession}
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewFlow(ev.session.id)}
                        className="pressable inline-flex items-center gap-1 rounded-lg border border-blue-500/30 bg-blue-500/15 px-2.5 py-1 text-[11px] font-semibold text-blue-200 hover:bg-blue-500/25"
                      >
                        <Network className="h-3 w-3" />
                        {t.jumpToFlow}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {filtered.length > limit && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setLimit((prev) => prev + 30)}
            className="pressable rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            {t.loadMoreEvents} ({filtered.length - limit})
          </button>
        </div>
      )}
    </div>
  );
}
