"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  GitBranch,
  Layers,
  Sparkles,
  Wrench,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { AgentSession, ProviderId } from "@/lib/types";
import { formatTokensCompact, formatUsd, PROVIDER_THEMES, ProviderIcon } from "./shared";

export default function WorkflowIntelligenceView({
  sessions,
  nowMs,
  onSelectSession,
}: {
  sessions: AgentSession[];
  nowMs: number;
  onSelectSession: (s: AgentSession) => void;
}) {
  const { t, dir } = useI18n();
  const [hoveredSession, setHoveredSession] = useState<AgentSession | null>(null);

  // 1. KPI Metrics
  const kpis = useMemo(() => {
    const withSubs = sessions.filter((s) => s.subagents.length > 0).length;
    const totalSubs = sessions.reduce((sum, s) => sum + s.subagents.length, 0);
    const totalTools = sessions.reduce((sum, s) => sum + s.toolCallsCount, 0);
    const totalErrors = sessions.reduce((sum, s) => sum + s.errorCount, 0);

    // Parallel concurrency peak via sweep line
    const events: Array<{ t: number; d: number }> = [];
    for (const s of sessions) {
      const end = new Date(s.lastActivityAt).getTime() || nowMs;
      const start = s.startedAt ? new Date(s.startedAt).getTime() || end - 60_000 : end - Math.max(60, s.durationSec) * 1000;
      if (end > start) {
        events.push({ t: Math.min(start, end), d: 1 });
        events.push({ t: end, d: -1 });
      }
    }
    events.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.d - b.d));
    let cur = 0;
    let peak = 0;
    for (const e of events) {
      cur += e.d;
      if (cur > peak) peak = cur;
    }

    return {
      parallelPeak: Math.max(peak, sessions.filter((s) => s.lane === "active").length),
      delegationRate: sessions.length > 0 ? Math.round((withSubs / sessions.length) * 100) : 0,
      avgSubs: sessions.length > 0 ? Math.round((totalSubs / sessions.length) * 10) / 10 : 0,
      errorRatePct: totalTools > 0 ? Math.round((totalErrors / totalTools) * 1000) / 10 : 0,
    };
  }, [sessions, nowMs]);

  // 2. Gantt Concurrency Lanes (last 48h, packed greedily)
  const gantt = useMemo(() => {
    const windowMs = 48 * 3_600_000;
    const minT = nowMs - windowMs;
    const items = sessions
      .map((s) => {
        const end = Math.min(nowMs, new Date(s.lastActivityAt).getTime() || nowMs);
        const rawStart = s.startedAt ? new Date(s.startedAt).getTime() : end - Math.max(120, s.durationSec) * 1000;
        const start = Math.max(minT, Math.min(rawStart, end - 300_000));
        return { s, start, end };
      })
      .filter((x) => x.end > minT)
      .sort((a, b) => a.start - b.start)
      .slice(0, 24);

    const lanes: Array<Array<{ s: AgentSession; leftPct: number; widthPct: number }>> = [];
    const laneEnds: number[] = [];
    for (const item of items) {
      let laneIdx = laneEnds.findIndex((endMs) => endMs <= item.start);
      if (laneIdx === -1) {
        laneIdx = lanes.length;
        lanes.push([]);
        laneEnds.push(0);
      }
      const leftPct = Math.max(0, Math.min(96, ((item.start - minT) / windowMs) * 100));
      const widthPct = Math.max(3.2, Math.min(100 - leftPct, ((item.end - item.start) / windowMs) * 100));
      lanes[laneIdx].push({ s: item.s, leftPct, widthPct });
      laneEnds[laneIdx] = item.end;
    }
    return lanes.slice(0, 8);
  }, [sessions, nowMs]);

  // 3. Tool -> Tool Transition Flow
  const transitions = useMemo(() => {
    const map = new Map<string, { from: string; to: string; count: number }>();
    for (const s of sessions) {
      const toolSeq = (s.timeline || []).filter((e) => e.kind === "tool").map((e) => e.label);
      for (let i = 0; i < toolSeq.length - 1; i++) {
        const a = toolSeq[i];
        const b = toolSeq[i + 1];
        if (!a || !b) continue;
        const key = `${a}->${b}`;
        const prev = map.get(key);
        if (prev) prev.count++;
        else map.set(key, { from: a, to: b, count: 1 });
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 12);
  }, [sessions]);

  const maxTransition = Math.max(1, ...transitions.map((tr) => tr.count));

  // 4. Error Propagation by Provider + Hotspots
  const errorStats = useMemo(() => {
    const byProv = new Map<ProviderId, number>();
    for (const s of sessions) {
      if (s.errorCount > 0) {
        byProv.set(s.provider, (byProv.get(s.provider) || 0) + s.errorCount);
      }
    }
    const hotspots = [...sessions]
      .filter((s) => s.errorCount > 0)
      .sort((a, b) => b.errorCount - a.errorCount)
      .slice(0, 6);
    return {
      byProv: [...byProv.entries()].sort((a, b) => b[1] - a[1]),
      hotspots,
    };
  }, [sessions]);

  // 5. Session Complexity Scatter (Turns vs Cost)
  const scatter = useMemo(() => {
    const list = sessions.slice(0, 40);
    const maxTurns = Math.max(10, ...list.map((s) => s.turnsCount || 1));
    const maxCost = Math.max(0.5, ...list.map((s) => s.estimatedCostUsd || 0));
    const maxTok = Math.max(1000, ...list.map((s) => s.tokens.total || 0));
    return { list, maxTurns, maxCost, maxTok };
  }, [sessions]);

  return (
    <div className="space-y-4" dir={dir}>
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5">
          <div className="text-[11px] text-slate-400">{t.parallelPeak}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-sky-300 tabular-nums">{kpis.parallelPeak}</div>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5">
          <div className="text-[11px] text-slate-400">{t.delegationRate}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-violet-300 tabular-nums">{kpis.delegationRate}%</div>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5">
          <div className="text-[11px] text-slate-400">{t.avgSubagents}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-300 tabular-nums">{kpis.avgSubs}</div>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5">
          <div className="text-[11px] text-slate-400">{t.errorRate}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-rose-300 tabular-nums">{kpis.errorRatePct}%</div>
        </div>
      </div>

      {/* Parallel Concurrency Gantt */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Layers className="h-4 w-4 text-sky-400" />
            {t.concurrencyTitle}
          </h3>
          <span className="text-[10px] font-mono text-slate-400" dir="ltr">-48h → Now</span>
        </div>
        {gantt.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">{t.noFlowData}</p>
        ) : (
          <div className="space-y-1.5" dir="ltr">
            {gantt.map((lane, lIdx) => (
              <div key={lIdx} className="relative h-7 rounded-lg bg-white/[0.03] border border-white/[0.04] overflow-hidden">
                {lane.map(({ s, leftPct, widthPct }) => {
                  const theme = PROVIDER_THEMES[s.provider];
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelectSession(s)}
                      title={`${s.project}: ${s.title} (${formatUsd(s.estimatedCostUsd)})`}
                      className="pressable absolute top-1 bottom-1 rounded-md px-1.5 text-[9px] font-mono font-semibold text-white truncate flex items-center"
                      style={{
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                        backgroundColor: theme.accentHex,
                        opacity: 0.88,
                      }}
                    >
                      {s.project}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Tool -> Tool Execution Flow */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Wrench className="h-4 w-4 text-amber-400" />
            {t.toolFlowTitle}
          </h3>
          {transitions.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">{t.noTransitionsYet}</p>
          ) : (
            <div className="space-y-2">
              {transitions.map((tr) => (
                <div key={`${tr.from}-${tr.to}`} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]" dir="ltr">
                    <span className="inline-flex items-center gap-1.5 font-mono text-slate-200 truncate">
                      <span>{tr.from}</span>
                      <ArrowRight className="h-3 w-3 text-amber-400 shrink-0" />
                      <span>{tr.to}</span>
                    </span>
                    <span className="font-mono font-semibold text-amber-300 tabular-nums">{tr.count}×</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden" dir="ltr">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400"
                      style={{ width: `${Math.max(8, Math.round((tr.count / maxTransition) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Error Propagation Map */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-400" />
            {t.errorPropTitle}
          </h3>
          {errorStats.byProv.length === 0 ? (
            <div className="py-8 text-center text-xs text-emerald-300 flex flex-col items-center gap-2">
              <Sparkles className="h-6 w-6" />
              <span>0 errors across active sessions</span>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {errorStats.byProv.map(([pid, cnt]) => {
                  const theme = PROVIDER_THEMES[pid];
                  return (
                    <span
                      key={pid}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-mono ${theme.badgeBg} ${theme.badgeText}`}
                    >
                      <ProviderIcon id={pid} className="h-3.5 w-3.5" />
                      {theme.shortName}: {cnt}
                    </span>
                  );
                })}
              </div>
              <div className="space-y-1.5">
                {errorStats.hotspots.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelectSession(s)}
                    className="pressable flex w-full items-center justify-between gap-2 rounded-xl border border-rose-500/20 bg-rose-500/[0.05] px-3 py-2 text-start text-xs hover:bg-rose-500/10"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-white">{s.title}</div>
                      <div className="text-[10px] font-mono text-slate-400 truncate" dir="ltr">
                        {s.project} · {s.provider}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                      {s.errorCount} err
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Session Complexity Scatter (Interactive SVG) */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-emerald-400" />
            {t.complexityScatterTitle}
          </h3>
          {hoveredSession && (
            <span className="rounded-lg border border-white/15 bg-black/40 px-2.5 py-1 text-[11px] text-slate-200 truncate max-w-xs" dir="ltr">
              {hoveredSession.project}: {hoveredSession.turnsCount}t · {formatUsd(hoveredSession.estimatedCostUsd)} · {formatTokensCompact(hoveredSession.tokens.total)}
            </span>
          )}
        </div>
        <div className="overflow-x-auto rounded-xl border border-white/[0.06] bg-black/30 p-2" dir="ltr">
          <svg viewBox="0 0 640 220" className="w-full min-w-[460px] h-auto">
            {/* Axes */}
            <line x1="48" y1="20" x2="48" y2="185" stroke="#475569" strokeWidth="1" />
            <line x1="48" y1="185" x2="620" y2="185" stroke="#475569" strokeWidth="1" />
            <text x="12" y="105" fill="#94A3B8" fontSize="10" transform="rotate(-90 12 105)">Cost ($)</text>
            <text x="330" y="208" fill="#94A3B8" fontSize="10" textAnchor="middle">Turns</text>

            {scatter.list.map((s) => {
              const cx = 56 + ((s.turnsCount || 1) / scatter.maxTurns) * 550;
              const cy = 178 - ((s.estimatedCostUsd || 0) / scatter.maxCost) * 148;
              const r = 4.5 + Math.sqrt((s.tokens.total || 0) / scatter.maxTok) * 9;
              const color = PROVIDER_THEMES[s.provider].accentHex;
              return (
                <circle
                  key={s.id}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={color}
                  fillOpacity="0.68"
                  stroke="#FFFFFF"
                  strokeOpacity={hoveredSession?.id === s.id ? "0.95" : "0.25"}
                  strokeWidth={hoveredSession?.id === s.id ? "2" : "1"}
                  className="cursor-pointer transition-opacity hover:opacity-100"
                  onMouseEnter={() => setHoveredSession(s)}
                  onMouseLeave={() => setHoveredSession(null)}
                  onClick={() => onSelectSession(s)}
                />
              );
            })}
          </svg>
        </div>
      </section>
    </div>
  );
}
