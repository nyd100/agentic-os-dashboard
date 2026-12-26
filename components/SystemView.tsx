"use client";

import React from "react";
import {
  Activity,
  Clock,
  Cpu,
  HardDrive,
  Plug,
  Puzzle,
  Server,
  Terminal,
  Timer,
} from "lucide-react";
import { formatRelativeAgo, useI18n } from "@/lib/i18n";
import type { LiveProcess, SystemTelemetry } from "@/lib/types";
import { CopyCommandChip } from "./shared";

const CATEGORY_STYLES: Record<
  LiveProcess["category"],
  { badge: string; bar: string; text: string }
> = {
  claude: {
    badge: "bg-orange-500/15 text-orange-300 border-orange-500/35",
    bar: "ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-orange-500 to-amber-400",
    text: "text-orange-300",
  },
  codex: {
    badge: "bg-blue-500/15 text-blue-300 border-blue-500/35",
    bar: "ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-blue-500 to-sky-400",
    text: "text-blue-300",
  },
  antigravity: {
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
    bar: "ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-emerald-500 to-green-400",
    text: "text-emerald-300",
  },
  cursor: {
    badge: "bg-violet-500/15 text-violet-300 border-violet-500/35",
    bar: "ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-violet-500 to-purple-400",
    text: "text-violet-300",
  },
  "gemini-cli": {
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35",
    bar: "ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-cyan-500 to-sky-400",
    text: "text-cyan-300",
  },
  opencode: {
    badge: "bg-pink-500/15 text-pink-300 border-pink-500/35",
    bar: "ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-pink-500 to-rose-400",
    text: "text-pink-300",
  },
  ollama: {
    badge: "bg-violet-500/15 text-violet-300 border-violet-500/35",
    bar: "bg-violet-400",
    text: "text-violet-300",
  },
  mcp: {
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35",
    bar: "bg-cyan-400",
    text: "text-cyan-300",
  },
  monitor: {
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    bar: "bg-amber-400",
    text: "text-amber-300",
  },
  other: {
    badge: "bg-white/10 text-slate-300 border-white/15",
    bar: "bg-slate-400",
    text: "text-slate-300",
  },
};

export default function SystemView({
  system,
  updatedAt,
  nowMs,
}: {
  system: SystemTelemetry;
  updatedAt: string;
  nowMs: number;
}) {
  const { t, locale, dir } = useI18n();
  const maxMem = Math.max(100, ...system.processes.map((p) => p.memoryMb));
  const automations = system.automations || [];
  const mcpServers = system.mcpServers || [];
  const plugins = system.enabledPlugins || [];

  return (
    <div className="space-y-5 sm:space-y-6 text-start" dir={dir}>
      {/* System Health Cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 tabular-nums">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400">
            <Activity className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="truncate">{t.sysProcesses}</span>
          </div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-white">
            {system.processes.length}
          </div>
          <div className="mt-1 text-[10px] sm:text-[11px] text-slate-400">{t.sysActiveNow}</div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400">
            <HardDrive className="h-4 w-4 shrink-0 text-blue-400" />
            <span className="truncate">{t.sysRam}</span>
          </div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-white">
            {system.memoryUsedPct}%
          </div>
          <div className="mt-1 text-[10px] sm:text-[11px] text-slate-400 font-mono" dir="ltr">
            {system.memoryUsedGb} / {system.memoryTotalGb} GB
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400">
            <Cpu className="h-4 w-4 shrink-0 text-orange-400" />
            <span className="truncate">{t.sysCpuCores}</span>
          </div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-white">
            {system.cpuCount}
          </div>
          <div className="mt-1 text-[10px] sm:text-[11px] text-slate-400 truncate" dir="ltr">
            {system.platform}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400">
            <Clock className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="truncate">{t.sysUptime}</span>
          </div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-white">
            {system.uptimeHours}h
          </div>
          <div className="mt-1 text-[10px] sm:text-[11px] text-slate-400 truncate">
            {t.sysSynced} {formatRelativeAgo(updatedAt, nowMs, locale)}
          </div>
        </div>
      </div>

      {/* Automations & MCP Servers Registry */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Scheduled Automations */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3.5">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Timer className="h-4 w-4 text-blue-400" />
              {t.sysAutomationsTitle(automations.length)}
            </h3>
          </div>
          {automations.length === 0 ? (
            <p className="text-xs text-slate-400">{t.sysNoAutomations}</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {automations.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-100 truncate" dir="ltr">
                      {a.name}
                    </div>
                    <div className="text-[11px] text-slate-400">{a.schedule}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                      {a.source}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      {t.sysActiveBadge}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* MCP Servers & Plugins */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Plug className="h-4 w-4 text-cyan-400" />
                {t.sysMcpTitle(mcpServers.length)}
              </h3>
            </div>
            {mcpServers.length === 0 ? (
              <p className="text-xs text-slate-400">{t.sysNoMcp}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5" dir="ltr">
                {mcpServers.map((m) => {
                  const srcColor =
                    m.source === "claude"
                      ? "border-orange-500/30 bg-orange-500/10 text-orange-200"
                      : m.source === "codex"
                        ? "border-blue-500/30 bg-blue-500/10 text-blue-200"
                        : m.source === "cursor"
                          ? "border-violet-500/30 bg-violet-500/10 text-violet-200"
                          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200";
                  return (
                    <span
                      key={`${m.source}:${m.name}`}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] ${srcColor}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          m.status === "running" ? "bg-emerald-400 animate-pulse" : "bg-white/40"
                        }`}
                      />
                      {m.name}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {plugins.length > 0 && (
            <div className="border-t border-white/[0.07] pt-3.5">
              <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5 mb-2.5">
                <Puzzle className="h-3.5 w-3.5 text-orange-400" />
                {t.sysPluginsTitle(plugins.length)}
              </h4>
              <div className="flex flex-wrap gap-1.5" dir="ltr">
                {plugins.map((pl) => (
                  <span
                    key={pl}
                    className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-slate-300"
                  >
                    {pl}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Live Processes */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Server className="h-4 w-4 shrink-0 text-emerald-400" />
            {t.sysLiveProcsTitle}
          </h3>
          <span className="text-[11px] text-slate-400 shrink-0">{t.sysByMemory}</span>
        </div>

        {system.processes.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            {t.sysNoProcs}
          </div>
        ) : (
          <>
            <div className="space-y-2.5 sm:hidden tabular-nums">
              {system.processes.map((proc) => {
                const style = CATEGORY_STYLES[proc.category];
                const scaleX = Math.min(1, Math.max(0.04, proc.memoryMb / maxMem));
                return (
                  <div
                    key={proc.pid}
                    className="rounded-xl border border-white/[0.07] bg-black/30 p-3 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-zinc-100 truncate">{proc.label}</div>
                        <div className="font-mono text-[10px] text-slate-400" dir="ltr">
                          {proc.name} · PID {proc.pid}
                        </div>
                      </div>
                      <span
                        className={`inline-flex shrink-0 rounded-md border px-2 py-0.5 font-mono text-[10px] uppercase ${style.badge}`}
                      >
                        {proc.category}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={`font-mono font-semibold ${style.text}`}>
                        {proc.memoryMb} MB
                      </span>
                      <span className="text-slate-400">
                        {proc.startedAt ? formatRelativeAgo(proc.startedAt, nowMs, locale) : "—"}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className={`h-full w-full rounded-full gpu-bar-fill ${style.bar}`}
                        style={{ transform: `scaleX(${scaleX})` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden sm:block overflow-x-auto tabular-nums">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400">
                    <th className="pb-2.5 font-medium">{t.sysColProc}</th>
                    <th className="pb-2.5 font-medium">{t.sysColCat}</th>
                    <th className="pb-2.5 font-medium">PID</th>
                    <th className="pb-2.5 font-medium">{t.sysColRam}</th>
                    <th className="pb-2.5 font-medium">{t.sysColStarted}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {system.processes.map((proc) => {
                    const style = CATEGORY_STYLES[proc.category];
                    const scaleX = Math.min(1, Math.max(0.04, proc.memoryMb / maxMem));
                    return (
                      <tr key={proc.pid} className="hover:bg-white/[0.025]">
                        <td className="py-2.5">
                          <div className="font-semibold text-zinc-100">{proc.label}</div>
                          <div className="font-mono text-[10px] text-slate-400" dir="ltr">
                            {proc.name}
                          </div>
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-[10px] uppercase ${style.badge}`}
                          >
                            {proc.category}
                          </span>
                        </td>
                        <td className="py-2.5 font-mono text-slate-300">{proc.pid}</td>
                        <td className="py-2.5">
                          <div className="flex items-center gap-2">
                            <span className={`w-16 font-mono font-semibold ${style.text}`}>
                              {proc.memoryMb} MB
                            </span>
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/[0.06]">
                              <div
                                className={`h-full w-full rounded-full gpu-bar-fill ${style.bar}`}
                                style={{ transform: `scaleX(${scaleX})` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 text-slate-300">
                          {proc.startedAt ? formatRelativeAgo(proc.startedAt, nowMs, locale) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Sync Daemon Info */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
        <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-2">
          <Terminal className="h-4 w-4 shrink-0 text-blue-400" />
          {t.sysSyncControlTitle}
        </h3>
        <p className="text-xs text-slate-300 leading-relaxed">
          {t.sysSyncControlDesc}
        </p>
        <div className="flex flex-wrap gap-2">
          <CopyCommandChip command="schtasks /Run /TN Agentic-OS-Sync" />
          <CopyCommandChip command="npm run sync" />
        </div>
      </div>
    </div>
  );
}
