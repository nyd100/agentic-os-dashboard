"use client";

import React from "react";
import {
  Check,
  Cloud,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
} from "lucide-react";
import { ALL_PROVIDERS } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import type { ProviderId, ProviderSnapshot } from "@/lib/types";
import { CopyCommandChip, PROVIDER_THEMES, ProviderIcon } from "./shared";

export default function SettingsView({
  visibleProviders,
  defaultProviders,
  providersSnapshot,
  saving,
  savedAt,
  onChangeProviders,
  onReset,
}: {
  visibleProviders: ProviderId[];
  defaultProviders: ProviderId[];
  providersSnapshot: Partial<Record<ProviderId, ProviderSnapshot>>;
  saving: boolean;
  savedAt: string | null;
  onChangeProviders: (next: ProviderId[]) => void;
  onReset: () => void;
}) {
  const { t, dir } = useI18n();
  const isCustom =
    visibleProviders.length !== defaultProviders.length ||
    visibleProviders.some((id) => !defaultProviders.includes(id));

  const toggleProvider = (id: ProviderId) => {
    const active = visibleProviders.includes(id);
    if (active) {
      if (visibleProviders.length <= 1) return; // Always keep at least 1 tool visible
      onChangeProviders(visibleProviders.filter((p) => p !== id));
    } else {
      const next = ALL_PROVIDERS.filter(
        (p) => p === id || visibleProviders.includes(p)
      );
      onChangeProviders(next);
    }
  };

  const envSnippet = `ENABLED_PROVIDERS=${visibleProviders.join(",")}`;

  return (
    <div className="space-y-4 sm:space-y-5" dir={dir}>
      {/* Header Card */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/15">
            <SlidersHorizontal className="h-5 w-5 text-sky-300" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white">{t.settingsTitle}</h2>
            <p className="mt-0.5 text-xs text-slate-400">{t.settingsSubtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {saving ? (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-200">
              <Cloud className="h-3.5 w-3.5 animate-pulse" />
              ...
            </span>
          ) : savedAt ? (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              {t.settingsSaved}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              {t.settingsSyncedAcrossDevices}
            </span>
          )}

          {isCustom && (
            <button
              type="button"
              onClick={onReset}
              className="pressable inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.settingsResetDefaults}
            </button>
          )}
        </div>
      </div>

      {/* Provider Toggle Grid */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">{t.settingsProvidersTitle}</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">{t.settingsProvidersHint}</p>
          </div>
          <span className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 font-mono text-[11px] text-slate-300 tabular-nums">
            {visibleProviders.length}/{ALL_PROVIDERS.length}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {ALL_PROVIDERS.map((pid) => {
            const theme = PROVIDER_THEMES[pid];
            const selected = visibleProviders.includes(pid);
            const snap = providersSnapshot[pid];
            const isLastSelected = selected && visibleProviders.length <= 1;

            const statusLabel = !snap
              ? t.settingsStatusNotSynced
              : snap.status === "ok"
                ? t.settingsStatusConnected
                : t.settingsStatusSignedOut;
            const statusCls = !snap
              ? "border-white/10 bg-white/[0.04] text-slate-400"
              : snap.status === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-300";

            return (
              <button
                key={pid}
                type="button"
                onClick={() => toggleProvider(pid)}
                disabled={isLastSelected}
                aria-pressed={selected}
                title={isLastSelected ? t.settingsMinOneProvider : undefined}
                className={`pressable flex items-center justify-between gap-3 rounded-2xl border p-4 text-start transition-all ${
                  selected
                    ? `${theme.borderTint} bg-white/[0.045] ring-1 ring-inset ring-white/10`
                    : "border-white/[0.06] bg-black/25 opacity-65 hover:opacity-95"
                } ${isLastSelected ? "cursor-not-allowed" : "cursor-pointer"}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                      selected ? theme.badgeBg : "border-white/10 bg-white/[0.03]"
                    }`}
                  >
                    <ProviderIcon id={pid} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">{theme.shortName}</div>
                    <span
                      className={`mt-1 inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${statusCls}`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                </div>

                {/* Tactile Switch */}
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                    selected
                      ? "border-emerald-400/50 bg-emerald-500/30"
                      : "border-white/15 bg-black/50"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full shadow transition-transform ${
                      selected
                        ? "translate-x-5 rtl:-translate-x-5 bg-emerald-300"
                        : "translate-x-1 rtl:-translate-x-1 bg-slate-500"
                    }`}
                  />
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-500">{t.settingsMinOneProvider}</p>
      </section>

      {/* Local Collector Info (Zero-RCE) */}
      <section className="rounded-2xl border border-white/[0.07] bg-[#0c0e15]/95 p-4 sm:p-5 space-y-3">
        <div className="flex items-start gap-2.5">
          <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
          <div className="space-y-1">
            <h3 className="text-xs sm:text-sm font-bold text-white">
              {t.settingsLocalCollectionTitle}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t.settingsLocalCollectionDesc}
            </p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <CopyCommandChip command={envSnippet} />
          <CopyCommandChip command="npm run setup" />
        </div>
      </section>
    </div>
  );
}
