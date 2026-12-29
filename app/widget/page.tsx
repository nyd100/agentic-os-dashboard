"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ExternalLink, Languages, RefreshCw } from "lucide-react";
import { ProviderIcon } from "@/components/shared";
import { formatShortReset, useI18n } from "@/lib/i18n";
import type { ProviderId } from "@/lib/types";

interface ProviderWidgetData {
  fiveHourUsed: number | null;
  fiveHourResetIn: string;
  weeklyUsed: number | null;
  weeklyResetIn: string;
}

interface WidgetPayload {
  appName?: string;
  enabledProviders?: ProviderId[];
  updatedAt: string;
  staleMinutes: number;
  claude?: ProviderWidgetData;
  codex?: ProviderWidgetData;
  antigravity?: {
    gemini5hUsed: number | null;
    gemini5hResetIn: string;
    weeklyPeakUsed?: number | null;
    geminiWeeklyUsed: number | null;
    geminiWeeklyResetIn?: string;
  };
  cursor?: ProviderWidgetData;
}

function MiniDial({
  percent,
  label,
  resetIn,
  strokeHex,
  textClass,
}: {
  percent: number | null | undefined;
  label: string;
  resetIn?: string | null;
  strokeHex: string;
  textClass: string;
}) {
  const { locale } = useI18n();
  const size = 48;
  const strokeWidth = 5;
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const val = typeof percent === "number" ? Math.min(100, Math.max(0, percent)) : 0;
  const offset = circ * (1 - val / 100);
  const txt = typeof percent === "number" ? `${Math.round(percent)}%` : "—";

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={strokeHex}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
          />
        </svg>
        <span className={`absolute font-mono text-[11px] font-bold tabular-nums ${textClass}`}>
          {txt}
        </span>
      </div>
      <span className="mt-1 text-[10px] font-medium text-slate-300">{label}</span>
      <span className="text-[9px] font-mono text-slate-400 tabular-nums">
        {formatShortReset(resetIn, locale)}
      </span>
    </div>
  );
}

function WidgetInner() {
  const { t, locale, dir, toggleLocale } = useI18n();
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [data, setData] = useState<WidgetPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);

  const load = useCallback(async () => {
    setSpinning(true);
    try {
      const headers: HeadersInit = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/widget", { cache: "no-store", headers });
      if (!res.ok) {
        if (res.status === 503) {
          throw new Error(t.storageUnavailable);
        }
        throw new Error(res.status === 401 ? t.widgetTokenInvalid : `HTTP ${res.status}`);
      }
      setData((await res.json()) as WidgetPayload);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.widgetLoadError);
    } finally {
      setSpinning(false);
    }
  }, [token, t]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 5 * 60_000);
    return () => clearInterval(timer);
  }, [load]);

  const cards: Array<{
    id: ProviderId;
    label: string;
    border: string;
    bg: string;
    titleClass: string;
    p5h: number | null | undefined;
    r5h: string | undefined;
    l5h: string;
    p7d: number | null | undefined;
    r7d: string | undefined;
    l7d: string;
    stroke1: string;
    stroke2: string;
    txt1: string;
    txt2: string;
  }> = [];

  if (data?.claude) {
    cards.push({
      id: "claude",
      label: "Claude",
      border: "border-orange-500/30",
      bg: "bg-orange-500/[0.08]",
      titleClass: "text-orange-300",
      p5h: data.claude.fiveHourUsed,
      r5h: data.claude.fiveHourResetIn,
      l5h: locale === "he" ? "5 שעות" : "5h",
      p7d: data.claude.weeklyUsed,
      r7d: data.claude.weeklyResetIn,
      l7d: locale === "he" ? "שבועי" : "Weekly",
      stroke1: "#F97316",
      stroke2: "#FB923C",
      txt1: "text-orange-300",
      txt2: "text-orange-200",
    });
  }
  if (data?.codex) {
    cards.push({
      id: "codex",
      label: "GPT",
      border: "border-blue-500/30",
      bg: "bg-blue-500/[0.08]",
      titleClass: "text-blue-300",
      p5h: data.codex.fiveHourUsed,
      r5h: data.codex.fiveHourResetIn,
      l5h: locale === "he" ? "5 שעות" : "5h",
      p7d: data.codex.weeklyUsed,
      r7d: data.codex.weeklyResetIn,
      l7d: locale === "he" ? "שבועי" : "Weekly",
      stroke1: "#3B82F6",
      stroke2: "#60A5FA",
      txt1: "text-blue-300",
      txt2: "text-blue-200",
    });
  }
  if (data?.antigravity) {
    cards.push({
      id: "antigravity",
      label: "Google",
      border: "border-emerald-500/30",
      bg: "bg-emerald-500/[0.08]",
      titleClass: "text-emerald-300",
      p5h: data.antigravity.gemini5hUsed,
      r5h: data.antigravity.gemini5hResetIn,
      l5h: locale === "he" ? "5 שעות" : "5h",
      p7d: data.antigravity.geminiWeeklyUsed ?? data.antigravity.weeklyPeakUsed ?? 0,
      r7d: data.antigravity.geminiWeeklyResetIn || "—",
      l7d: locale === "he" ? "שבועי" : "Weekly",
      stroke1: "#10B981",
      stroke2: "#34D399",
      txt1: "text-emerald-300",
      txt2: "text-emerald-200",
    });
  }
  if (data?.cursor) {
    cards.push({
      id: "cursor",
      label: "Cursor",
      border: "border-violet-500/30",
      bg: "bg-violet-500/[0.08]",
      titleClass: "text-violet-300",
      p5h: data.cursor.fiveHourUsed,
      r5h: data.cursor.fiveHourResetIn,
      l5h: t.windowMonthly,
      p7d: data.cursor.weeklyUsed,
      r7d: data.cursor.weeklyResetIn,
      l7d: t.windowRequests,
      stroke1: "#8B5CF6",
      stroke2: "#A78BFA",
      txt1: "text-violet-300",
      txt2: "text-violet-200",
    });
  }

  const gridClass =
    cards.length >= 4
      ? "grid-cols-2 sm:grid-cols-4"
      : cards.length === 2
        ? "grid-cols-2"
        : cards.length === 1
          ? "grid-cols-1"
          : "grid-cols-3";

  return (
    <div dir={dir} className="min-h-screen w-full bg-[#06070b] p-2.5 flex items-center justify-center">
      <div className="w-full max-w-[460px] rounded-[26px] border border-white/[0.12] bg-gradient-to-b from-[#111522] to-[#0b0e17] p-3.5 shadow-2xl">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="text-xs font-bold tracking-tight text-white truncate">
              AI Quotas · {data?.appName || "Agentic OS"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {data && (
              <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                {data.staleMinutes <= 1
                  ? t.widgetNow
                  : locale === "he"
                    ? `${data.staleMinutes}ד׳`
                    : `${data.staleMinutes}m`}
              </span>
            )}
            <button
              type="button"
              onClick={toggleLocale}
              title={t.langSwitchTitle}
              aria-label={t.langSwitchTitle}
              className="pressable inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2 py-1 text-[10px] font-semibold text-slate-300"
            >
              <Languages className="h-3 w-3" />
              <span>{t.langSwitchLabel}</span>
            </button>
            <button
              type="button"
              onClick={load}
              aria-label={t.refresh}
              className="pressable rounded-full bg-white/[0.08] p-1.5 text-slate-300"
            >
              <RefreshCw className={`h-3 w-3 ${spinning ? "animate-spin" : ""}`} />
            </button>
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              aria-label={t.widgetOpenDashboard}
              className="pressable rounded-full bg-white/[0.08] p-1.5 text-slate-300"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {error ? (
          <div className="flex items-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        ) : !data ? (
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-2xl bg-white/[0.04]" />
            ))}
          </div>
        ) : (
          <div className={`grid gap-2 ${gridClass}`}>
            {cards.map((c) => (
              <div
                key={c.id}
                className={`rounded-2xl border ${c.border} ${c.bg} p-2.5 flex flex-col items-center`}
              >
                <div className={`flex items-center gap-1.5 text-[11px] font-bold ${c.titleClass} mb-2`}>
                  <ProviderIcon id={c.id} className="h-3.5 w-3.5" />
                  <span>{c.label}</span>
                </div>
                <div className="flex flex-col gap-2 items-center">
                  <MiniDial
                    percent={c.p5h}
                    label={c.l5h}
                    resetIn={c.r5h}
                    strokeHex={c.stroke1}
                    textClass={c.txt1}
                  />
                  <MiniDial
                    percent={c.p7d}
                    label={c.l7d}
                    resetIn={c.r7d}
                    strokeHex={c.stroke2}
                    textClass={c.txt2}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function WidgetLoadingFallback() {
  const { t } = useI18n();
  return (
    <div className="min-h-screen w-full bg-[#06070b] flex items-center justify-center text-xs text-slate-400">
      {t.widgetLoading}
    </div>
  );
}

export default function WidgetPage() {
  return (
    <Suspense fallback={<WidgetLoadingFallback />}>
      <WidgetInner />
    </Suspense>
  );
}
