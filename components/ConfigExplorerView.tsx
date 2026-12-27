"use client";

import React, { useMemo, useState } from "react";
import {
  Bot,
  FileText,
  Lock,
  Search,
  Server,
  Shield,
  Sparkles,
  Terminal,
  Webhook,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { ProviderConfigSummary } from "@/lib/types";
import { PROVIDER_THEMES, ProviderIcon } from "./shared";

function ChipSection({
  title,
  icon: Icon,
  items,
  query,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  items: string[];
  query: string;
}) {
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((i) => i.toLowerCase().includes(q)) : items;
  }, [items, query]);

  if (filtered.length === 0) return null;
  return (
    <div className="rounded-xl border border-white/[0.06] bg-black/30 p-3 space-y-2">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
        <span className="inline-flex items-center gap-1.5">
          <Icon className="h-3.5 w-3.5 text-sky-400" />
          {title}
        </span>
        <span className="font-mono text-[10px] text-slate-400 tabular-nums">{filtered.length}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {filtered.map((item) => (
          <span
            key={item}
            className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-slate-200"
            dir="ltr"
          >
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function ConfigExplorerView({
  configInventory = [],
}: {
  configInventory?: ProviderConfigSummary[];
}) {
  const { t, dir } = useI18n();
  const [selectedProv, setSelectedProv] = useState<string>(configInventory[0]?.provider || "");
  const [query, setQuery] = useState("");

  const active =
    configInventory.find((c) => c.provider === selectedProv) || configInventory[0] || null;

  if (!configInventory || configInventory.length === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-8 text-center text-sm text-slate-400">
        No configuration inventory synced yet. Run <code className="font-mono text-sky-300">npm run sync</code> locally.
      </div>
    );
  }

  const theme = active ? PROVIDER_THEMES[active.provider] : null;

  return (
    <div className="space-y-4" dir={dir}>
      {/* Read-Only Safety Banner */}
      <div className="flex items-start sm:items-center gap-2.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-xs text-emerald-200">
        <Lock className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5 sm:mt-0" />
        <span>{t.configReadOnlyNote}</span>
      </div>

      {/* Provider Switcher + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {configInventory.map((cfg) => {
            const pt = PROVIDER_THEMES[cfg.provider];
            const isSel = active?.provider === cfg.provider;
            return (
              <button
                key={cfg.provider}
                type="button"
                onClick={() => setSelectedProv(cfg.provider)}
                className={`pressable inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  isSel
                    ? `${pt.badgeBg} text-white`
                    : "border-white/[0.08] bg-white/[0.03] text-slate-400 hover:text-white"
                }`}
              >
                <ProviderIcon id={cfg.provider} className="h-3.5 w-3.5" />
                <span>{pt.shortName}</span>
              </button>
            );
          })}
        </div>

        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter skills, hooks, MCP..."
            className="w-full rounded-xl border border-white/10 bg-black/50 py-1.5 ps-8 pe-3 text-xs text-white placeholder:text-slate-500 focus:border-blue-500/50 focus:outline-none"
          />
        </div>
      </div>

      {active && theme && (
        <div className={`rounded-2xl border ${theme.borderTint} bg-[#0c0e15]/95 p-4 space-y-4`}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
              <div className="text-[10px] text-slate-400 mb-0.5">Default Model</div>
              <div className="font-mono font-semibold text-white truncate" dir="ltr">
                {active.defaultModel || "—"}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
              <div className="text-[10px] text-slate-400 mb-0.5">{t.sandboxPolicyLabel}</div>
              <div className="font-mono font-semibold text-white truncate" dir="ltr">
                {active.sandboxPolicy || "—"}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
              <div className="text-[10px] text-slate-400 mb-0.5">{t.approvalModeLabel}</div>
              <div className="font-mono font-semibold text-white truncate" dir="ltr">
                {active.approvalMode || "—"}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
              <div className="text-[10px] text-slate-400 mb-0.5">Config File</div>
              <div className="font-mono font-semibold text-emerald-300 truncate" dir="ltr">
                {active.configFile || (active.installed ? "detected" : "—")}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <ChipSection title={t.hooksLabel} icon={Webhook} items={active.hookEvents} query={query} />
            <ChipSection title={t.skillsLabel} icon={Sparkles} items={active.skills} query={query} />
            <ChipSection title={t.agentsLabel} icon={Bot} items={active.agents} query={query} />
            <ChipSection title={t.commandsLabel} icon={Terminal} items={active.commands} query={query} />
            <ChipSection title={t.rulesLabel} icon={Shield} items={active.rules} query={query} />
            <ChipSection title="MCP Servers" icon={Server} items={active.mcpServers} query={query} />
            <ChipSection title="Plugins" icon={Sparkles} items={active.plugins} query={query} />
            {active.memoryFiles.length > 0 && (
              <div className="rounded-xl border border-white/[0.06] bg-black/30 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <FileText className="h-3.5 w-3.5 text-amber-400" />
                  {t.memoryFilesLabel}
                </div>
                {active.memoryFiles.map((mf) => (
                  <div key={mf.name} className="flex items-center justify-between text-xs font-mono" dir="ltr">
                    <span className="text-slate-200">{mf.name}</span>
                    <span className="text-amber-300">{mf.sizeKb} KB</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
