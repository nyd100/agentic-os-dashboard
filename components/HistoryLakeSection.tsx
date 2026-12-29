"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Database,
  FileCode2,
  Search,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { ALL_PROVIDERS } from "@/lib/config";
import { formatDuration, useI18n } from "@/lib/i18n";
import type { HistoryLakePayload, ProviderId } from "@/lib/types";
import { formatTokensCompact, formatUsd, PROVIDER_THEMES, ProviderIcon } from "./shared";

type HeatMetric = "sessions" | "cost" | "tokens";
type TrendDays = 30 | 90 | 365 | "all";
type SortKey = "totalCostUsd" | "sessions" | "costPerTurn" | "cacheHitPct" | "errorRatePct";

const ARCHIVE_PAGE_SIZE = 25;

function cellColor(val: number, max: number): string {
  if (val <= 0) return "bg-white/[0.05]";
  const r = val / Math.max(1e-6, max);
  if (r > 0.75) return "bg-emerald-400";
  if (r > 0.5) return "bg-emerald-500/80";
  if (r > 0.25) return "bg-emerald-500/45";
  return "bg-emerald-500/22";
}

function getIsoWeekKey(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr.slice(0, 7);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - day + 1);
  return d.toISOString().slice(0, 10);
}

export default function HistoryLakeSection({
  history: controlledHistory,
  loading: controlledLoading,
  error: controlledError,
  enabledProviders,
}: {
  history?: HistoryLakePayload | null;
  loading?: boolean;
  error?: string | null;
  enabledProviders?: ProviderId[];
}) {
  const { t, dir, locale } = useI18n();
  const visibleProviderList: ProviderId[] =
    enabledProviders && enabledProviders.length > 0 ? enabledProviders : [...ALL_PROVIDERS];
  const isControlled = controlledHistory !== undefined;
  const [internalData, setInternalData] = useState<HistoryLakePayload | null>(null);
  const [internalLoading, setInternalLoading] = useState(!isControlled);
  const [internalError, setInternalError] = useState<string | null>(null);
  const [metric, setMetric] = useState<HeatMetric>("sessions");
  const [trendDays, setTrendDays] = useState<TrendDays>(90);
  const [sortBy, setSortBy] = useState<SortKey>("totalCostUsd");
  const [search, setSearch] = useState("");
  const [provFilter, setProvFilter] = useState<"all" | ProviderId>("all");
  const [page, setPage] = useState(1);
  const etagRef = useRef<string | null>(null);

  useEffect(() => {
    if (isControlled) return;
    let active = true;
    const load = async () => {
      try {
        const headers: Record<string, string> = {};
        if (etagRef.current) headers["If-None-Match"] = etagRef.current;
        const res = await fetch("/api/history", { headers, cache: "no-store" });
        if (res.status === 304) {
          if (active) setInternalError(null);
          setInternalLoading(false);
          return;
        }
        if (res.status === 503) {
          if (active) setInternalError(t.storageUnavailable);
          return;
        }
        if (res.ok) {
          const etag = res.headers.get("etag");
          if (etag) etagRef.current = etag;
          const json = (await res.json()) as { history: HistoryLakePayload | null };
          if (active) {
            setInternalData(json.history ?? null);
            setInternalError(null);
          }
        } else if (active) {
          setInternalError(t.loadingError);
        }
      } catch {
        if (active) setInternalError(t.loadingError);
      } finally {
        if (active) setInternalLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [isControlled, t]);

  const data = isControlled ? controlledHistory : internalData;
  const loading = isControlled ? Boolean(controlledLoading) : internalLoading;
  const error = isControlled ? (controlledError ?? null) : internalError;

  const dayLookup = useMemo(() => {
    const map = new Map<string, HistoryLakePayload["dailyRollups"][number]>();
    for (const d of data?.dailyRollups || []) map.set(d.date, d);
    return map;
  }, [data]);

  // 52-week grid ending today (364 cells)
  const heatmapCells = useMemo(() => {
    const cells: Array<{ date: string; val: number; sessions: number; cost: number; tokens: number }> = [];
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    for (let i = 363; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400_000);
      const iso = d.toISOString().slice(0, 10);
      const row = dayLookup.get(iso);
      const sessions = row?.sessions || 0;
      const cost = row?.costUsd || 0;
      const tokens = row?.tokens || 0;
      const val = metric === "cost" ? cost : metric === "tokens" ? tokens : sessions;
      cells.push({ date: iso, val, sessions, cost, tokens });
    }
    return cells;
  }, [dayLookup, metric]);

  const maxHeat = useMemo(() => Math.max(1, ...heatmapCells.map((c) => c.val)), [heatmapCells]);

  const trendData = useMemo(() => {
    const rows = data?.dailyRollups || [];
    const filtered =
      trendDays === "all"
        ? rows
        : rows.filter((r) => {
            const cutoff = new Date(Date.now() - trendDays * 86400_000).toISOString().slice(0, 10);
            return r.date >= cutoff;
          });
    // Group weekly when range exceeds 120 days so full multi-month/year span fits cleanly
    if (filtered.length <= 120) {
      return filtered.map((r) => ({
        key: r.date,
        label: r.date,
        sessions: r.sessions,
        costUsd: r.costUsd || 0,
      }));
    }
    const buckets = new Map<string, { key: string; label: string; sessions: number; costUsd: number }>();
    for (const r of filtered) {
      const wk = getIsoWeekKey(r.date);
      const cur = buckets.get(wk) || { key: wk, label: `W/${wk}`, sessions: 0, costUsd: 0 };
      cur.sessions += r.sessions;
      cur.costUsd += r.costUsd || 0;
      buckets.set(wk, cur);
    }
    return [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [data, trendDays]);

  const trendGroupedWeekly = useMemo(() => {
    const rows = data?.dailyRollups || [];
    if (trendDays === "all") return rows.length > 120;
    const cutoff = new Date(Date.now() - trendDays * 86400_000).toISOString().slice(0, 10);
    return rows.filter((r) => r.date >= cutoff).length > 120;
  }, [data, trendDays]);

  const maxTrendCost = useMemo(
    () => Math.max(0.01, ...trendData.map((r) => r.costUsd || 0)),
    [trendData]
  );

  const sortedScorecard = useMemo(() => {
    const list = [...(data?.modelScorecard || [])];
    list.sort((a, b) => (b[sortBy] || 0) - (a[sortBy] || 0));
    return list;
  }, [data, sortBy]);

  const filteredArchive = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.recentArchive || []).filter((item) => {
      if (provFilter !== "all" && item.provider !== provFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.project.toLowerCase().includes(q) ||
        (item.model || "").toLowerCase().includes(q) ||
        (item.gitBranch || "").toLowerCase().includes(q)
      );
    });
  }, [data, search, provFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, provFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredArchive.length / ARCHIVE_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedArchive = useMemo(() => {
    const start = (safePage - 1) * ARCHIVE_PAGE_SIZE;
    return filteredArchive.slice(start, start + ARCHIVE_PAGE_SIZE);
  }, [filteredArchive, safePage]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-6 text-center text-xs text-slate-400">
        {t.loadingHistory}
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-2">
        <AlertTriangle className="h-7 w-7 text-rose-400 mx-auto" />
        <h3 className="text-sm font-bold text-rose-100">{error}</h3>
        <p className="text-xs text-rose-200/80">{t.storageUnavailableDesc}</p>
      </div>
    );
  }

  if (!data || data.totalIndexedSessions === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-6 text-center space-y-2">
        <Database className="h-7 w-7 text-slate-500 mx-auto" />
        <h3 className="text-sm font-bold text-white">{t.historyLakeTitle}</h3>
        <p className="text-xs text-slate-400">{t.noHistoryYet}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pt-2" dir={dir}>
      {/* Header Banner */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Database className="h-5 w-5 text-emerald-400 shrink-0" />
          <div>
            <h3 className="text-sm font-bold text-white">{t.historyLakeTitle}</h3>
            <p className="text-[11px] text-slate-400">{t.historyLakeSubtitle}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          {data.dateRange.earliest && data.dateRange.latest && (
            <span className="rounded-lg border border-white/10 bg-black/35 px-2.5 py-1 text-slate-300" dir="ltr">
              {data.dateRange.earliest.slice(0, 10)} → {data.dateRange.latest.slice(0, 10)}
            </span>
          )}
          <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
            {data.totalIndexedSessions.toLocaleString()} {t.indexedSessions}
          </span>
        </div>
      </div>

      {/* 365-Day Contribution Heatmap */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
            <Calendar className="h-4 w-4 text-emerald-400" />
            {t.heatmap365Title}
          </h4>
          <div className="inline-flex rounded-xl border border-white/10 bg-black/50 p-0.5 text-[11px]">
            {(
              [
                { id: "sessions", label: t.metricSessions },
                { id: "cost", label: t.metricCost },
                { id: "tokens", label: t.metricTokens },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                className={`pressable rounded-lg px-2 py-1 font-medium ${
                  metric === m.id ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto pb-1" dir="ltr">
          <div className="grid grid-flow-col grid-rows-7 gap-1 min-w-[680px]">
            {heatmapCells.map((c) => (
              <div
                key={c.date}
                title={`${c.date}: ${c.sessions} sessions · ${formatUsd(c.cost)} · ${formatTokensCompact(c.tokens)}`}
                className={`h-2.5 w-2.5 rounded-[2px] ${cellColor(c.val, maxHeat)}`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Long-Term Trends (30/90/365d/All-Time) */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-sky-400" />
            {t.quotaTrendTitle} ({trendDays === "all" ? t.rangeAllTime : `${trendDays}d`})
            {trendGroupedWeekly && (
              <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-normal text-slate-300">
                weekly
              </span>
            )}
          </h4>
          <div className="inline-flex rounded-xl border border-white/10 bg-black/50 p-0.5 text-[11px]">
            {([30, 90, 365, "all"] as const).map((d) => (
              <button
                key={String(d)}
                type="button"
                onClick={() => setTrendDays(d)}
                className={`pressable rounded-lg px-2 py-1 font-mono ${
                  trendDays === d ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {d === "all" ? t.rangeAllTime : `${d}d`}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-end gap-[2px] h-28 overflow-x-auto" dir="ltr">
          {trendData.map((r) => {
            const hPct = Math.max(4, Math.round(((r.costUsd || 0) / maxTrendCost) * 100));
            return (
              <div
                key={r.key}
                title={`${r.label}: ${formatUsd(r.costUsd)} · ${r.sessions} sessions`}
                className="flex-1 min-w-[4px] rounded-t bg-gradient-to-t from-blue-600/80 to-sky-400/90"
                style={{ height: `${hPct}%` }}
              />
            );
          })}
        </div>
      </section>

      {/* Model Efficiency Scorecard + File Hotspots */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <section className="xl:col-span-2 rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-400" />
              {t.modelScorecardTitle}
            </h4>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="rounded-lg border border-white/10 bg-black/50 px-2 py-1 text-[11px] text-white"
            >
              <option value="totalCostUsd">Sort: Cost ($)</option>
              <option value="sessions">Sort: Sessions</option>
              <option value="costPerTurn">Sort: {t.costPerTurn}</option>
              <option value="cacheHitPct">Sort: Cache %</option>
              <option value="errorRatePct">Sort: {t.errorRate}</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/[0.07] text-[10px] text-slate-400 uppercase">
                  <th className="py-2 text-start font-semibold">Model</th>
                  <th className="py-2 text-end font-semibold">{t.metricSessions}</th>
                  <th className="py-2 text-end font-semibold">{t.costPerTurn}</th>
                  <th className="py-2 text-end font-semibold">Cache</th>
                  <th className="py-2 text-end font-semibold">{t.errorRate}</th>
                  <th className="py-2 text-end font-semibold">{t.avgDuration}</th>
                  <th className="py-2 text-end font-semibold">{t.metricCost}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {sortedScorecard.slice(0, 12).map((m) => (
                  <tr key={`${m.provider}:${m.model}`} className="hover:bg-white/[0.02]">
                    <td className="py-2 pe-2">
                      <div className="flex items-center gap-1.5 font-mono text-[11px] text-white" dir="ltr">
                        <ProviderIcon id={m.provider} className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate max-w-[160px]">{m.model}</span>
                      </div>
                    </td>
                    <td className="py-2 text-end font-mono text-slate-300 tabular-nums">{m.sessions}</td>
                    <td className="py-2 text-end font-mono text-slate-300 tabular-nums">{formatUsd(m.costPerTurn)}</td>
                    <td className="py-2 text-end font-mono text-emerald-300 tabular-nums">{m.cacheHitPct}%</td>
                    <td className="py-2 text-end font-mono text-rose-300 tabular-nums">{m.errorRatePct}%</td>
                    <td className="py-2 text-end font-mono text-slate-400 tabular-nums">{formatDuration(m.avgDurationSec, locale)}</td>
                    <td className="py-2 text-end font-mono font-semibold text-white tabular-nums">{formatUsd(m.totalCostUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
          <h4 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-orange-400" />
            {t.fileHotspotsTitle}
          </h4>
          {data.fileHotspots.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">—</p>
          ) : (
            <div className="space-y-1.5 max-h-72 overflow-y-auto pe-1">
              {data.fileHotspots.slice(0, 15).map((f) => (
                <div
                  key={`${f.provider}:${f.project}:${f.file}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 py-1.5 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-slate-200 truncate" dir="ltr">
                      {f.file}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate" dir="ltr">
                      {f.project}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-orange-500/15 px-2 py-0.5 font-mono text-[10px] text-orange-300 tabular-nums">
                    {t.editsCount(f.edits)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Cross-Agent Historical Archive Search (350 sessions) */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h4 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
            <Search className="h-4 w-4 text-blue-400" />
            {t.archiveSearchTitle} ({filteredArchive.length})
          </h4>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.archiveSearchPlaceholder}
              className="flex-1 sm:w-64 rounded-xl border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-blue-500/50 focus:outline-none"
            />
            <select
              value={provFilter}
              onChange={(e) => setProvFilter(e.target.value as "all" | ProviderId)}
              className="rounded-xl border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
            >
              <option value="all">{t.allFilter}</option>
              {visibleProviderList.map((p) => (
                <option key={p} value={p}>
                  {PROVIDER_THEMES[p].shortName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5 max-h-96 overflow-y-auto pe-1">
          {pagedArchive.map((item) => (
            <div
              key={item.id}
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <ProviderIcon id={item.provider} className="h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <p className="font-medium text-white truncate">{item.title}</p>
                  <p className="text-[10px] font-mono text-slate-400 truncate" dir="ltr">
                    {item.project}
                    {item.gitBranch ? ` · ${item.gitBranch}` : ""}
                    {item.model ? ` · ${item.model}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0 font-mono text-[10px] text-slate-300 tabular-nums" dir="ltr">
                <span>{item.lastActivityAt.slice(0, 10)}</span>
                <span>{formatTokensCompact(item.tokensTotal)}</span>
                <span className="text-emerald-300">{formatUsd(item.estimatedCostUsd)}</span>
              </div>
            </div>
          ))}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-xs">
            <span className="font-mono text-[11px] text-slate-400 tabular-nums" dir="ltr">
              {(safePage - 1) * ARCHIVE_PAGE_SIZE + 1}–{Math.min(safePage * ARCHIVE_PAGE_SIZE, filteredArchive.length)} / {filteredArchive.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="pressable inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                {t.prevPage}
              </button>
              <span className="px-2 font-mono text-[11px] text-slate-300 tabular-nums">
                {safePage}/{totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="pressable inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10 disabled:opacity-40"
              >
                {t.nextPage}
                <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
