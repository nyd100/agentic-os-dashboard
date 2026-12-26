"use client";

import React from "react";
import { AlertTriangle, Clock, Coins, Flame, TrendingUp } from "lucide-react";
import { formatCountdown, formatResetExact, localizeHint, useI18n } from "@/lib/i18n";
import type { HistoryPoint, ProviderId, ProviderSnapshot, QuotaBucket, QuotaGroup } from "@/lib/types";
import {
  CircularGauge,
  CopyCommandChip,
  DisplayMode,
  formatPercent,
  PROVIDER_THEMES,
  ProviderIcon,
  Sparkline,
  StatusBadge,
} from "./shared";

interface BurnRateInfo {
  ratePerHour: number;
  etaExhaustHours: number | null;
  willHitBeforeReset: boolean;
}

export function computeBurnRate(
  history: HistoryPoint[],
  extractor: (h: HistoryPoint) => number | null,
  currentUsed: number | null,
  resetsAt: string | null
): BurnRateInfo | null {
  if (currentUsed === null) return null;
  const pts = history
    .map((h) => ({ t: new Date(h.t).getTime(), v: extractor(h) }))
    .filter((p): p is { t: number; v: number } => !Number.isNaN(p.t) && typeof p.v === "number");
  if (pts.length < 3) return null;

  // Compare over the last ~60 minutes window where usage didn't reset downward
  const latest = pts[pts.length - 1];
  const windowStartMs = latest.t - 90 * 60_000;
  const recent = pts.filter((p) => p.t >= windowStartMs);
  if (recent.length < 2) return null;

  // Find earliest point in recent window that is <= latest (ignore reset drop)
  let base = recent[0];
  for (let i = recent.length - 2; i >= 0; i--) {
    if (recent[i].v <= recent[i + 1].v) base = recent[i];
    else break;
  }

  const deltaHours = (latest.t - base.t) / 3_600_000;
  if (deltaHours < 0.08) return null;

  const deltaPct = latest.v - base.v;
  const ratePerHour = Math.max(0, Math.round((deltaPct / deltaHours) * 10) / 10);
  if (ratePerHour < 0.5) {
    return { ratePerHour: 0, etaExhaustHours: null, willHitBeforeReset: false };
  }

  const remaining = Math.max(0, 100 - currentUsed);
  const etaExhaustHours = Math.round((remaining / ratePerHour) * 10) / 10;
  let willHitBeforeReset = false;
  if (resetsAt) {
    const hoursToReset = (new Date(resetsAt).getTime() - Date.now()) / 3_600_000;
    if (hoursToReset > 0 && etaExhaustHours < hoursToReset) {
      willHitBeforeReset = true;
    }
  }
  return { ratePerHour, etaExhaustHours, willHitBeforeReset };
}

function computePacing(
  bucket: QuotaBucket | null,
  windowHours: number,
  nowMs: number
): { status: "fast" | "under" | "on"; ratio: number } | null {
  if (!bucket?.resetsAt || typeof bucket.usedPercent !== "number" || bucket.usedPercent <= 0) {
    return null;
  }
  const windowMs = windowHours * 3_600_000;
  const remainingMs = new Date(bucket.resetsAt).getTime() - nowMs;
  if (Number.isNaN(remainingMs) || remainingMs <= 0 || remainingMs >= windowMs) return null;
  const elapsedPct = ((windowMs - remainingMs) / windowMs) * 100;
  if (elapsedPct < 8) return null;
  const ratio = Math.round((bucket.usedPercent / elapsedPct) * 10) / 10;
  if (ratio >= 1.35) return { status: "fast", ratio };
  if (ratio <= 0.7 && elapsedPct >= 25) return { status: "under", ratio };
  return { status: "on", ratio };
}

function FlatQuotaRow({
  title,
  bucket,
  providerId,
  displayMode,
  nowMs,
  windowHours,
}: {
  title: string;
  bucket: QuotaBucket | null;
  providerId: ProviderId;
  displayMode: DisplayMode;
  nowMs: number;
  windowHours?: number;
}) {
  const { t, locale } = useI18n();
  const theme = PROVIDER_THEMES[providerId];

  if (!bucket) {
    return (
      <div className="py-2.5 text-xs text-slate-400">
        {t.noQuotaData(title)}
      </div>
    );
  }

  const shownPercent = displayMode === "used" ? bucket.usedPercent : bucket.remainingPercent;
  const secondaryLabel =
    displayMode === "used"
      ? `${t.remainingWord} ${formatPercent(bucket.remainingPercent)}`
      : `${t.usedWord} ${formatPercent(bucket.usedPercent)}`;
  const exactReset = formatResetExact(bucket.resetsAt, locale);
  const isNearLimit = bucket.usedPercent >= 85;
  const pacing = windowHours ? computePacing(bucket, windowHours, nowMs) : null;
  const scaleX = Math.max(shownPercent > 0 ? 0.02 : 0, Math.min(1, shownPercent / 100));

  return (
    <div className="py-3 first:pt-2 last:pb-2">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
          <span className="text-xs font-semibold text-zinc-100">{title}</span>
          <span className="text-[11px] text-slate-400 tabular-nums">({secondaryLabel})</span>
          {pacing && (
            <span
              title={t.pacingLabel}
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                pacing.status === "fast"
                  ? "bg-amber-500/20 text-amber-300"
                  : pacing.status === "under"
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-white/[0.06] text-slate-300"
              }`}
            >
              {pacing.status === "fast"
                ? t.pacingFast(pacing.ratio)
                : pacing.status === "under"
                  ? t.pacingUnder
                  : t.pacingOn}
            </span>
          )}
          {isNearLimit && (
            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
              {t.nearLimit}
            </span>
          )}
        </div>
        <span className={`font-mono text-sm font-bold shrink-0 tabular-nums ${theme.metricText}`}>
          {formatPercent(shownPercent)}
        </span>
      </div>

      {/* GPU-accelerated progress track (no layout-reflow width animation) */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className={`h-full w-full rounded-full gpu-bar-fill ${theme.barClass}`}
          style={{ transform: `scaleX(${scaleX})` }}
        />
      </div>

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3 w-3 shrink-0 text-slate-400" />
          <span className="tabular-nums">{formatCountdown(bucket.resetsAt, nowMs, locale)}</span>
        </span>
        {exactReset && (
          <span className="font-mono text-[11px] text-slate-400 tabular-nums" dir="ltr">
            {exactReset}
          </span>
        )}
      </div>
    </div>
  );
}

export function ProviderQuotaCard({
  provider,
  displayMode,
  nowMs,
  sparklineValues,
  burnRate,
}: {
  provider: ProviderSnapshot;
  displayMode: DisplayMode;
  nowMs: number;
  sparklineValues: Array<number | null>;
  burnRate: BurnRateInfo | null;
}) {
  const { t, locale } = useI18n();
  const theme = PROVIDER_THEMES[provider.provider];
  const hasMultipleGroups = Array.isArray(provider.groups) && provider.groups.length > 0;
  // For Google Antigravity, always display Google's Gemini Models in the primary top gauges
  const primaryGroup =
    provider.provider === "antigravity" && hasMultipleGroups
      ? provider.groups!.find((g) => /gemini/i.test(g.name || g.id)) || provider.groups![0]
      : null;
  const primaryFiveHour = primaryGroup?.fiveHour ?? provider.fiveHour;
  const primaryWeekly = primaryGroup?.weekly ?? provider.weekly;

  return (
    <section
      className={`group relative overflow-hidden rounded-2xl border ${theme.borderTint} bg-[#0c0e15]/95 shadow-xl shadow-black/40 transition-colors duration-200 ${theme.borderHover}`}
    >
      {/* Subtle top wash tinted to the agent's color */}
      <div className={`pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b ${theme.glow}`} />

      <div className="relative divide-y divide-white/[0.07] px-4 sm:px-5">
        {/* Section 1: Header */}
        <div className="flex items-start justify-between gap-2.5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${theme.badgeBg}`}
            >
              <ProviderIcon id={provider.provider} className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
                  {provider.name}
                </h3>
                {provider.plan && (
                  <span
                    className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${theme.badgeBg} ${theme.badgeText}`}
                  >
                    {provider.plan}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate" dir="ltr">
                {theme.subtitle}
              </p>
            </div>
          </div>
          <StatusBadge status={provider.status} />
        </div>

        {/* Section 2: Main Meters (Flat — ZERO nested cards!) */}
        {provider.status !== "ok" ? (
          <div className="py-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" />
              <div className="text-xs text-zinc-200 leading-relaxed min-w-0">
                <p className="font-semibold text-orange-200">
                  {provider.status === "signed_out" ? t.signedOutTitle : t.errorTitle}
                </p>
                {provider.hint && (
                  <p className="mt-1 text-slate-300">
                    {localizeHint(provider.hint, provider.provider, locale)}
                  </p>
                )}
                {provider.error && (
                  <p
                    className="mt-2 rounded-lg bg-black/40 p-2 font-mono text-[11px] text-rose-300 break-all"
                    dir="ltr"
                  >
                    {provider.error}
                  </p>
                )}
                {provider.provider === "claude" && provider.status === "signed_out" && (
                  <CopyCommandChip command="claude auth login" />
                )}
                {provider.provider === "codex" && provider.status === "signed_out" && (
                  <CopyCommandChip command="codex login" />
                )}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Dual Radial Gauges — clean hairline split, no inner boxes */}
            <div className="grid grid-cols-2 divide-x rtl:divide-x-reverse divide-white/[0.06] py-4">
              <div className="flex flex-col items-center justify-center pe-2">
                <CircularGauge
                  usedPercent={primaryFiveHour?.usedPercent ?? 0}
                  remainingPercent={primaryFiveHour?.remainingPercent ?? 100}
                  displayMode={displayMode}
                  strokeHex={theme.accentHex}
                  textClass={theme.metricText}
                  size={84}
                />
                <span className="mt-2 text-xs font-medium text-slate-300">
                  {provider.provider === "antigravity"
                    ? t.window5hGemini
                    : provider.provider === "cursor"
                      ? t.windowMonthly
                      : t.window5h}
                </span>
              </div>
              <div className="flex flex-col items-center justify-center ps-2">
                <CircularGauge
                  usedPercent={primaryWeekly?.usedPercent ?? 0}
                  remainingPercent={primaryWeekly?.remainingPercent ?? 100}
                  displayMode={displayMode}
                  strokeHex={theme.accentHex}
                  textClass={theme.metricText}
                  size={84}
                />
                <span className="mt-2 text-xs font-medium text-slate-300">
                  {provider.provider === "antigravity"
                    ? t.windowWeeklyGemini
                    : provider.provider === "cursor"
                      ? t.windowRequests
                      : t.windowWeekly}
                </span>
              </div>
            </div>

            {/* Linear Breakdown Rows */}
            {hasMultipleGroups ? (
              <div className="divide-y divide-white/[0.06]">
                {provider.groups!.map((group: QuotaGroup) => (
                  <div key={group.id} className="py-3">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-white truncate">{group.name}</span>
                      {group.fiveHour && (
                        <span className={`font-mono text-[11px] font-semibold tabular-nums ${theme.metricText}`}>
                          5h:{" "}
                          {formatPercent(
                            displayMode === "used"
                              ? group.fiveHour.usedPercent
                              : group.fiveHour.remainingPercent
                          )}
                        </span>
                      )}
                    </div>
                    <FlatQuotaRow
                      title={t.window5h}
                      bucket={group.fiveHour}
                      providerId={provider.provider}
                      displayMode={displayMode}
                      nowMs={nowMs}
                      windowHours={5}
                    />
                    <FlatQuotaRow
                      title={t.windowWeekly}
                      bucket={group.weekly}
                      providerId={provider.provider}
                      displayMode={displayMode}
                      nowMs={nowMs}
                      windowHours={168}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="divide-y divide-white/[0.05] py-1">
                <FlatQuotaRow
                  title={provider.provider === "cursor" ? t.windowMonthly : t.window5hShort}
                  bucket={provider.fiveHour}
                  providerId={provider.provider}
                  displayMode={displayMode}
                  nowMs={nowMs}
                  windowHours={provider.provider === "cursor" ? 720 : 5}
                />
                <FlatQuotaRow
                  title={provider.provider === "cursor" ? t.windowRequests : t.windowWeekly7d}
                  bucket={provider.weekly}
                  providerId={provider.provider}
                  displayMode={displayMode}
                  nowMs={nowMs}
                  windowHours={provider.provider === "cursor" ? 720 : 168}
                />

                {provider.breakdowns && provider.breakdowns.length > 0 && (
                  <div className="pt-2.5 pb-1">
                    <div className="text-[11px] font-medium text-slate-400 mb-1">
                      {t.modelBreakdown}
                    </div>
                    {provider.breakdowns.map((b) => (
                      <FlatQuotaRow
                        key={b.id}
                        title={b.label}
                        bucket={{
                          usedPercent: b.usedPercent,
                          remainingPercent: b.remainingPercent,
                          resetsAt: b.resetsAt,
                        }}
                        providerId={provider.provider}
                        displayMode={displayMode}
                        nowMs={nowMs}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Burn Rate + Read-Only Credits + Sparkline Footer */}
            <div className="py-3 space-y-2.5">
              {burnRate && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    {burnRate.willHitBeforeReset ? (
                      <Flame className="h-3.5 w-3.5 text-rose-400" />
                    ) : (
                      <TrendingUp className={`h-3.5 w-3.5 ${theme.metricText}`} />
                    )}
                    <span>{t.burnRate5h}</span>
                  </span>
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums ${
                      burnRate.willHitBeforeReset ? "text-rose-300" : "text-slate-200"
                    }`}
                  >
                    {burnRate.ratePerHour === 0
                      ? t.burnRateStable
                      : burnRate.willHitBeforeReset && burnRate.etaExhaustHours !== null
                        ? t.burnRateExhaust(burnRate.ratePerHour, burnRate.etaExhaustHours)
                        : t.burnRateSafe(burnRate.ratePerHour)}
                  </span>
                </div>
              )}

              {provider.creditsInfo && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    <Coins className={`h-3.5 w-3.5 ${theme.metricText}`} />
                    <span>{t.creditsBalance}</span>
                  </span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      provider.creditsInfo.enabled ? theme.metricText : "text-slate-300"
                    }`}
                  >
                    {provider.creditsInfo.label}
                  </span>
                </div>
              )}

              <Sparkline
                values={sparklineValues}
                color={theme.accentHex}
                label={t.trend5h}
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export function QuotaGrid({
  providers,
  enabledProviders,
  history,
  displayMode,
  nowMs,
}: {
  providers: Partial<Record<ProviderId, ProviderSnapshot>>;
  enabledProviders?: ProviderId[];
  history: HistoryPoint[];
  displayMode: DisplayMode;
  nowMs: number;
}) {
  const orderedIds: ProviderId[] = (
    enabledProviders && enabledProviders.length > 0
      ? enabledProviders
      : (Object.keys(providers) as ProviderId[])
  ).filter((id) => Boolean(providers[id]));

  const gridClass =
    orderedIds.length <= 1
      ? "grid grid-cols-1 gap-4 max-w-xl"
      : orderedIds.length === 2
        ? "grid grid-cols-1 gap-4 md:grid-cols-2"
        : orderedIds.length === 4
          ? "grid grid-cols-1 gap-4 md:grid-cols-2"
          : "grid grid-cols-1 gap-4 xl:grid-cols-3";

  const extractorFor = (id: ProviderId) => (h: HistoryPoint): number | null => {
    if (id === "claude") return h.claude5h;
    if (id === "codex") return h.codex5h;
    if (id === "cursor") return h.cursor5h ?? null;
    return h.agyGemini5h ?? null;
  };

  return (
    <div className={gridClass}>
      {orderedIds.map((id) => {
        const provider = providers[id]!;
        const extractor = extractorFor(id);
        const burn = computeBurnRate(
          history,
          extractor,
          provider.fiveHour?.usedPercent ?? null,
          provider.fiveHour?.resetsAt ?? null
        );
        return (
          <ProviderQuotaCard
            key={id}
            provider={provider}
            displayMode={displayMode}
            nowMs={nowMs}
            sparklineValues={history.map(extractor)}
            burnRate={burn}
          />
        );
      })}
    </div>
  );
}
