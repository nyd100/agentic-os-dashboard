"use client";

import dynamic from "next/dynamic";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Calendar,
  Cpu,
  Database,
  DollarSign,
  Download,
  GitBranch,
  Info,
  Layers,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Wrench,
  Zap,
} from "lucide-react";
import { ALL_PROVIDERS } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import type { AgentSession, AnalyticsSummary, HistoryLakePayload, ProviderId } from "@/lib/types";
import { formatTokensCompact, formatUsd, PROVIDER_THEMES, ProviderIcon } from "./shared";

const HistoryLakeSection = dynamic(() => import("./HistoryLakeSection"), {
  ssr: false,
  loading: () => (
    <div className="h-32 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
  ),
});

function heatColor(val: number, max: number): string {
  if (val <= 0) return "bg-white/[0.04]";
  const r = val / Math.max(1, max);
  if (r > 0.75) return "bg-blue-400";
  if (r > 0.5) return "bg-blue-500/80";
  if (r > 0.25) return "bg-blue-500/45";
  return "bg-blue-500/22";
}

type TimeRange = "24h" | "7d" | "30d" | "90d" | "365d" | "all";

export default function AnalyticsView({
  analytics,
  sessions = [],
  enabledProviders,
  onSelectSession,
}: {
  analytics: AnalyticsSummary;
  sessions?: AgentSession[];
  enabledProviders?: ProviderId[];
  onSelectSession?: (s: AgentSession) => void;
}) {
  const { t, dir } = useI18n();
  const activeProviders: ProviderId[] =
    enabledProviders && enabledProviders.length > 0 ? enabledProviders : [...ALL_PROVIDERS];
  const monthlySubsUsd = Math.max(20, activeProviders.length * 20);
  const [range, setRange] = useState<TimeRange>("all");
  const [history, setHistory] = useState<HistoryLakePayload | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const historyEtagRef = useRef<string | null>(null);

  // Fetch Local History Lake once and share with HistoryLakeSection
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const headers: Record<string, string> = {};
        if (historyEtagRef.current) headers["If-None-Match"] = historyEtagRef.current;
        const res = await fetch("/api/history", { headers, cache: "no-store" });
        if (res.status === 304) {
          if (active) {
            setHistoryError(null);
            setHistoryLoading(false);
          }
          return;
        }
        if (res.status === 503) {
          if (active) setHistoryError(t.storageUnavailable);
          return;
        }
        if (res.ok) {
          const etag = res.headers.get("etag");
          if (etag) historyEtagRef.current = etag;
          const json = (await res.json()) as { history: HistoryLakePayload | null };
          if (active) {
            setHistory(json.history ?? null);
            setHistoryError(null);
          }
        } else if (active) {
          setHistoryError(t.loadingError);
        }
      } catch {
        if (active) setHistoryError(t.loadingError);
      } finally {
        if (active) setHistoryLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [t]);

  const isHistoryRange = range === "30d" || range === "90d" || range === "365d" || range === "all";

  const filteredSessions = useMemo(() => {
    if (range === "all") return sessions;
    const hours =
      range === "24h"
        ? 24
        : range === "7d"
          ? 24 * 7
          : range === "30d"
            ? 24 * 30
            : range === "90d"
              ? 24 * 90
              : 24 * 365;
    const cutoff = Date.now() - hours * 3_600_000;
    return sessions.filter((s) => new Date(s.lastActivityAt).getTime() >= cutoff);
  }, [sessions, range]);

  // Dynamic metrics: uses History Lake aggregates for 30d/90d/365d/all when available
  const viewMetrics = useMemo(() => {
    const emptyByProvider = (): AnalyticsSummary["byProvider"] => ({
      claude: { sessions: 0, active: 0, tokens: 0, estimatedCostUsd: 0, toolCalls: 0, subagents: 0 },
      codex: { sessions: 0, active: 0, tokens: 0, estimatedCostUsd: 0, toolCalls: 0, subagents: 0 },
      antigravity: { sessions: 0, active: 0, tokens: 0, estimatedCostUsd: 0, toolCalls: 0, subagents: 0 },
      cursor: { sessions: 0, active: 0, tokens: 0, estimatedCostUsd: 0, toolCalls: 0, subagents: 0 },
      "gemini-cli": { sessions: 0, active: 0, tokens: 0, estimatedCostUsd: 0, toolCalls: 0, subagents: 0 },
      opencode: { sessions: 0, active: 0, tokens: 0, estimatedCostUsd: 0, toolCalls: 0, subagents: 0 },
    });

    if (isHistoryRange && history && history.totalIndexedSessions > 0) {
      const byProvider = emptyByProvider();
      let cost = 0;
      let totalTok = 0;
      let errors = 0;
      let sessionsCount = 0;

      if (range === "all" && history.allTimeSummary) {
        const s = history.allTimeSummary;
        cost = s.totalCostUsd || 0;
        totalTok = s.totalTokens || 0;
        errors = s.totalErrors || 0;
        sessionsCount = s.totalSessions || history.totalIndexedSessions;
        for (const [pid, pv] of Object.entries(s.byProvider || {})) {
          const bp = byProvider[pid as ProviderId];
          if (bp && pv) {
            bp.sessions = pv.sessions || 0;
            bp.tokens = pv.tokens || 0;
            bp.estimatedCostUsd = pv.costUsd || 0;
          }
        }
        return {
          cost: Math.round(cost * 100) / 100,
          tokens: totalTok,
          output: analytics.totalTokens.output,
          reasoning: analytics.totalTokens.reasoning,
          cacheRead: analytics.totalTokens.cacheRead,
          cacheRatio: s.cacheHitPct ?? analytics.cacheHitRatioPct,
          subagents: analytics.totalSubagents,
          toolCalls: analytics.totalToolCalls,
          errors,
          byProvider,
          cacheSavingsUsd: Math.round(((analytics.totalTokens.cacheRead || 0) / 1_000_000) * 2.7 * 100) / 100,
          sessionsCount,
          fromHistory: true,
        };
      }

      const days = range === "30d" ? 30 : range === "90d" ? 90 : range === "365d" ? 365 : 99999;
      const cutoff = days >= 9999 ? "" : new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
      for (const row of history.dailyRollups || []) {
        if (cutoff && row.date < cutoff) continue;
        sessionsCount += row.sessions || 0;
        totalTok += row.tokens || 0;
        cost += row.costUsd || 0;
        errors += row.errors || 0;
        for (const [pid, pv] of Object.entries(row.byProvider || {})) {
          const bp = byProvider[pid as ProviderId];
          if (bp && pv) {
            bp.sessions += pv.sessions || 0;
            bp.tokens += pv.tokens || 0;
            bp.estimatedCostUsd += pv.costUsd || 0;
          }
        }
      }
      // Preserve live active/toolCalls/subagents counters per provider from current snapshot
      for (const pid of ALL_PROVIDERS) {
        const liveBp = analytics.byProvider[pid];
        if (liveBp && byProvider[pid]) {
          byProvider[pid].active = liveBp.active;
          byProvider[pid].toolCalls = liveBp.toolCalls;
          byProvider[pid].subagents = liveBp.subagents;
        }
      }
      return {
        cost: Math.round(cost * 100) / 100,
        tokens: totalTok,
        output: analytics.totalTokens.output,
        reasoning: analytics.totalTokens.reasoning,
        cacheRead: analytics.totalTokens.cacheRead,
        cacheRatio: history.allTimeSummary?.cacheHitPct ?? analytics.cacheHitRatioPct,
        subagents: analytics.totalSubagents,
        toolCalls: analytics.totalToolCalls,
        errors,
        byProvider,
        cacheSavingsUsd: Math.round(((analytics.totalTokens.cacheRead || 0) / 1_000_000) * 2.7 * 100) / 100,
        sessionsCount,
        fromHistory: true,
      };
    }

    if (range === "all") {
      const cacheSavingsUsd = Math.round(((analytics.totalTokens.cacheRead || 0) / 1_000_000) * 2.7 * 100) / 100;
      return {
        cost: analytics.totalEstimatedCostUsd,
        tokens: analytics.totalTokens.total,
        output: analytics.totalTokens.output,
        reasoning: analytics.totalTokens.reasoning,
        cacheRead: analytics.totalTokens.cacheRead,
        cacheRatio: analytics.cacheHitRatioPct,
        subagents: analytics.totalSubagents,
        toolCalls: analytics.totalToolCalls,
        errors: analytics.totalErrors,
        byProvider: analytics.byProvider,
        cacheSavingsUsd,
        sessionsCount: sessions.length,
        fromHistory: false,
      };
    }

    const byProvider = emptyByProvider();
    let cost = 0;
    let totalTok = 0;
    let output = 0;
    let reasoning = 0;
    let cacheRead = 0;
    let input = 0;
    let subagents = 0;
    let toolCalls = 0;
    let errors = 0;

    for (const s of filteredSessions) {
      cost += s.estimatedCostUsd || 0;
      totalTok += s.tokens.total || 0;
      output += s.tokens.output || 0;
      reasoning += s.tokens.reasoning || 0;
      cacheRead += s.tokens.cacheRead || 0;
      input += s.tokens.input || 0;
      subagents += s.subagents.length;
      toolCalls += s.toolCallsCount || 0;
      errors += s.errorCount || 0;
      const bp = byProvider[s.provider];
      if (bp) {
        bp.sessions += 1;
        if (s.lane === "active") bp.active += 1;
        bp.tokens += s.tokens.total || 0;
        bp.estimatedCostUsd += s.estimatedCostUsd || 0;
        bp.toolCalls += s.toolCallsCount || 0;
        bp.subagents += s.subagents.length;
      }
    }

    const cacheRatio =
      input + cacheRead > 0 ? Math.round((cacheRead / (input + cacheRead)) * 100) : 0;
    const cacheSavingsUsd = Math.round((cacheRead / 1_000_000) * 2.7 * 100) / 100;

    return {
      cost: Math.round(cost * 100) / 100,
      tokens: totalTok,
      output,
      reasoning,
      cacheRead,
      cacheRatio,
      subagents,
      toolCalls,
      errors,
      byProvider,
      cacheSavingsUsd,
      sessionsCount: filteredSessions.length,
      fromHistory: false,
    };
  }, [analytics, filteredSessions, range, sessions.length, isHistoryRange, history]);

  // 7-Day Multi-Agent Stacked Activity & Cost Chart
  const sevenDayStacked = useMemo(() => {
    const days: Array<{
      key: string;
      label: string;
      claude: number;
      codex: number;
      antigravity: number;
      cursor: number;
      "gemini-cli": number;
      opencode: number;
      totalCost: number;
      totalSessions: number;
    }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      days.push({
        key,
        label: i === 0 ? t.todayLabel : t.weekdayShort[d.getDay()],
        claude: 0,
        codex: 0,
        antigravity: 0,
        cursor: 0,
        "gemini-cli": 0,
        opencode: 0,
        totalCost: 0,
        totalSessions: 0,
      });
    }
    const map = new Map(days.map((d) => [d.key, d]));
    for (const s of sessions) {
      const k = (s.lastActivityAt || "").slice(0, 10);
      const bucket = map.get(k);
      if (!bucket) continue;
      if (s.provider in bucket) {
        bucket[s.provider] += 1;
      }
      bucket.totalSessions += 1;
      bucket.totalCost += s.estimatedCostUsd || 0;
    }
    return days;
  }, [sessions, t]);

  const maxStackedSessions = Math.max(1, ...sevenDayStacked.map((d) => d.totalSessions));
  const roiMultiplier =
    analytics.totalEstimatedCostUsd > 0
      ? Math.round((analytics.totalEstimatedCostUsd / monthlySubsUsd) * 10) / 10
      : 0;
  const netSavingsUsd = Math.max(0, analytics.totalEstimatedCostUsd - monthlySubsUsd);

  const exportReport = (format: "json" | "csv") => {
    const stamp = new Date().toISOString().slice(0, 10);
    let content = "";
    let mime = "application/json";
    if (format === "json") {
      content = JSON.stringify(
        { exportedAt: new Date().toISOString(), range, metrics: viewMetrics, sessions: filteredSessions },
        null,
        2
      );
    } else {
      mime = "text/csv;charset=utf-8";
      const header = "id,provider,project,model,lane,tokens,estimatedCostUsd,toolCalls,subagents,lastActivityAt";
      const rows = filteredSessions.map((s) =>
        [
          s.id,
          s.provider,
          `"${(s.project || "").replace(/"/g, '""')}"`,
          `"${(s.model || "").replace(/"/g, '""')}"`,
          s.lane,
          s.tokens.total,
          s.estimatedCostUsd.toFixed(4),
          s.toolCallsCount,
          s.subagents.length,
          s.lastActivityAt,
        ].join(",")
      );
      content = "\uFEFF" + [header, ...rows].join("\n");
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `agentic-os-analytics-${range}-${stamp}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxDailySessions = Math.max(1, ...analytics.dailyActivity.map((d) => d.sessions));
  const maxToolCount = Math.max(1, ...analytics.topTools.map((t) => t.count));
  const heatmap = analytics.hourlyHeatmap || [];
  const maxHeat = Math.max(1, ...heatmap.flat());
  const hotspots = analytics.errorHotspots || [];
  const wasteFindings = analytics.wasteCheckup || [];
  const branchCosts = analytics.byBranch || [];

  return (
    <div className="space-y-5 sm:space-y-6 text-start" dir={dir}>
      {/* Time-Range Filter + Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 px-3.5 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-300">{t.timeRange}</span>
          <div className="inline-flex flex-wrap rounded-xl border border-white/10 bg-black/50 p-0.5 text-xs">
            {(
              [
                { id: "24h", label: t.range24h },
                { id: "7d", label: t.range7d },
                { id: "30d", label: t.range30d },
                { id: "90d", label: t.range90d },
                { id: "365d", label: t.range365d },
                { id: "all", label: t.rangeAllTime },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`pressable rounded-lg px-2.5 py-1 font-medium ${
                  range === opt.id
                    ? "bg-white/15 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {viewMetrics.fromHistory && history?.dateRange?.earliest && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[10px] font-medium text-emerald-300">
              <Database className="h-3 w-3 shrink-0" />
              <span>{t.allTimeHistoryBanner}</span>
              <span className="hidden md:inline font-mono" dir="ltr">
                ({history.dateRange.earliest.slice(0, 10)} → {(history.dateRange.latest || "").slice(0, 10)})
              </span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => exportReport("csv")}
            className="pressable inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10"
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            {t.exportCsv}
          </button>
          <button
            type="button"
            onClick={() => exportReport("json")}
            className="pressable inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10"
          >
            <Download className="h-3.5 w-3.5 text-blue-400" />
            {t.exportJson}
          </button>
        </div>
      </div>

      {/* Subscription ROI & Prompt Cache Savings Card */}
      <div className="relative overflow-hidden rounded-2xl border border-emerald-500/25 bg-[#0c0e15]/95 p-4 sm:p-5 tabular-nums">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-emerald-500/12 via-transparent to-transparent" />
        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              {t.roiTitle}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {t.roiSubtitle(monthlySubsUsd, activeProviders.length)}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-4 shrink-0">
            <div className="rounded-xl border border-white/[0.07] bg-black/35 px-3 py-2 text-center">
              <div className="font-mono text-base sm:text-lg font-extrabold text-emerald-300">
                ×{roiMultiplier}
              </div>
              <div className="text-[10px] text-slate-400">{t.roiMultiplier}</div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-black/35 px-3 py-2 text-center">
              <div className="font-mono text-base sm:text-lg font-extrabold text-white">
                {formatUsd(netSavingsUsd)}
              </div>
              <div className="text-[10px] text-slate-400">{t.estSavings}</div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-black/35 px-3 py-2 text-center">
              <div className="font-mono text-base sm:text-lg font-extrabold text-blue-300">
                {formatUsd(viewMetrics.cacheSavingsUsd)}
              </div>
              <div className="text-[10px] text-slate-400">{t.cacheSavings}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Top KPI Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 tabular-nums">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-1.5 text-[11px] sm:text-xs text-slate-400">
            <span className="flex items-center gap-1.5 min-w-0">
              <DollarSign className="h-4 w-4 shrink-0 text-emerald-400" />
              <span className="truncate">{t.usageValueLabel(viewMetrics.sessionsCount)}</span>
            </span>
            <span
              title={t.costCoverageDesc}
              className="inline-flex shrink-0 cursor-help items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[9.5px] font-medium text-emerald-300"
            >
              <Info className="h-2.5 w-2.5" />
              <span className="hidden sm:inline">{t.costCoverageLabel}</span>
            </span>
          </div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-white">
            {formatUsd(viewMetrics.cost)}
          </div>
          <div className="mt-1 text-[10px] sm:text-[11px] text-slate-400 truncate">
            {t.todayPrefix} {formatUsd(analytics.todayEstimatedCostUsd)} ({analytics.todaySessions})
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400">
            <Cpu className="h-4 w-4 shrink-0 text-blue-400" />
            <span className="truncate">{t.totalTokens}</span>
          </div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-white">
            {formatTokensCompact(viewMetrics.tokens)}
          </div>
          <div className="mt-1 text-[10px] sm:text-[11px] text-slate-400 truncate">
            Out: {formatTokensCompact(viewMetrics.output)} · Think:{" "}
            {formatTokensCompact(viewMetrics.reasoning)}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400">
            <Layers className="h-4 w-4 shrink-0 text-orange-400" />
            <span className="truncate">{t.cacheEfficiency}</span>
          </div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-emerald-300">
            {viewMetrics.cacheRatio}%
          </div>
          <div className="mt-1 text-[10px] sm:text-[11px] text-slate-400 truncate">
            Read: {formatTokensCompact(viewMetrics.cacheRead)}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400">
            <Bot className="h-4 w-4 shrink-0 text-violet-400" />
            <span className="truncate">{t.subagentsAndTools}</span>
          </div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-white">
            {viewMetrics.subagents}
          </div>
          <div className="mt-1 text-[10px] sm:text-[11px] text-slate-400 truncate">
            {t.toolsAndErrors(viewMetrics.toolCalls, viewMetrics.errors)}
          </div>
        </div>
      </div>

      {/* 7-Day Multi-Agent Stacked Activity & Cost Chart */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-blue-400" />
            {t.dailyByAgentTitle}
          </h3>
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            {activeProviders.map((pid) => (
              <span key={pid} className={`inline-flex items-center gap-1 ${PROVIDER_THEMES[pid].badgeText}`}>
                <span className={`h-2 w-2 rounded-full ${PROVIDER_THEMES[pid].dotBg}`} />
                {pid === "codex" ? "GPT" : pid === "antigravity" ? "Google" : PROVIDER_THEMES[pid].shortName}
              </span>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4 tabular-nums">
          {sevenDayStacked.map((d) => {
            const totalPct = Math.max(d.totalSessions > 0 ? 12 : 4, Math.round((d.totalSessions / maxStackedSessions) * 100));
            const claudeShare = d.totalSessions > 0 ? (d.claude / d.totalSessions) * 100 : 0;
            const codexShare = d.totalSessions > 0 ? (d.codex / d.totalSessions) * 100 : 0;
            const agyShare = d.totalSessions > 0 ? (d.antigravity / d.totalSessions) * 100 : 0;
            const cursorShare = d.totalSessions > 0 ? (d.cursor / d.totalSessions) * 100 : 0;
            const geminiCliShare = d.totalSessions > 0 ? (d["gemini-cli"] / d.totalSessions) * 100 : 0;
            const opencodeShare = d.totalSessions > 0 ? (d.opencode / d.totalSessions) * 100 : 0;
            return (
              <div key={d.key} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="font-mono text-[10px] text-slate-400">
                  {d.totalCost > 0 ? formatUsd(d.totalCost) : d.totalSessions > 0 ? `${d.totalSessions}` : "—"}
                </span>
                <div className="w-full max-w-[36px] flex-1 flex items-end">
                  <div
                    className="w-full rounded-t-lg overflow-hidden flex flex-col-reverse bg-white/[0.04]"
                    style={{ height: `${totalPct}%` }}
                    title={`${d.key}: ${d.totalSessions} ${t.sessionsWord} (${formatUsd(d.totalCost)})`}
                  >
                    {claudeShare > 0 && <div className="w-full bg-orange-500" style={{ height: `${claudeShare}%` }} />}
                    {codexShare > 0 && <div className="w-full bg-blue-500" style={{ height: `${codexShare}%` }} />}
                    {agyShare > 0 && <div className="w-full bg-emerald-500" style={{ height: `${agyShare}%` }} />}
                    {cursorShare > 0 && <div className="w-full bg-violet-500" style={{ height: `${cursorShare}%` }} />}
                    {geminiCliShare > 0 && <div className="w-full bg-cyan-500" style={{ height: `${geminiCliShare}%` }} />}
                    {opencodeShare > 0 && <div className="w-full bg-pink-500" style={{ height: `${opencodeShare}%` }} />}
                  </div>
                </div>
                <span className="text-[10px] font-medium text-slate-300">{d.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Provider Comparison — Flat single-surface cards tinted by agent color */}
      <div
        className={`grid grid-cols-1 gap-3.5 tabular-nums ${
          activeProviders.length === 4 ? "md:grid-cols-2 xl:grid-cols-4" : activeProviders.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3"
        }`}
      >
        {activeProviders.map((pid) => {
          const p = viewMetrics.byProvider[pid] || { sessions: 0, active: 0, subagents: 0, toolCalls: 0, tokens: 0, estimatedCostUsd: 0 };
          const theme = PROVIDER_THEMES[pid];
          return (
            <div
              key={pid}
              className={`relative overflow-hidden rounded-2xl border ${theme.borderTint} bg-[#0c0e15]/95 p-4 sm:p-5`}
            >
              <div
                className={`pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b ${theme.glow}`}
              />
              <div className="relative flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border ${theme.badgeBg}`}
                  >
                    <ProviderIcon id={pid} />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">{theme.shortName}</div>
                    <div className="text-[11px] text-slate-400">
                      {p.sessions} {t.sessionsWord}
                    </div>
                  </div>
                </div>
                <span className={`font-mono text-base font-bold ${theme.metricText}`}>
                  {formatUsd(p.estimatedCostUsd)}
                </span>
              </div>
              <div className="relative grid grid-cols-3 divide-x rtl:divide-x-reverse divide-white/[0.06] border-t border-white/[0.06] pt-3 text-center text-xs">
                <div>
                  <div className={`font-mono font-bold ${theme.metricText}`}>{p.toolCalls}</div>
                  <div className="text-[10px] text-slate-400">{t.toolCallsLabel}</div>
                </div>
                <div>
                  <div className="font-mono font-bold text-white">{p.subagents}</div>
                  <div className="text-[10px] text-slate-400">{t.subagentsWord}</div>
                </div>
                <div>
                  <div className="font-mono font-bold text-slate-200">
                    {formatTokensCompact(p.tokens)}
                  </div>
                  <div className="text-[10px] text-slate-400">{t.tokensWord}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 24x7 Activity Heatmap + Error & Retry Radar */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* 24x7 Weekly Activity Heatmap */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Calendar className="h-4 w-4 text-blue-400" />
              {t.heatmapTitle}
            </h3>
            <span className="text-[11px] text-slate-400">{t.heatmapHint}</span>
          </div>

          {heatmap.length === 7 ? (
            <div className="overflow-x-auto no-scrollbar">
              <div className="min-w-[360px] space-y-1.5">
                <div className="flex items-center gap-1 ps-7 text-[9px] font-mono text-slate-400" dir="ltr">
                  {[0, 3, 6, 9, 12, 15, 18, 21].map((h) => (
                    <span key={h} className="flex-1 text-left">
                      {String(h).padStart(2, "0")}
                    </span>
                  ))}
                </div>
                {heatmap.map((row, dayIdx) => (
                  <div key={dayIdx} className="flex items-center gap-1.5">
                    <span className="w-7 shrink-0 text-[10px] font-medium text-slate-400 text-center">
                      {t.weekdayShort[dayIdx]}
                    </span>
                    <div className="flex-1 grid grid-cols-24 gap-0.5" dir="ltr">
                      {row.map((val, hr) => (
                        <div
                          key={hr}
                          title={t.heatmapTooltip(t.weekdayShort[dayIdx], String(hr).padStart(2, "0"), val)}
                          className={`h-3.5 rounded-[3px] transition-colors ${heatColor(val, maxHeat)}`}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-8 text-center">
              {t.noHeatmapData}
            </p>
          )}
        </div>

        {/* Error & Retry Radar */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-400" />
              {t.errorRadarTitle}
            </h3>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {t.totalErrorsCount(analytics.totalErrors)}
            </span>
          </div>

          {hotspots.length === 0 ? (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-5 text-center text-xs text-emerald-200">
              {t.noErrorsFound}
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {hotspots.map((h) => {
                const theme = PROVIDER_THEMES[h.provider];
                const matchingSession = sessions.find((s) => s.id === h.sessionId);
                return (
                  <button
                    key={h.sessionId}
                    type="button"
                    disabled={!matchingSession || !onSelectSession}
                    onClick={() => matchingSession && onSelectSession?.(matchingSession)}
                    className="pressable flex w-full items-center justify-between gap-2.5 rounded-xl border border-white/[0.07] bg-black/35 px-3 py-2.5 text-start text-xs hover:border-rose-500/35 disabled:cursor-default"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProviderIcon id={h.provider} className="h-4 w-4 shrink-0" />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-zinc-100">{h.title}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                          <span dir="ltr">{h.project}</span>
                          {h.repeatedTool && (
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-amber-300" dir="ltr">
                              {t.loopPrefix} {h.repeatedTool}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-end font-mono tabular-nums">
                      {h.errorCount > 0 ? (
                        <div className="inline-flex items-center gap-1 text-rose-300 font-bold">
                          <AlertTriangle className="h-3 w-3" />
                          {h.errorCount} ({h.errorRatePct}%)
                        </div>
                      ) : (
                        <span className={`text-[11px] ${theme.metricText}`}>{t.highToolLoad}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Daily Activity Chart + Top Tools */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-400" />
              {t.dailyActivityTitle}
            </h3>
            <span className="text-[11px] text-slate-400">
              {t.activeDaysCount(analytics.dailyActivity.length)}
            </span>
          </div>

          {analytics.dailyActivity.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">{t.noDailyData}</p>
          ) : (
            <div className="overflow-x-auto no-scrollbar pb-1">
              <div className="flex items-end gap-2 h-48 pt-6 min-w-[300px]">
                {analytics.dailyActivity.map((day) => {
                  const heightPct = Math.max(
                    10,
                    Math.round((day.sessions / maxDailySessions) * 100)
                  );
                  return (
                    <div
                      key={day.date}
                      className="group relative flex-1 min-w-[32px] flex flex-col items-center justify-end h-full"
                    >
                      <span className="mb-1 font-mono text-[10px] text-slate-300 tabular-nums">
                        {day.sessions}
                      </span>
                      <div className="pointer-events-none absolute -top-10 z-10 hidden whitespace-nowrap rounded-lg border border-white/15 bg-zinc-950 px-2.5 py-1.5 text-[10px] text-zinc-200 shadow-xl group-hover:block">
                        <div className="font-mono font-semibold text-white">{day.date}</div>
                        <div>
                          {day.sessions} {t.sessionsWord} · {t.toolsCount(day.toolCalls)} · {formatUsd(day.costUsd)}
                        </div>
                      </div>
                      <div
                        className="w-full max-w-[34px] rounded-t-lg bg-gradient-to-t from-blue-600/85 to-sky-400/90 transition-colors group-hover:from-orange-500 group-hover:to-amber-300"
                        style={{ height: `${heightPct}%` }}
                      />
                      <span className="mt-1.5 font-mono text-[10px] text-slate-400 tabular-nums" dir="ltr">
                        {day.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Top Tools Leaderboard — GPU-accelerated bars */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Wrench className="h-4 w-4 text-orange-400" />
              {t.topToolsTitle}
            </h3>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {t.callsCount(analytics.totalToolCalls)}
            </span>
          </div>

          <div className="space-y-2.5">
            {analytics.topTools.map((tool) => {
              const scaleX = Math.max(0.06, Math.min(1, tool.count / maxToolCount));
              const theme = tool.provider ? PROVIDER_THEMES[tool.provider] : null;
              return (
                <div key={tool.name} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-zinc-200 truncate" dir="ltr">
                      {tool.name}
                    </span>
                    <span className={`font-mono font-semibold shrink-0 tabular-nums ${theme?.metricText || "text-slate-300"}`}>
                      {tool.count}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className={`h-full w-full rounded-full gpu-bar-fill ${
                        theme?.barClass || "ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-blue-500 to-sky-400"
                      }`}
                      style={{ transform: `scaleX(${scaleX})` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Token Waste Checkup & Cost by Git Branch */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Token Waste Checkup (Tokai + codeburn inspired) */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-400" />
              {t.wasteTitle}
            </h3>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {t.wasteFoundCount(wasteFindings.length)}
            </span>
          </div>

          {wasteFindings.length === 0 ? (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-5 text-center text-xs text-emerald-200">
              {t.wasteClean}
            </div>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto">
              {wasteFindings.map((w) => {
                const badgeCls =
                  w.severity === "high"
                    ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                    : w.severity === "medium"
                      ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                      : "border-sky-500/35 bg-sky-500/15 text-sky-300";
                const badgeLabel =
                  w.severity === "high"
                    ? t.wasteHigh
                    : w.severity === "medium"
                      ? t.wasteMedium
                      : t.wasteTip;
                return (
                  <div
                    key={w.id}
                    className="rounded-xl border border-white/[0.07] bg-black/35 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badgeCls}`}>
                          {badgeLabel}
                        </span>
                        <span className="font-semibold text-zinc-100 truncate">{w.title}</span>
                      </div>
                      {w.metric && (
                        <span className="shrink-0 font-mono text-[10px] text-amber-300 tabular-nums" dir="ltr">
                          {w.metric}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{w.detail}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Cost Attribution by Git Branch */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-sky-400" />
              {t.byBranchTitle}
            </h3>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {branchCosts.length}
            </span>
          </div>

          {branchCosts.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">{t.noBranchData}</p>
          ) : (
            <div className="overflow-x-auto tabular-nums max-h-64 overflow-y-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400">
                    <th className="pb-2 font-medium">{t.colBranch}</th>
                    <th className="pb-2 font-medium">{t.colProject}</th>
                    <th className="pb-2 font-medium">{t.colSessions}</th>
                    <th className="pb-2 font-medium">{t.colTokens}</th>
                    <th className="pb-2 font-medium">{t.colCost}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {branchCosts.map((b) => (
                    <tr key={`${b.project}:${b.branch}`} className="hover:bg-white/[0.02]">
                      <td className="py-2 font-mono text-sky-300 max-w-[140px] truncate" dir="ltr">
                        {b.branch}
                      </td>
                      <td className="py-2 text-slate-300 max-w-[110px] truncate" dir="ltr">
                        {b.project}
                      </td>
                      <td className="py-2 font-mono text-slate-300">{b.sessions}</td>
                      <td className="py-2 font-mono text-slate-300">{formatTokensCompact(b.tokens)}</td>
                      <td className="py-2 font-mono font-semibold text-emerald-300">
                        {formatUsd(b.estimatedCostUsd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Model Breakdown */}
      {analytics.byModel.length > 0 && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
          <h3 className="text-sm font-bold text-white mb-4">{t.byModelTitle}</h3>

          <div className="space-y-2.5 sm:hidden tabular-nums">
            {analytics.byModel.map((m) => {
              const theme = PROVIDER_THEMES[m.provider];
              return (
                <div
                  key={`${m.provider}-${m.model}`}
                  className={`rounded-xl border ${theme.borderTint} bg-black/30 p-3 text-xs`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${theme.badgeBg} ${theme.badgeText}`}>
                      {theme.shortName}
                    </span>
                    <span className={`font-mono font-bold ${theme.metricText}`}>
                      {formatUsd(m.estimatedCostUsd)}
                    </span>
                  </div>
                  <div className="font-mono text-zinc-200 truncate" dir="ltr">
                    {m.model}
                  </div>
                  <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-400 font-mono">
                    <span>{m.sessions} {t.sessionsWord}</span>
                    <span>•</span>
                    <span>{formatTokensCompact(m.tokens)} {t.tokensWord}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden sm:block overflow-x-auto tabular-nums">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-slate-400">
                  <th className="pb-2.5 font-medium">{t.colModel}</th>
                  <th className="pb-2.5 font-medium">{t.colProvider}</th>
                  <th className="pb-2.5 font-medium">{t.colSessions}</th>
                  <th className="pb-2.5 font-medium">{t.colTokens}</th>
                  <th className="pb-2.5 font-medium">{t.colCost}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {analytics.byModel.map((m) => {
                  const theme = PROVIDER_THEMES[m.provider];
                  return (
                    <tr key={`${m.provider}-${m.model}`} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 font-mono text-zinc-200" dir="ltr">
                        {m.model}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${theme.badgeBg} ${theme.badgeText}`}
                        >
                          {theme.shortName}
                        </span>
                      </td>
                      <td className="py-2.5 font-mono text-slate-300">{m.sessions}</td>
                      <td className="py-2.5 font-mono text-slate-300">
                        {formatTokensCompact(m.tokens)}
                      </td>
                      <td className={`py-2.5 font-mono font-semibold ${theme.metricText}`}>
                        {formatUsd(m.estimatedCostUsd)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Multi-Year Local History Lake (shared single fetch) */}
      <HistoryLakeSection
        history={history}
        loading={historyLoading}
        error={historyError}
        enabledProviders={activeProviders}
      />
    </div>
  );
}
