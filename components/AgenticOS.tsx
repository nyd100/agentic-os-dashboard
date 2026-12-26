"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  ChevronDown,
  ChevronLeft,
  Clock,
  Cloud,
  Command,
  Compass,
  Cpu,
  DollarSign,
  Download,
  FolderGit2,
  Gauge,
  GitBranch,
  Kanban,
  Laptop,
  LayoutDashboard,
  Layers,
  List,
  LogOut,
  Moon,
  Network,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Sun,
  Wrench,
} from "lucide-react";
import { ALL_PROVIDERS } from "@/lib/config";
import type { AgentSession, ProviderId, ProviderSnapshot, SessionLane, UsageApiResponse } from "@/lib/types";
import AnalyticsView from "./AnalyticsView";
import CommandPalette from "./CommandPalette";
import KanbanBoard from "./KanbanBoard";
import ProjectArchitectureView from "./ProjectArchitectureView";
import { QuotaGrid } from "./QuotaCards";
import SessionInspector from "./SessionInspector";
import {
  CopyCommandChip,
  DisplayMode,
  formatCountdownHe,
  formatDurationHe,
  formatPercent,
  formatRelativeAgoHe,
  formatTokensCompact,
  formatUsd,
  LaneBadge,
  PROVIDER_THEMES,
  ProviderIcon,
} from "./shared";
import SystemView from "./SystemView";

// UI/UX Pro Max Rule #9: Mobile Bottom Nav <= 5 tabs.
// Workflows tab cleanly unites Kanban + Sessions list with an internal segmented switcher.
type TabId = "overview" | "architecture" | "workflows" | "analytics" | "system";

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "מרכז בקרה", shortLabel: "בקרה", icon: LayoutDashboard },
  { id: "architecture", label: "ארכיטקטורת פרויקטים", shortLabel: "פרויקטים", icon: Network },
  { id: "workflows", label: "לוח Kanban ותהליכים", shortLabel: "קאנבן", icon: Kanban },
  { id: "analytics", label: "אנליטיקס ועלויות", shortLabel: "אנליטיקס", icon: BarChart3 },
  { id: "system", label: "תהליכים ומערכת", shortLabel: "מערכת", icon: Server },
];

function SessionsTreeView({
  sessions,
  nowMs,
  onSelectSession,
}: {
  sessions: AgentSession[];
  nowMs: number;
  onSelectSession: (s: AgentSession) => void;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (sessions.length === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-10 text-center text-sm text-slate-400">
        לא נמצאו סשנים התואמים לסינון הנוכחי.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {sessions.map((s) => {
        const theme = PROVIDER_THEMES[s.provider];
        const hasSubs = s.subagents.length > 0;
        const isOpen = Boolean(expanded[s.id]);

        return (
          <div
            key={s.id}
            className={`rounded-2xl border ${theme.borderTint} bg-[#0c0e15]/95 transition-colors ${theme.borderHover}`}
          >
            <div className="flex flex-col gap-3 p-3.5 sm:p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div
                  className={`mt-0.5 flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl border ${theme.badgeBg}`}
                >
                  <ProviderIcon id={s.provider} className="h-4 w-4 sm:h-5 sm:w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <LaneBadge lane={s.lane} />
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-300 truncate max-w-[140px]">
                      <FolderGit2 className="h-3 w-3 shrink-0 text-slate-400" />
                      <span className="truncate" dir="ltr">
                        {s.project}
                      </span>
                    </span>
                    {s.gitBranch && (
                      <span
                        className="hidden sm:inline-flex items-center gap-1 font-mono text-[11px] text-blue-300"
                        dir="ltr"
                      >
                        <GitBranch className="h-3 w-3" />
                        {s.gitBranch}
                      </span>
                    )}
                    {s.model && (
                      <span
                        className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 truncate max-w-[130px]"
                        dir="ltr"
                      >
                        {s.model}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectSession(s)}
                    className="text-right text-xs sm:text-sm font-semibold text-white hover:text-blue-300 transition-colors line-clamp-2"
                  >
                    {s.title}
                  </button>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-400 tabular-nums">
                    <span>{formatRelativeAgoHe(s.lastActivityAt, nowMs)}</span>
                    <span className="hidden sm:inline">•</span>
                    <span className="hidden sm:inline">משך: {formatDurationHe(s.durationSec)}</span>
                    <span>•</span>
                    <span className="font-mono">{s.toolCallsCount} כלים</span>
                    {s.tokens.total > 0 && (
                      <>
                        <span>•</span>
                        <span className={`font-mono ${theme.metricText}`}>
                          {formatTokensCompact(s.tokens.total)} tok
                        </span>
                      </>
                    )}
                    {s.estimatedCostUsd > 0 && (
                      <>
                        <span>•</span>
                        <span className={`font-mono font-semibold ${theme.metricText}`}>
                          {formatUsd(s.estimatedCostUsd)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 justify-end">
                {hasSubs && (
                  <button
                    type="button"
                    onClick={() => setExpanded((prev) => ({ ...prev, [s.id]: !prev[s.id] }))}
                    className="pressable inline-flex items-center gap-1.5 rounded-xl border border-violet-500/30 bg-violet-500/10 px-2.5 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-500/20"
                  >
                    <Bot className="h-3.5 w-3.5" />
                    <span className="tabular-nums">{s.subagents.length} תת-סוכנים</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSelectSession(s)}
                  className="pressable inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
                >
                  <span>פתח</span>
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {hasSubs && isOpen && (
              <div className="border-t border-white/[0.06] bg-black/25 px-3.5 sm:px-4 py-3">
                <div className="mb-2 text-[11px] font-medium text-violet-300">
                  היררכיית תת-סוכנים ({s.subagents.length})
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {s.subagents.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0e111a] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            sub.status === "active"
                              ? "bg-emerald-400 animate-pulse"
                              : "bg-violet-400"
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-zinc-100">{sub.name}</div>
                          {sub.task && (
                            <div className="truncate text-[10px] text-slate-400">{sub.task}</div>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 text-left font-mono text-[10px] text-slate-400 tabular-nums">
                        <div>{sub.toolCalls} כלים</div>
                        {sub.tokens > 0 && <div>{formatTokensCompact(sub.tokens)}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function AgenticOS() {
  const [data, setData] = useState<UsageApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [workflowMode, setWorkflowMode] = useState<"kanban" | "list">("kanban");
  const [kanbanInitialLane, setKanbanInitialLane] = useState<SessionLane | "all">("all");
  const [displayMode, setDisplayMode] = useState<DisplayMode>("used");
  const [themeMode, setThemeMode] = useState<"dark" | "light">("dark");
  const [providerFilter, setProviderFilter] = useState<ProviderId | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSession, setSelectedSession] = useState<AgentSession | null>(null);
  const [selectedProjectJump, setSelectedProjectJump] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: string }>;
  } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const fetchUsage = useCallback(async (live = false) => {
    if (live) setRefreshing(true);
    try {
      const res = await fetch(`/api/usage${live ? "?live=1" : ""}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `HTTP ${res.status}`);
      }
      const json = (await res.json()) as UsageApiResponse;
      setData(json);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "שגיאה בטעינת נתונים");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchUsage(false);
    const poll = setInterval(() => fetchUsage(false), 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        fetchUsage(false);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchUsage]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(tick);
  }, []);

  // Global Ctrl+K / Cmd+K Command Palette shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Service Worker + Android PWA Install Prompt
  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(
        e as unknown as {
          prompt: () => Promise<void>;
          userChoice: Promise<{ outcome: string }>;
        }
      );
    };
    const onInstalled = () => setDeferredInstallPrompt(null);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("agentic-os-theme");
      if (saved === "light") {
        setThemeMode("light");
        document.documentElement.classList.remove("dark");
        document.documentElement.classList.add("light");
      }
    } catch {}
  }, []);

  const toggleThemeMode = useCallback(() => {
    setThemeMode((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      try {
        localStorage.setItem("agentic-os-theme", next);
      } catch {}
      document.documentElement.classList.toggle("dark", next === "dark");
      document.documentElement.classList.toggle("light", next === "light");
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute("content", next === "light" ? "#f4f6fa" : "#06070b");
      }
      return next;
    });
  }, []);

  const handleInstallPwa = async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    setDeferredInstallPrompt(null);
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  };

  const snapshot = data?.snapshot ?? null;
  const appName = data?.appName || "Agentic OS";
  const enabledProviders: ProviderId[] = useMemo(() => {
    if (snapshot?.enabledProviders && snapshot.enabledProviders.length > 0) {
      return snapshot.enabledProviders;
    }
    if (snapshot?.providers) {
      const keys = (ALL_PROVIDERS as readonly ProviderId[]).filter((id) => Boolean(snapshot.providers[id]));
      if (keys.length > 0) return keys;
    }
    if (data?.enabledProviders && data.enabledProviders.length > 0) {
      return data.enabledProviders;
    }
    return [...ALL_PROVIDERS];
  }, [snapshot, data?.enabledProviders]);

  const filteredSessions = useMemo(() => {
    const list = snapshot?.sessions ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((s) => {
      if (providerFilter !== "all" && s.provider !== providerFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.project.toLowerCase().includes(q) ||
        (s.model || "").toLowerCase().includes(q) ||
        (s.gitBranch || "").toLowerCase().includes(q)
      );
    });
  }, [snapshot, providerFilter, searchQuery]);

  const overviewMetrics = useMemo(() => {
    if (!snapshot) return null;
    const all = enabledProviders
      .map((id) => snapshot.providers[id])
      .filter((p): p is ProviderSnapshot => Boolean(p));
    const connected = all.filter((p) => p.status === "ok");
    const buckets5h: Array<{
      name: string;
      provider: ProviderId;
      used: number;
      remaining: number;
      resetsAt: string | null;
    }> = [];
    const buckets7d: Array<{ name: string; provider: ProviderId; used: number }> = [];

    // Headroom per provider for Smart Capacity Advisor
    const headroom: Array<{ provider: ProviderId; label: string; remaining5h: number; used5h: number }> = [];

    for (const p of connected) {
      const shortP = PROVIDER_THEMES[p.provider].shortName;
      // For Antigravity, use Google's Gemini Models group as the primary overall quota
      const primaryGroup =
        p.provider === "antigravity" && p.groups && p.groups.length > 0
          ? p.groups.find((g) => /gemini/i.test(g.name || g.id)) || p.groups[0]
          : null;
      const main5h = primaryGroup?.fiveHour ?? p.fiveHour;
      const main7d = primaryGroup?.weekly ?? p.weekly;
      const displayLabel =
        p.provider === "antigravity" && primaryGroup
          ? `${shortP} · Gemini`
          : shortP;

      if (main5h) {
        headroom.push({
          provider: p.provider,
          label: shortP,
          remaining5h: main5h.remainingPercent,
          used5h: main5h.usedPercent,
        });
        buckets5h.push({
          name: displayLabel,
          provider: p.provider,
          used: main5h.usedPercent,
          remaining: main5h.remainingPercent,
          resetsAt: main5h.resetsAt,
        });
      }
      if (main7d) {
        buckets7d.push({
          name: displayLabel,
          provider: p.provider,
          used: main7d.usedPercent,
        });
      }
    }

    const peak5h = [...buckets5h].sort((a, b) => b.used - a.used)[0] || null;
    const peak7d = [...buckets7d].sort((a, b) => b.used - a.used)[0] || null;
    const nextReset =
      [...buckets5h]
        .filter((b) => b.resetsAt && new Date(b.resetsAt).getTime() > nowMs)
        .sort((a, b) => new Date(a.resetsAt!).getTime() - new Date(b.resetsAt!).getTime())[0] ||
      null;

    headroom.sort((a, b) => b.remaining5h - a.remaining5h);

    // Fleet Health & Readiness Score (0-100): Providers (40) + Headroom (25) + Error-free (20) + Freshness (15)
    const providerDenom = Math.max(1, enabledProviders.length);
    const providerScore = Math.round((connected.length / providerDenom) * 40);
    const avgRem =
      headroom.length > 0
        ? headroom.reduce((sum, h) => sum + h.remaining5h, 0) / headroom.length
        : 0;
    const headroomScore = Math.round((avgRem / 100) * 25);
    const attentionSessions = snapshot.sessions.filter((s) => s.lane === "needs_attention");
    const errorScore = attentionSessions.length === 0 ? 20 : Math.max(4, 20 - attentionSessions.length * 6);
    const isStaleNow = snapshot.updatedAt
      ? (nowMs - new Date(snapshot.updatedAt).getTime()) / 60_000 > 25
      : true;
    const freshnessScore = isStaleNow ? 5 : 15;
    const healthScore = Math.min(100, providerScore + headroomScore + errorScore + freshnessScore);

    // Smart Fleet Alerts (only populated when something genuinely needs attention)
    const alerts: Array<{
      id: string;
      severity: "rose" | "amber";
      text: string;
      actionLabel?: string;
      action?: () => void;
    }> = [];
    for (const p of all) {
      if (p.status !== "ok") {
        alerts.push({
          id: `offline-${p.provider}`,
          severity: "rose",
          text: `${p.name} ${p.status === "signed_out" ? "מנותק כרגע" : "במצב שגיאה"}`,
        });
      }
    }
    for (const b of buckets5h) {
      if (b.used >= 85) {
        alerts.push({
          id: `quota-${b.name}`,
          severity: "amber",
          text: `${b.name} הגיע ל-${formatPercent(b.used)} בחלון 5 שעות`,
        });
      }
    }
    if (attentionSessions.length > 0) {
      alerts.push({
        id: "attention-sessions",
        severity: "rose",
        text: `${attentionSessions.length} סשנים דורשים תשומת לב בלוח ה-Kanban`,
        actionLabel: "פתח קאנבן",
      });
    }

    return {
      connectedProviders: connected.length,
      peak5h,
      peak7d,
      nextReset,
      headroom,
      recommended: headroom[0] || null,
      healthScore,
      alerts,
      attentionCount: attentionSessions.length,
    };
  }, [snapshot, nowMs]);

  const stale = snapshot?.updatedAt
    ? (nowMs - new Date(snapshot.updatedAt).getTime()) / 60_000 > 25
    : false;

  const getCategoryDot = (category: string) => {
    if (category === "claude") return "bg-orange-400";
    if (category === "codex") return "bg-blue-400";
    if (category === "antigravity") return "bg-emerald-400";
    if (category === "cursor") return "bg-violet-400";
    return "bg-slate-400";
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row text-right" dir="rtl">
      {/* Desktop Sidebar (Right side in RTL) */}
      <aside className="hidden lg:flex lg:w-68 lg:shrink-0 lg:flex-col border-l border-white/[0.07] bg-[#090b11]/95 px-4 py-5 sticky top-0 h-screen">
        <div className="flex items-center gap-3 px-2 mb-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/30 bg-gradient-to-br from-blue-500/25 via-emerald-500/15 to-orange-500/20">
            <Sparkles className="h-5 w-5 text-blue-300" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold tracking-tight text-white truncate">
              {appName}
            </div>
            <div className="text-[11px] text-slate-400 truncate">מערכת ניהול סוכנים</div>
          </div>
        </div>

        {/* Ctrl+K Quick Jump */}
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="pressable mb-4 flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-black/40 px-3 py-2 text-xs text-slate-400 hover:border-white/20 hover:text-slate-200"
        >
          <span className="inline-flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            חיפוש מהיר...
          </span>
          <kbd className="inline-flex items-center gap-0.5 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px]" dir="ltr">
            <Command className="h-2.5 w-2.5" />K
          </kbd>
        </button>

        {/* Agent Color Legend (Dynamic) */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-white/[0.06] bg-black/30 px-2.5 py-2 text-[10px]">
          {enabledProviders.map((pid) => {
            const t = PROVIDER_THEMES[pid];
            return (
              <span key={pid} className={`inline-flex items-center gap-1 ${t.badgeText}`}>
                <ProviderIcon id={pid} className="h-3 w-3" />
                {pid === "codex" ? "GPT" : pid === "antigravity" ? "AGY" : t.shortName}
              </span>
            );
          })}
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`pressable flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium ${
                  active
                    ? "bg-white/[0.09] text-white ring-1 ring-inset ring-white/10"
                    : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? "text-blue-300" : "text-slate-400"}`} />
                  {item.label}
                </span>
                {item.id === "workflows" && snapshot && snapshot.analytics.activeSessions > 0 && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
                    {snapshot.analytics.activeSessions}
                  </span>
                )}
                {item.id === "system" && snapshot && (
                  <span className="rounded-full bg-white/5 px-2 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
                    {snapshot.system.processes.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-4 space-y-3 border-t border-white/[0.07] pt-4">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-xs">
            <div className="flex items-center justify-between mb-1">
              <span className="text-slate-400 flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full ${
                    !snapshot
                      ? "bg-slate-600"
                      : stale
                        ? "bg-amber-400"
                        : "bg-emerald-400 animate-pulse"
                  }`}
                />
                סטטוס סנכרון
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                {data?.mode === "vercel" ? "CLOUD" : "LOCAL"}
              </span>
            </div>
            <div className="text-[11px] text-slate-200">
              {formatRelativeAgoHe(snapshot?.updatedAt, nowMs)}
            </div>
          </div>

          {data?.user && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-black/35 px-3 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-zinc-200">
                    {data.user.name}
                  </div>
                  <div className="truncate font-mono text-[10px] text-slate-400" dir="ltr">
                    {data.user.email}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="התנתק"
                className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 pb-24 lg:pb-10">
        {/* Compact Sticky Top Command Bar */}
        <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#07080d]/90 px-3.5 py-2.5 sm:px-6 sm:py-3.5 backdrop-blur-xl">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            {/* Row 1 (Mobile) / Right side (Desktop): Full un-truncated title + compact icon controls on mobile */}
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex lg:hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-blue-500/30 bg-gradient-to-br from-blue-500/20 via-emerald-500/15 to-orange-500/20">
                  <Sparkles className="h-4 w-4 text-blue-300" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-[15px] sm:text-base font-bold text-white whitespace-nowrap">
                    <span className="lg:hidden">{appName}</span>
                    <span className="hidden lg:inline">
                      {appName} - מערכת ניהול סוכנים
                    </span>
                  </h1>
                  {/* Desktop subtitle */}
                  <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        !snapshot
                          ? "bg-slate-600"
                          : stale
                            ? "bg-amber-400"
                            : "bg-emerald-400 animate-pulse"
                      }`}
                    />
                    <span>{NAV_ITEMS.find((n) => n.id === tab)?.label}</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      {data?.mode === "vercel" ? (
                        <Cloud className="h-3 w-3 text-blue-400" />
                      ) : (
                        <Laptop className="h-3 w-3 text-emerald-400" />
                      )}
                    </span>
                    <span className="truncate">{formatRelativeAgoHe(snapshot?.updatedAt, nowMs)}</span>
                  </div>
                </div>
              </div>

              {/* Mobile-only top-row quick icons (Theme + Refresh + Logout) */}
              <div className="flex sm:hidden items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={toggleThemeMode}
                  aria-label={themeMode === "dark" ? "מעבר למצב בהיר" : "מעבר למצב כהה"}
                  className="pressable inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/5 p-2 text-xs font-medium text-slate-200"
                >
                  {themeMode === "dark" ? (
                    <Sun className="h-3.5 w-3.5 text-amber-300" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-blue-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => fetchUsage(Boolean(data?.canLiveRefresh))}
                  disabled={refreshing}
                  aria-label="רענן"
                  className="pressable inline-flex items-center justify-center rounded-xl border border-blue-500/30 bg-blue-500/15 p-2 text-xs font-semibold text-blue-200 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                </button>
                {data?.user && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="pressable rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:text-rose-300"
                    aria-label="התנתק"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Row 2 (Mobile): Clean status bar + Used/Remaining toggle */}
            <div className="flex sm:hidden items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 min-w-0">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    !snapshot
                      ? "bg-slate-600"
                      : stale
                        ? "bg-amber-400"
                        : "bg-emerald-400 animate-pulse"
                  }`}
                />
                <span className="truncate">{NAV_ITEMS.find((n) => n.id === tab)?.label}</span>
                <span>•</span>
                {data?.mode === "vercel" ? (
                  <Cloud className="h-3 w-3 shrink-0 text-blue-400" />
                ) : (
                  <Laptop className="h-3 w-3 shrink-0 text-emerald-400" />
                )}
                <span className="truncate">{formatRelativeAgoHe(snapshot?.updatedAt, nowMs)}</span>
              </div>

              <div className="inline-flex shrink-0 rounded-xl border border-white/10 bg-black/50 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setDisplayMode("used")}
                  className={`pressable rounded-lg px-2.5 py-1 font-medium ${
                    displayMode === "used"
                      ? "bg-white/15 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  שימוש
                </button>
                <button
                  type="button"
                  onClick={() => setDisplayMode("remaining")}
                  className={`pressable rounded-lg px-2.5 py-1 font-medium ${
                    displayMode === "remaining"
                      ? "bg-white/15 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  נותר
                </button>
              </div>
            </div>

            {/* Desktop / Tablet Action Controls (sm+) */}
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              {/* Theme Mode toggle (Dark default / Light) */}
              <button
                type="button"
                onClick={toggleThemeMode}
                aria-label={themeMode === "dark" ? "מעבר למצב בהיר" : "מעבר למצב כהה"}
                title={themeMode === "dark" ? "מעבר למצב בהיר" : "מעבר למצב כהה"}
                className="pressable inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/5 p-2 text-xs font-medium text-slate-200 hover:border-amber-500/40 hover:bg-amber-500/15"
              >
                {themeMode === "dark" ? (
                  <Sun className="h-3.5 w-3.5 text-amber-300" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-blue-400" />
                )}
              </button>

              {/* Used / Remaining toggle */}
              <div className="inline-flex rounded-xl border border-white/10 bg-black/50 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setDisplayMode("used")}
                  className={`pressable rounded-lg px-2.5 py-1 font-medium ${
                    displayMode === "used"
                      ? "bg-white/15 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  שימוש
                </button>
                <button
                  type="button"
                  onClick={() => setDisplayMode("remaining")}
                  className={`pressable rounded-lg px-2.5 py-1 font-medium ${
                    displayMode === "remaining"
                      ? "bg-white/15 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  נותר
                </button>
              </div>

              {deferredInstallPrompt && (
                <button
                  type="button"
                  onClick={handleInstallPwa}
                  aria-label="התקן אפליקציה"
                  className="pressable inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>התקן</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => fetchUsage(Boolean(data?.canLiveRefresh))}
                disabled={refreshing}
                aria-label="רענן"
                className="pressable inline-flex items-center gap-1.5 rounded-xl border border-blue-500/30 bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-500/25 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                <span>{data?.canLiveRefresh ? "רענון חי" : "רענן"}</span>
              </button>

              {data?.user && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="pressable lg:hidden rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:text-rose-300"
                  aria-label="התנתק"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Workflows Filter Bar (Kanban + Sessions Switcher) */}
          {tab === "workflows" && (
            <div className="mx-auto mt-2.5 flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                {/* Internal Kanban / List Switcher */}
                <div className="inline-flex shrink-0 rounded-xl border border-white/10 bg-black/50 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setWorkflowMode("kanban")}
                    className={`pressable inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                      workflowMode === "kanban"
                        ? "bg-white/15 text-white"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Kanban className="h-3.5 w-3.5" />
                    Kanban
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkflowMode("list")}
                    className={`pressable inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                      workflowMode === "list"
                        ? "bg-white/15 text-white"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    רשימה
                  </button>
                </div>

                <div className="relative flex-1 sm:w-56">
                  <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="חיפוש סשן או פרויקט..."
                    className="w-full rounded-xl border border-white/10 bg-black/50 py-1.5 pr-8 pl-3 text-xs text-zinc-100 placeholder:text-slate-400 focus:border-blue-500/50 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 min-w-0">
                  {(["all", ...enabledProviders] as const).map((pid) => {
                    const selected = providerFilter === pid;
                    const theme = pid !== "all" ? PROVIDER_THEMES[pid] : null;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => setProviderFilter(pid)}
                        className={`pressable inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                          selected
                            ? theme
                              ? `${theme.badgeBg} text-white`
                              : "border-white/25 bg-white/15 text-white"
                            : "border-white/[0.07] bg-white/[0.02] text-slate-300 hover:text-white"
                        }`}
                      >
                        {pid !== "all" && <ProviderIcon id={pid} className="h-3.5 w-3.5" />}
                        <span>{pid === "all" ? "הכל" : theme!.shortName}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="shrink-0 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300 font-mono tabular-nums">
                  {filteredSessions.length}
                </span>
              </div>
            </div>
          )}
        </header>

        {/* Body */}
        <div className="mx-auto max-w-7xl px-3.5 py-4 sm:px-6 sm:py-6 space-y-5 sm:space-y-6">
          {error && (
            <div className="flex items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs sm:text-sm text-rose-200">
              <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {stale && data?.mode === "vercel" && (
            <div className="flex items-center gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              <Clock className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                הנתונים לא סונכרנו ביותר מ-25 דקות (ייתכן שהמחשב כבוי או בשינה). הסנכרון יתחדש אוטומטית.
              </span>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-72 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]"
                />
              ))}
            </div>
          ) : !snapshot ? (
            <div className="rounded-2xl border border-white/10 bg-[#0c0e15]/95 p-8 text-center">
              <Cloud className="mx-auto mb-3 h-10 w-10 text-blue-400/80" />
              <h2 className="text-base sm:text-lg font-bold text-white">
                ממתין לסנכרון ראשון מהמחשב
              </h2>
              <p className="mx-auto mt-2 max-w-md text-xs sm:text-sm text-slate-400">
                {appName} מוכן ומאובטח ב-Vercel. הרץ במחשב את פקודת הסנכרון:
              </p>
              <CopyCommandChip command="npm run sync" />
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {tab === "overview" && (
                <div className="space-y-5 sm:space-y-6">
                  {/* Smart Fleet Alerts Banner (zero noise when healthy) */}
                  {overviewMetrics && overviewMetrics.alerts.length > 0 && (
                    <div className="space-y-2">
                      {overviewMetrics.alerts.map((al) => (
                        <div
                          key={al.id}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
                            al.severity === "rose"
                              ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
                              : "border-amber-500/30 bg-amber-500/10 text-amber-200"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <AlertTriangle
                              className={`h-4 w-4 shrink-0 ${
                                al.severity === "rose" ? "text-rose-400" : "text-amber-400"
                              }`}
                            />
                            <span className="font-medium">{al.text}</span>
                          </div>
                          {al.actionLabel && (
                            <button
                              type="button"
                              onClick={() => {
                                setKanbanInitialLane("needs_attention");
                                setWorkflowMode("kanban");
                                setTab("workflows");
                              }}
                              className="pressable shrink-0 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-black/50"
                            >
                              {al.actionLabel}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Smart Routing & Capacity Advisor + Fleet Health Score (0-100) */}
                  {overviewMetrics?.recommended && (
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-white/[0.09] bg-[#0d111c]/95 px-4 py-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          title="ציון בריאות מערכת (0-100): חיבורי סוכנים, זמינות מכסות, סשנים ללא שגיאות ועדכניות סנכרון"
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums ${
                            overviewMetrics.healthScore >= 85
                              ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                              : overviewMetrics.healthScore >= 60
                                ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                                : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>בריאות: {overviewMetrics.healthScore}/100</span>
                        </span>
                        <div className="flex items-center gap-2">
                          <Compass
                            className={`h-4 w-4 shrink-0 ${
                              PROVIDER_THEMES[overviewMetrics.recommended.provider].metricText
                            }`}
                          />
                          <div>
                            <span className="text-slate-300">מומלץ למשימה הבאה: </span>
                            <strong
                              className={`font-bold ${
                                PROVIDER_THEMES[overviewMetrics.recommended.provider].metricText
                              }`}
                            >
                              {overviewMetrics.recommended.label}
                            </strong>
                            <span className="text-slate-400 tabular-nums">
                              {" "}
                              (פנוי {formatPercent(overviewMetrics.recommended.remaining5h)} בחלון 5h)
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 tabular-nums">
                        {overviewMetrics.headroom.map((h) => {
                          const t = PROVIDER_THEMES[h.provider];
                          return (
                            <span
                              key={h.provider}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-mono text-[11px] ${t.badgeBg} ${t.badgeText}`}
                            >
                              <ProviderIcon id={h.provider} className="h-3 w-3" />
                              <span>{h.label}</span>
                              <span className="font-bold">{formatPercent(h.remaining5h)}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Top KPI Strip */}
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-3 xl:grid-cols-6 tabular-nums">
                    <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3 sm:p-4">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Activity className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span className="truncate">תהליכים חיים</span>
                      </div>
                      <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-white">
                        {snapshot.system.processes.length}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {snapshot.analytics.activeSessions} סשנים פעילים
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3 sm:p-4">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Gauge className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                        <span className="truncate">שיא 5 שעות</span>
                      </div>
                      <div
                        className={`mt-1.5 font-mono text-xl sm:text-2xl font-bold ${
                          overviewMetrics?.peak5h
                            ? PROVIDER_THEMES[overviewMetrics.peak5h.provider].metricText
                            : "text-white"
                        }`}
                      >
                        {overviewMetrics?.peak5h
                          ? formatPercent(
                              displayMode === "used"
                                ? overviewMetrics.peak5h.used
                                : 100 - overviewMetrics.peak5h.used
                            )
                          : "—"}
                      </div>
                      <div className="truncate text-[10px] text-slate-400">
                        {overviewMetrics?.peak5h?.name || "—"}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3 sm:p-4">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Cpu className="h-3.5 w-3.5 shrink-0 text-orange-400" />
                        <span className="truncate">שיא שבועי</span>
                      </div>
                      <div
                        className={`mt-1.5 font-mono text-xl sm:text-2xl font-bold ${
                          overviewMetrics?.peak7d
                            ? PROVIDER_THEMES[overviewMetrics.peak7d.provider].metricText
                            : "text-white"
                        }`}
                      >
                        {overviewMetrics?.peak7d
                          ? formatPercent(
                              displayMode === "used"
                                ? overviewMetrics.peak7d.used
                                : 100 - overviewMetrics.peak7d.used
                            )
                          : "—"}
                      </div>
                      <div className="truncate text-[10px] text-slate-400">
                        {overviewMetrics?.peak7d?.name || "—"}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3 sm:p-4">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Bot className="h-3.5 w-3.5 shrink-0 text-violet-400" />
                        <span className="truncate">תת-סוכנים</span>
                      </div>
                      <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-white">
                        {snapshot.analytics.totalSubagents}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {snapshot.analytics.totalToolCalls} קריאות כלים
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3 sm:p-4">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Layers className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span className="truncate">Cache Hit</span>
                      </div>
                      <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-emerald-300">
                        {snapshot.analytics.cacheHitRatioPct}%
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {formatTokensCompact(snapshot.analytics.totalTokens.total)} טוקנים
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3 sm:p-4">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <DollarSign className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                        <span className="truncate">שווי API מוערך</span>
                      </div>
                      <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-white">
                        {formatUsd(snapshot.analytics.totalEstimatedCostUsd)}
                      </div>
                      <div className="truncate text-[10px] text-slate-400">
                        איפוס:{" "}
                        {overviewMetrics?.nextReset
                          ? formatCountdownHe(overviewMetrics.nextReset.resetsAt, nowMs)
                          : "—"}
                      </div>
                    </div>
                  </div>

                  {/* Quotas Section */}
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                        <Gauge className="h-4 w-4 text-blue-400" />
                        מגבלות שימוש (5 שעות ושבועית)
                      </h2>
                    </div>
                    <QuotaGrid
                      providers={snapshot.providers}
                      enabledProviders={enabledProviders}
                      history={snapshot.history ?? []}
                      displayMode={displayMode}
                      nowMs={nowMs}
                    />
                  </div>

                  {/* Live Kanban Summary Strip — instant 1-tap access from Overview */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5 sm:p-4">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-white flex items-center gap-2">
                        <Kanban className="h-4 w-4 text-violet-400" />
                        מצב לוח Kanban חי
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setKanbanInitialLane("all");
                          setWorkflowMode("kanban");
                          setTab("workflows");
                        }}
                        className="pressable inline-flex items-center gap-1 rounded-xl border border-violet-500/35 bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
                      >
                        <span>פתח לוח Kanban</span>
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {(
                        [
                          { id: "active", label: "פעילים עכשיו", dot: "bg-emerald-400 animate-pulse", box: "border-emerald-500/25 bg-emerald-500/[0.07]", num: "text-emerald-300" },
                          { id: "waiting", label: "ממתינים", dot: "bg-amber-400", box: "border-amber-500/25 bg-amber-500/[0.07]", num: "text-amber-300" },
                          { id: "needs_attention", label: "תשומת לב", dot: "bg-rose-400", box: "border-rose-500/25 bg-rose-500/[0.07]", num: "text-rose-300" },
                          { id: "completed", label: "הושלמו", dot: "bg-slate-400", box: "border-white/10 bg-white/[0.03]", num: "text-zinc-200" },
                        ] as const
                      ).map((lane) => {
                        const count = snapshot.sessions.filter((s) => s.lane === lane.id).length;
                        return (
                          <button
                            key={lane.id}
                            type="button"
                            onClick={() => {
                              setKanbanInitialLane(lane.id);
                              setWorkflowMode("kanban");
                              setTab("workflows");
                            }}
                            className={`pressable flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-right transition hover:brightness-110 ${lane.box}`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span className={`h-2 w-2 shrink-0 rounded-full ${lane.dot}`} />
                              <span className="truncate text-xs font-medium text-zinc-200">{lane.label}</span>
                            </span>
                            <span className={`font-mono text-base font-bold tabular-nums ${lane.num}`}>
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Recent Workflows + Live Processes */}
                  <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                    <div className="xl:col-span-2 rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
                      <div className="mb-4 flex items-center justify-between">
                        <h2 className="text-sm font-bold text-white flex items-center gap-2">
                          <Kanban className="h-4 w-4 text-violet-400" />
                          תהליכי עבודה אחרונים
                        </h2>
                        <button
                          type="button"
                          onClick={() => setTab("workflows")}
                          className="text-xs text-blue-300 hover:text-blue-200"
                        >
                          לוח Kanban ←
                        </button>
                      </div>

                      <div className="divide-y divide-white/[0.06]">
                        {snapshot.sessions.slice(0, 7).map((s) => {
                          const theme = PROVIDER_THEMES[s.provider];
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setSelectedSession(s)}
                              className="pressable flex w-full items-center justify-between gap-2.5 py-2.5 px-1 text-right hover:bg-white/[0.03] rounded-lg"
                            >
                              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                                <div
                                  className={`flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg border ${theme.badgeBg}`}
                                >
                                  <ProviderIcon id={s.provider} />
                                </div>
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-semibold text-zinc-100">
                                    {s.title}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                                    <span className="truncate max-w-[110px]" dir="ltr">
                                      {s.project}
                                    </span>
                                    <span>•</span>
                                    <span>{formatRelativeAgoHe(s.lastActivityAt, nowMs)}</span>
                                    {s.subagents.length > 0 && (
                                      <span className="hidden xs:inline text-violet-300">
                                        • {s.subagents.length} תת-סוכנים
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <div className="hidden sm:flex items-center gap-2 font-mono text-[11px] text-slate-300 tabular-nums">
                                  <span className="inline-flex items-center gap-1">
                                    <Wrench className="h-3 w-3 text-slate-400" />
                                    {s.toolCallsCount}
                                  </span>
                                  {s.estimatedCostUsd > 0 && (
                                    <span className={theme.metricText}>
                                      {formatUsd(s.estimatedCostUsd)}
                                    </span>
                                  )}
                                </div>
                                <LaneBadge lane={s.lane} />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
                      <div className="mb-4 flex items-center justify-between">
                        <h2 className="text-sm font-bold text-white flex items-center gap-2">
                          <Server className="h-4 w-4 text-emerald-400" />
                          תהליכים פעילים במחשב
                        </h2>
                        <button
                          type="button"
                          onClick={() => setTab("system")}
                          className="text-xs text-blue-300 hover:text-blue-200 tabular-nums"
                        >
                          הכל ({snapshot.system.processes.length}) ←
                        </button>
                      </div>

                      <div className="divide-y divide-white/[0.06] tabular-nums">
                        {snapshot.system.processes.slice(0, 8).map((p) => (
                          <div
                            key={p.pid}
                            className="flex items-center justify-between gap-2 py-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${getCategoryDot(
                                  p.category
                                )}`}
                              />
                              <div className="min-w-0">
                                <div className="truncate font-medium text-zinc-100">{p.label}</div>
                                <div className="font-mono text-[10px] text-slate-400" dir="ltr">
                                  PID {p.pid} · {p.name}
                                </div>
                              </div>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-slate-300">
                              {p.memoryMb} MB
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {tab === "architecture" && (
                <ProjectArchitectureView
                  projects={snapshot.projects}
                  globalAgents={snapshot.globalAgents}
                  sessions={snapshot.sessions}
                  nowMs={nowMs}
                  initialProjectName={selectedProjectJump}
                  onSelectSession={setSelectedSession}
                />
              )}

              {tab === "workflows" &&
                (workflowMode === "kanban" ? (
                  <KanbanBoard
                    sessions={filteredSessions}
                    nowMs={nowMs}
                    initialLane={kanbanInitialLane}
                    onSelectSession={setSelectedSession}
                  />
                ) : (
                  <SessionsTreeView
                    sessions={filteredSessions}
                    nowMs={nowMs}
                    onSelectSession={setSelectedSession}
                  />
                ))}

              {tab === "analytics" && (
                <AnalyticsView
                  analytics={snapshot.analytics}
                  sessions={snapshot.sessions}
                  enabledProviders={enabledProviders}
                  onSelectSession={setSelectedSession}
                />
              )}

              {tab === "system" && (
                <SystemView
                  system={snapshot.system}
                  updatedAt={snapshot.updatedAt}
                  nowMs={nowMs}
                />
              )}
            </>
          )}
        </div>
      </div>

      {/* UI/UX Pro Max Rule #9: 5-item Mobile Bottom Navigation (44x44px+ touch targets) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/10 bg-[#080a10]/95 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`pressable relative flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl py-1 text-[10px] font-medium ${
                active ? "text-blue-300 bg-blue-500/15" : "text-slate-400 active:text-zinc-200"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate max-w-full leading-none px-0.5">{item.shortLabel}</span>
              {item.id === "workflows" && snapshot && snapshot.analytics.activeSessions > 0 && (
                <span className="absolute top-1.5 left-3.5 h-2 w-2 rounded-full bg-emerald-400" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Slide-Over Session Inspector */}
      <SessionInspector
        session={selectedSession}
        nowMs={nowMs}
        onClose={() => setSelectedSession(null)}
      />

      {/* Zero-Animation Raycast-Style Command Palette (Ctrl+K) */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        navActions={NAV_ITEMS.map((n) => ({
          id: n.id,
          label: n.label,
          run: () => setTab(n.id),
        }))}
        projects={snapshot?.projects ?? []}
        sessions={snapshot?.sessions ?? []}
        onSelectProject={(name) => {
          setSelectedProjectJump(name);
          setTab("architecture");
        }}
        onSelectSession={(s) => setSelectedSession(s)}
      />
    </div>
  );
}
