"use client";

import dynamic from "next/dynamic";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BellOff,
  Bot,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
  Inbox,
  Kanban,
  Languages,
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
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Wrench,
  X,
} from "lucide-react";
import { ALL_PROVIDERS, DEFAULT_ENABLED_PROVIDERS, isValidProviderId } from "@/lib/config";
import { formatCountdown, formatDuration, formatRelativeAgo, useI18n } from "@/lib/i18n";
import type { AgentSession, ProviderId, ProviderSnapshot, SessionLane, UsageApiResponse } from "@/lib/types";
import { QuotaGrid } from "./QuotaCards";
import {
  AgenticOsLogo,
  CopyCommandChip,
  DisplayMode,
  formatPercent,
  formatTokensCompact,
  formatUsd,
  LaneBadge,
  PROVIDER_THEMES,
  ProviderIcon,
} from "./shared";

function ViewSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-24 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="h-64 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
        <div className="h-64 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
      </div>
    </div>
  );
}

const AnalyticsView = dynamic(() => import("./AnalyticsView"), {
  ssr: false,
  loading: () => <ViewSkeleton />,
});
const ProjectArchitectureView = dynamic(() => import("./ProjectArchitectureView"), {
  ssr: false,
  loading: () => <ViewSkeleton />,
});
const SystemView = dynamic(() => import("./SystemView"), {
  ssr: false,
  loading: () => <ViewSkeleton />,
});
const KanbanBoard = dynamic(() => import("./KanbanBoard"), {
  ssr: false,
  loading: () => <ViewSkeleton />,
});
const SessionInspector = dynamic(() => import("./SessionInspector"), { ssr: false });
const CommandPalette = dynamic(() => import("./CommandPalette"), { ssr: false });
const AttentionInbox = dynamic(() => import("./AttentionInbox"), { ssr: false });
const FlowTraceView = dynamic(() => import("./FlowTraceView"), {
  ssr: false,
  loading: () => <ViewSkeleton />,
});
const OrchestratorView = dynamic(() => import("./OrchestratorView"), {
  ssr: false,
  loading: () => <ViewSkeleton />,
});
const ActivityFeedView = dynamic(() => import("./ActivityFeedView"), {
  ssr: false,
  loading: () => <ViewSkeleton />,
});
const WorkflowIntelligenceView = dynamic(() => import("./WorkflowIntelligenceView"), {
  ssr: false,
  loading: () => <ViewSkeleton />,
});
const ConfigExplorerView = dynamic(() => import("./ConfigExplorerView"), {
  ssr: false,
  loading: () => <ViewSkeleton />,
});
const SettingsView = dynamic(() => import("./SettingsView"), {
  ssr: false,
  loading: () => <ViewSkeleton />,
});

type TabId = "overview" | "orchestrator" | "workflows" | "analytics" | "system";

function SessionsTreeView({
  sessions,
  nowMs,
  onSelectSession,
}: {
  sessions: AgentSession[];
  nowMs: number;
  onSelectSession: (s: AgentSession) => void;
}) {
  const { t, locale, isRtl } = useI18n();
  const ChevronDir = isRtl ? ChevronLeft : ChevronRight;
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (sessions.length === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-10 text-center text-sm text-slate-400">
        {t.noSessionsMatch}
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
                    className="text-start text-xs sm:text-sm font-semibold text-white hover:text-blue-300 transition-colors line-clamp-2"
                  >
                    {s.title}
                  </button>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-400 tabular-nums">
                    <span>{formatRelativeAgo(s.lastActivityAt, nowMs, locale)}</span>
                    <span className="hidden sm:inline">•</span>
                    <span className="hidden sm:inline">
                      {t.durationLabel} {formatDuration(s.durationSec, locale)}
                    </span>
                    <span>•</span>
                    <span className="font-mono">{t.toolsCount(s.toolCallsCount)}</span>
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
                    <span className="tabular-nums">{t.subagentsCount(s.subagents.length)}</span>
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
                  <span>{t.open}</span>
                  <ChevronDir className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {hasSubs && isOpen && (
              <div className="border-t border-white/[0.06] bg-black/25 px-3.5 sm:px-4 py-3">
                <div className="mb-2 text-[11px] font-medium text-violet-300">
                  {t.subagentHierarchy(s.subagents.length)}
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
                      <div className="shrink-0 text-end font-mono text-[10px] text-slate-400 tabular-nums">
                        <div>{t.toolsCount(sub.toolCalls)}</div>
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
  const { t, locale, dir, isRtl, toggleLocale } = useI18n();
  const ChevronDir = isRtl ? ChevronLeft : ChevronRight;
  const navItems: Array<{
    id: TabId;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = useMemo(
    () => [
      { id: "overview", label: t.navOverview, shortLabel: t.navOverviewShort, icon: LayoutDashboard },
      { id: "orchestrator", label: t.tabOrchestrator, shortLabel: t.tabOrchestrator, icon: Network },
      { id: "workflows", label: t.navWorkflows, shortLabel: t.navWorkflowsShort, icon: Kanban },
      { id: "analytics", label: t.navAnalytics, shortLabel: t.navAnalyticsShort, icon: BarChart3 },
      { id: "system", label: t.navSystem, shortLabel: t.navSystemShort, icon: Server },
    ],
    [t]
  );

  const [data, setData] = useState<UsageApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [tab, setTab] = useState<TabId>("overview");
  const [workflowMode, setWorkflowMode] = useState<"kanban" | "list" | "activity" | "flow" | "intelligence">("kanban");
  const [systemSubTab, setSystemSubTab] = useState<"telemetry" | "config" | "settings">("telemetry");
  const [customVisibleProviders, setCustomVisibleProviders] = useState<ProviderId[] | null>(null);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsSavedAt, setPrefsSavedAt] = useState<string | null>(null);
  const [orchestratorSubTab, setOrchestratorSubTab] = useState<"missions" | "architecture">("missions");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const prevUnreadRef = useRef<number | null>(null);
  const [flowSelection, setFlowSelection] = useState<{ kind: "session" | "mission" | "tree"; id: string } | null>(null);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [seenAttentionMap, setSeenAttentionMap] = useState<Record<string, string>>({});
  const [dismissedAttentionMap, setDismissedAttentionMap] = useState<Record<string, string>>({});
  const [dismissedFleetAlerts, setDismissedFleetAlerts] = useState<Record<string, string>>({});
  const [recentlyUnreadIds, setRecentlyUnreadIds] = useState<Set<string>>(() => new Set());
  const [showDismissedInbox, setShowDismissedInbox] = useState(false);

  useEffect(() => {
    let localSeen: Record<string, string> = {};
    let localDismissed: Record<string, string> = {};
    let localFleet: Record<string, string> = {};
    try {
      const seenRaw = window.localStorage.getItem("agentic-os-seen-attention");
      if (seenRaw) localSeen = JSON.parse(seenRaw);
      const disRaw = window.localStorage.getItem("agentic-os-dismissed-attention");
      if (disRaw) localDismissed = JSON.parse(disRaw);
      const fleetRaw = window.localStorage.getItem("agentic-os-dismissed-fleet-alerts");
      if (fleetRaw) localFleet = JSON.parse(fleetRaw);
    } catch {
      // ignore corrupted localStorage
    }
    if (Object.keys(localSeen).length > 0) setSeenAttentionMap(localSeen);
    if (Object.keys(localDismissed).length > 0) setDismissedAttentionMap(localDismissed);
    if (Object.keys(localFleet).length > 0) setDismissedFleetAlerts(localFleet);

    // Sync cross-device read/handled state from server (non-fatal)
    let cancelled = false;
    fetch("/api/attention-ack", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.ack) return;
        const mergeMax = (a: Record<string, string>, b: Record<string, string>) => {
          const out = { ...a };
          for (const [k, v] of Object.entries(b || {})) {
            if (!out[k] || v >= out[k]) out[k] = v;
          }
          return out;
        };
        const serverSeen = (json.ack.seen || {}) as Record<string, string>;
        const serverDis = (json.ack.dismissed || {}) as Record<string, string>;
        const serverFleet = (json.ack.dismissedFleet || {}) as Record<string, string>;
        const mergedSeen = mergeMax(localSeen, serverSeen);
        const mergedDismissed = mergeMax(localDismissed, serverDis);
        const mergedFleet = { ...localFleet, ...serverFleet };
        setSeenAttentionMap(mergedSeen);
        setDismissedAttentionMap(mergedDismissed);
        setDismissedFleetAlerts(mergedFleet);
        try {
          window.localStorage.setItem("agentic-os-seen-attention", JSON.stringify(mergedSeen));
          window.localStorage.setItem("agentic-os-dismissed-attention", JSON.stringify(mergedDismissed));
          window.localStorage.setItem("agentic-os-dismissed-fleet-alerts", JSON.stringify(mergedFleet));
        } catch {
          // ignore
        }

        // Backfill any locally-read alerts to the server so Android widgets clear immediately
        const deltaSeen: Record<string, string> = {};
        const deltaDis: Record<string, string> = {};
        const deltaFleet: Record<string, string> = {};
        for (const [k, v] of Object.entries(localSeen)) {
          if (!serverSeen[k] || v > serverSeen[k]) deltaSeen[k] = v;
        }
        for (const [k, v] of Object.entries(localDismissed)) {
          if (!serverDis[k] || v > serverDis[k]) deltaDis[k] = v;
        }
        for (const [k, v] of Object.entries(localFleet)) {
          if (serverFleet[k] !== v) deltaFleet[k] = v;
        }
        if (Object.keys(deltaSeen).length > 0 || Object.keys(deltaDis).length > 0 || Object.keys(deltaFleet).length > 0) {
          fetch("/api/attention-ack", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ seen: deltaSeen, dismissed: deltaDis, dismissedFleet: deltaFleet }),
            keepalive: true,
          }).catch(() => {});
        }
      })
      .catch(() => {
        // non-fatal
      });
    return () => {
      cancelled = true;
    };
  }, []);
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
  const lastEtagRef = useRef<string | null>(null);

  const fetchUsage = useCallback(async (live = false) => {
    if (live) setRefreshing(true);
    try {
      const headers: HeadersInit = {};
      if (!live && lastEtagRef.current) {
        headers["If-None-Match"] = lastEtagRef.current;
      }
      const res = await fetch(`/api/usage${live ? "?live=1" : ""}`, {
        cache: "no-store",
        headers,
      });
      if (res.status === 304) {
        setError(null);
        setStorageUnavailable(false);
        return;
      }
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (res.status === 503) {
        setStorageUnavailable(true);
        setError(t.storageUnavailable);
        return;
      }
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `HTTP ${res.status}`);
      }
      const etag = res.headers.get("etag");
      if (etag) lastEtagRef.current = etag;
      const json = (await res.json()) as UsageApiResponse;
      setData(json);
      setError(null);
      setStorageUnavailable(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.loadingError);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useEffect(() => {
    fetchUsage(false);
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchUsage(false);
      }
    }, 5 * 60_000);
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

  // Hydrate cross-device provider visibility preferences
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("agentic-os-visible-providers");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((id): id is ProviderId => typeof id === "string" && isValidProviderId(id));
          if (valid.length > 0) setCustomVisibleProviders(valid);
        }
      }
    } catch {}

    let cancelled = false;
    fetch("/api/preferences", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled) return;
        const serverList = json?.preferences?.visibleProviders;
        if (Array.isArray(serverList)) {
          const valid = serverList.filter((id): id is ProviderId => typeof id === "string" && isValidProviderId(id));
          if (valid.length > 0) {
            setCustomVisibleProviders(valid);
            try {
              window.localStorage.setItem("agentic-os-visible-providers", JSON.stringify(valid));
            } catch {}
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const defaultProviders: ProviderId[] = useMemo(() => {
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
    return [...DEFAULT_ENABLED_PROVIDERS];
  }, [snapshot, data?.enabledProviders]);

  const enabledProviders: ProviderId[] = useMemo(() => {
    if (customVisibleProviders && customVisibleProviders.length > 0) {
      return customVisibleProviders;
    }
    return defaultProviders;
  }, [customVisibleProviders, defaultProviders]);

  // Reset provider filter chip if its provider was hidden in Settings
  useEffect(() => {
    if (providerFilter !== "all" && !enabledProviders.includes(providerFilter)) {
      setProviderFilter("all");
    }
  }, [enabledProviders, providerFilter]);

  const handleChangeVisibleProviders = useCallback(async (next: ProviderId[]) => {
    if (next.length === 0) return;
    setCustomVisibleProviders(next);
    try {
      window.localStorage.setItem("agentic-os-visible-providers", JSON.stringify(next));
    } catch {}
    setPrefsSaving(true);
    try {
      const res = await fetch("/api/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibleProviders: next }),
      });
      if (res.ok) {
        setPrefsSavedAt(new Date().toISOString());
      }
    } catch {
      // localStorage already updated
    } finally {
      setPrefsSaving(false);
    }
  }, []);

  const handleResetVisibleProviders = useCallback(async () => {
    setCustomVisibleProviders(null);
    try {
      window.localStorage.removeItem("agentic-os-visible-providers");
    } catch {}
    setPrefsSaving(true);
    try {
      const res = await fetch("/api/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibleProviders: defaultProviders }),
      });
      if (res.ok) {
        setPrefsSavedAt(new Date().toISOString());
      }
    } catch {} finally {
      setPrefsSaving(false);
    }
  }, [defaultProviders]);

  const visibleSessions = useMemo(
    () => (snapshot?.sessions ?? []).filter((s) => enabledProviders.includes(s.provider)),
    [snapshot, enabledProviders]
  );

  const filteredConfigInventory = useMemo(
    () => (snapshot?.configInventory ?? []).filter((c) => enabledProviders.includes(c.provider)),
    [snapshot, enabledProviders]
  );

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleSessions.filter((s) => {
      if (providerFilter !== "all" && s.provider !== providerFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.project.toLowerCase().includes(q) ||
        (s.model || "").toLowerCase().includes(q) ||
        (s.gitBranch || "").toLowerCase().includes(q)
      );
    });
  }, [visibleSessions, providerFilter, searchQuery]);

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
    const attentionSessions = visibleSessions.filter((s) => s.lane === "needs_attention");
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
          text: p.status === "signed_out" ? t.alertOffline(p.name) : t.alertError(p.name),
        });
      }
    }
    for (const b of buckets5h) {
      if (b.used >= 85) {
        alerts.push({
          id: `quota-${b.name}`,
          severity: "amber",
          text: t.alertQuotaHigh(b.name, formatPercent(b.used)),
        });
      }
    }
    if (attentionSessions.length > 0) {
      alerts.push({
        id: "attention-sessions",
        severity: "rose",
        text: t.alertAttentionSessions(attentionSessions.length),
        actionLabel: t.openKanban,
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
  }, [snapshot, visibleSessions, nowMs, enabledProviders, t]);

  const attentionItems = useMemo(() => {
    if (!snapshot) return [];
    const items: Array<{
      id: string;
      severity: "high" | "medium";
      kind: "session_blocked" | "session_waiting" | "mission_review" | "mission_failed";
      title: string;
      subtitle: string;
      reason: string;
      at: string;
      provider?: ProviderId;
      session?: AgentSession;
      mission?: NonNullable<typeof snapshot.missions>[number];
    }> = [];
    const hotspotIds = new Set(
      (snapshot.analytics?.errorHotspots || [])
        .filter((h) => h.errorCount >= 3)
        .map((h) => h.sessionId)
    );
    for (const s of visibleSessions) {
      if (s.lane === "needs_attention" || (hotspotIds.has(s.id) && s.lane !== "completed")) {
        items.push({
          id: `att-s-${s.id}`,
          severity: "high",
          kind: "session_blocked",
          title: s.title,
          subtitle: `${s.project}${s.model ? ` · ${s.model}` : ""}`,
          reason: t.inboxBlockedReason,
          at: s.lastActivityAt,
          provider: s.provider,
          session: s,
        });
      } else if (s.lane === "waiting") {
        items.push({
          id: `att-w-${s.id}`,
          severity: "medium",
          kind: "session_waiting",
          title: s.title,
          subtitle: `${s.project}${s.model ? ` · ${s.model}` : ""}`,
          reason: t.inboxWaitingReason,
          at: s.lastActivityAt,
          provider: s.provider,
          session: s,
        });
      }
    }
    for (const m of snapshot.missions || []) {
      if (m.status === "awaiting_review") {
        items.push({
          id: `att-m-${m.id}`,
          severity: "medium",
          kind: "mission_review",
          title: m.goal,
          subtitle: `${m.project} · ${m.id}`,
          reason: t.inboxMissionReview,
          at: m.updatedAt,
          mission: m,
        });
      } else if (m.status === "failed") {
        items.push({
          id: `att-mf-${m.id}`,
          severity: "high",
          kind: "mission_failed",
          title: m.goal,
          subtitle: `${m.project} · ${m.id}`,
          reason: t.inboxMissionFailed,
          at: m.updatedAt,
          mission: m,
        });
      }
    }
    return items.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === "high" ? -1 : 1;
      return new Date(b.at).getTime() - new Date(a.at).getTime();
    });
  }, [snapshot, visibleSessions, t]);

  const isItemDismissed = useCallback(
    (item: { id: string; at: string }) => {
      const ts = dismissedAttentionMap[item.id];
      return Boolean(ts && ts >= item.at);
    },
    [dismissedAttentionMap]
  );

  const isItemUnread = useCallback(
    (item: { id: string; at: string }) => {
      if (isItemDismissed(item)) return false;
      const seenTs = seenAttentionMap[item.id];
      return !seenTs || seenTs < item.at;
    },
    [isItemDismissed, seenAttentionMap]
  );

  const activeAttentionItems = useMemo(
    () => attentionItems.filter((item) => !isItemDismissed(item)),
    [attentionItems, isItemDismissed]
  );

  const dismissedAttentionCount = attentionItems.length - activeAttentionItems.length;

  const unreadAttentionCount = useMemo(
    () => activeAttentionItems.filter(isItemUnread).length,
    [activeAttentionItems, isItemUnread]
  );

  // Load sound alert preference (muted by default)
  useEffect(() => {
    try {
      setSoundEnabled(window.localStorage.getItem("agentic-os-sound-enabled") === "1");
    } catch {}
  }, []);

  const toggleSoundAlerts = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("agentic-os-sound-enabled", next ? "1" : "0");
      } catch {}
      if (next && typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
        Notification.requestPermission().catch(() => {});
      }
      return next;
    });
  }, []);

  // Dynamic browser tab title showing unread alerts & active sessions
  useEffect(() => {
    if (typeof document === "undefined") return;
    const activeCount = snapshot?.analytics?.activeSessions ?? 0;
    const parts: string[] = [];
    if (unreadAttentionCount > 0) parts.push(`(${unreadAttentionCount})`);
    if (activeCount > 0) parts.push(`● ${activeCount}`);
    document.title = parts.length > 0 ? `${parts.join(" ")} · ${appName}` : appName;
  }, [unreadAttentionCount, snapshot?.analytics?.activeSessions, appName]);

  // Opt-in Web Audio chime + Browser Notification when unread count rises
  useEffect(() => {
    if (loading || !snapshot) return;
    const prev = prevUnreadRef.current;
    prevUnreadRef.current = unreadAttentionCount;
    if (!soundEnabled || prev === null || unreadAttentionCount <= prev) return;

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
        gain.gain.setValueAtTime(0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
        osc.onended = () => ctx.close().catch(() => {});
      }
    } catch {}

    try {
      if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
        new Notification(appName, {
          body: t.alertAttentionSessions(unreadAttentionCount),
        });
      }
    } catch {}
  }, [unreadAttentionCount, soundEnabled, loading, snapshot, appName, t]);

  const displayedInboxItems = showDismissedInbox ? attentionItems : activeAttentionItems;

  const persistMap = (key: string, next: Record<string, string>) => {
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  };

  const syncAckToServer = useCallback(
    (payload: {
      seen?: Record<string, string>;
      dismissed?: Record<string, string>;
      dismissedFleet?: Record<string, string>;
    }) => {
      fetch("/api/attention-ack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {
        // non-fatal: local state already updated
      });
    },
    []
  );

  const openInbox = useCallback(() => {
    const unreadSet = new Set<string>();
    const nextSeen = { ...seenAttentionMap };
    const deltaSeen: Record<string, string> = {};
    for (const item of activeAttentionItems) {
      if (isItemUnread(item)) unreadSet.add(item.id);
      nextSeen[item.id] = item.at;
      deltaSeen[item.id] = item.at;
    }
    setRecentlyUnreadIds(unreadSet);
    setSeenAttentionMap(nextSeen);
    persistMap("agentic-os-seen-attention", nextSeen);
    if (Object.keys(deltaSeen).length > 0) {
      syncAckToServer({ seen: deltaSeen });
    }
    setInboxOpen(true);
  }, [activeAttentionItems, isItemUnread, seenAttentionMap, syncAckToServer]);

  const markSessionSeen = useCallback(
    (session: AgentSession) => {
      const deltaSeen = {
        [`att-s-${session.id}`]: session.lastActivityAt,
        [`att-w-${session.id}`]: session.lastActivityAt,
      };
      const nextSeen = { ...seenAttentionMap, ...deltaSeen };
      setSeenAttentionMap(nextSeen);
      persistMap("agentic-os-seen-attention", nextSeen);
      syncAckToServer({ seen: deltaSeen });
      setSelectedSession(session);
    },
    [seenAttentionMap, syncAckToServer]
  );

  const dismissAttentionItem = useCallback(
    (item: { id: string; at: string }) => {
      const delta = { [item.id]: item.at };
      const nextSeen = { ...seenAttentionMap, ...delta };
      const nextDismissed = { ...dismissedAttentionMap, ...delta };
      setSeenAttentionMap(nextSeen);
      setDismissedAttentionMap(nextDismissed);
      persistMap("agentic-os-seen-attention", nextSeen);
      persistMap("agentic-os-dismissed-attention", nextDismissed);
      syncAckToServer({ seen: delta, dismissed: delta });
    },
    [seenAttentionMap, dismissedAttentionMap, syncAckToServer]
  );

  const dismissAllAttentionItems = useCallback(() => {
    const nextSeen = { ...seenAttentionMap };
    const nextDismissed = { ...dismissedAttentionMap };
    const delta: Record<string, string> = {};
    for (const item of activeAttentionItems) {
      nextSeen[item.id] = item.at;
      nextDismissed[item.id] = item.at;
      delta[item.id] = item.at;
    }
    setSeenAttentionMap(nextSeen);
    setDismissedAttentionMap(nextDismissed);
    persistMap("agentic-os-seen-attention", nextSeen);
    persistMap("agentic-os-dismissed-attention", nextDismissed);
    if (Object.keys(delta).length > 0) {
      syncAckToServer({ seen: delta, dismissed: delta });
    }
  }, [activeAttentionItems, seenAttentionMap, dismissedAttentionMap, syncAckToServer]);

  const dismissFleetAlert = useCallback(
    (alert: { id: string; text: string }) => {
      const deltaFleet = { [alert.id]: alert.text };
      const next = { ...dismissedFleetAlerts, ...deltaFleet };
      setDismissedFleetAlerts(next);
      persistMap("agentic-os-dismissed-fleet-alerts", next);
      syncAckToServer({ dismissedFleet: deltaFleet });
    },
    [dismissedFleetAlerts, syncAckToServer]
  );

  const visibleFleetAlerts = useMemo(() => {
    if (!overviewMetrics) return [];
    return overviewMetrics.alerts.filter((al) => {
      if (dismissedFleetAlerts[al.id] === al.text) return false;
      if (al.id === "attention-sessions" && unreadAttentionCount === 0) return false;
      return true;
    });
  }, [overviewMetrics, dismissedFleetAlerts, unreadAttentionCount]);

  const stale = snapshot?.updatedAt
    ? (nowMs - new Date(snapshot.updatedAt).getTime()) / 60_000 > 25
    : false;

  const getCategoryDot = (category: string) => {
    if (category === "claude") return "bg-orange-400";
    if (category === "codex") return "bg-blue-400";
    if (category === "antigravity") return "bg-emerald-400";
    if (category === "cursor") return "bg-violet-400";
    if (category === "gemini-cli") return "bg-cyan-400";
    if (category === "opencode") return "bg-pink-400";
    return "bg-slate-400";
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row text-start" dir={dir}>
      {/* Desktop Sidebar (Left in LTR, Right in RTL) */}
      <aside className="hidden lg:flex lg:w-68 lg:shrink-0 lg:flex-col border-e border-white/[0.07] bg-[#090b11]/95 px-4 py-5 sticky top-0 h-screen">
        <div className="flex items-center gap-3 px-2 mb-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-[#0b101d]/95 shadow-lg shadow-black/40">
            <AgenticOsLogo className="h-7 w-7" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold tracking-tight text-white truncate">
              {appName}
            </div>
            <div className="text-[11px] text-slate-400 truncate">{t.appSubtitle}</div>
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
            {t.searchPlaceholder}
          </span>
          <kbd className="inline-flex items-center gap-0.5 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px]" dir="ltr">
            <Command className="h-2.5 w-2.5" />K
          </kbd>
        </button>

        {/* Agent Color Legend (Dynamic) */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-white/[0.06] bg-black/30 px-2.5 py-2 text-[10px]">
          {enabledProviders.map((pid) => {
            const theme = PROVIDER_THEMES[pid];
            return (
              <span key={pid} className={`inline-flex items-center gap-1 ${theme.badgeText}`}>
                <ProviderIcon id={pid} className="h-3 w-3" />
                {pid === "codex" ? "GPT" : pid === "antigravity" ? "AGY" : theme.shortName}
              </span>
            );
          })}
        </div>

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => {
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
                {t.syncStatus}
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                {data?.mode === "vercel" ? t.modeCloud : t.modeLocal}
              </span>
            </div>
            <div className="text-[11px] text-slate-200">
              {formatRelativeAgo(snapshot?.updatedAt, nowMs, locale)}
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
                title={t.logout}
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
            {/* Row 1 (Mobile) / Start side (Desktop): Full un-truncated title + compact icon controls on mobile */}
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex lg:hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-[#0b101d]/95">
                  <AgenticOsLogo className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1 overflow-hidden">
                  <h1 className="text-[14.5px] sm:text-base font-bold text-white sm:truncate">
                    <span className="xl:hidden">{appName}</span>
                    <span className="hidden xl:inline">
                      {appName} - {t.appSubtitle}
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
                    <span>{navItems.find((n) => n.id === tab)?.label}</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      {data?.mode === "vercel" ? (
                        <Cloud className="h-3 w-3 text-blue-400" />
                      ) : (
                        <Laptop className="h-3 w-3 text-emerald-400" />
                      )}
                    </span>
                    <span className="truncate">{formatRelativeAgo(snapshot?.updatedAt, nowMs, locale)}</span>
                  </div>
                </div>
              </div>

              {/* Mobile-only top-row quick icons (Lang + Theme + Refresh + Logout) */}
              <div className="flex sm:hidden items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={toggleLocale}
                  aria-label={t.langSwitchTitle}
                  title={t.langSwitchTitle}
                  className="pressable inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2 py-2 text-[10px] font-bold text-slate-200"
                >
                  <Languages className="h-3.5 w-3.5 text-sky-400" />
                  <span>{t.langSwitchLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab("system");
                    setSystemSubTab("settings");
                  }}
                  aria-label={t.openSettings}
                  title={t.openSettings}
                  className="pressable inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/5 p-2 text-xs font-medium text-slate-200"
                >
                  <Settings className="h-3.5 w-3.5 text-sky-300" />
                </button>
                <button
                  type="button"
                  onClick={toggleThemeMode}
                  aria-label={themeMode === "dark" ? t.themeToLight : t.themeToDark}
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
                  aria-label={t.refresh}
                  className="pressable inline-flex items-center justify-center rounded-xl border border-blue-500/30 bg-blue-500/15 p-2 text-xs font-semibold text-blue-200 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                </button>
                {data?.user && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="pressable rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:text-rose-300"
                    aria-label={t.logout}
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
                <span className="truncate">{navItems.find((n) => n.id === tab)?.label}</span>
                <span>•</span>
                {data?.mode === "vercel" ? (
                  <Cloud className="h-3 w-3 shrink-0 text-blue-400" />
                ) : (
                  <Laptop className="h-3 w-3 shrink-0 text-emerald-400" />
                )}
                <span className="truncate">{formatRelativeAgo(snapshot?.updatedAt, nowMs, locale)}</span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={openInbox}
                  aria-label={t.waitingForYou}
                  title={t.waitingForYou}
                  className={`pressable relative inline-flex items-center justify-center rounded-xl border p-1.5 ${
                    unreadAttentionCount > 0
                      ? "border-amber-500/45 bg-amber-500/15 text-amber-300"
                      : "border-white/10 bg-white/5 text-slate-300"
                  }`}
                >
                  <Inbox className="h-3.5 w-3.5" />
                  {unreadAttentionCount > 0 && (
                    <span className="absolute -top-1 -end-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white tabular-nums">
                      {unreadAttentionCount}
                    </span>
                  )}
                </button>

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
                    {t.used}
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
                    {t.remaining}
                  </button>
                </div>
              </div>
            </div>

            {/* Desktop / Tablet Action Controls (sm+) */}
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              {/* Attention Inbox Button */}
              <button
                type="button"
                onClick={openInbox}
                aria-label={t.waitingForYou}
                title={t.waitingForYou}
                className={`pressable relative inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                  unreadAttentionCount > 0
                    ? "border-amber-500/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                    : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                <Inbox className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{t.waitingForYou}</span>
                {unreadAttentionCount > 0 && (
                  <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none tabular-nums animate-pulse">
                    {unreadAttentionCount}
                  </span>
                )}
              </button>
              {/* Quick jump to Settings */}
              <button
                type="button"
                onClick={() => {
                  setTab("system");
                  setSystemSubTab("settings");
                }}
                aria-label={t.openSettings}
                title={t.openSettings}
                className={`pressable inline-flex items-center justify-center rounded-xl border p-2 text-xs font-medium ${
                  tab === "system" && systemSubTab === "settings"
                    ? "border-sky-500/45 bg-sky-500/15 text-sky-200"
                    : "border-white/10 bg-white/5 text-slate-300 hover:text-white"
                }`}
              >
                <Settings className="h-3.5 w-3.5" />
              </button>
              {/* Opt-in Sound Alerts toggle (muted by default) */}
              <button
                type="button"
                onClick={toggleSoundAlerts}
                aria-label={soundEnabled ? t.soundAlertsOn : t.soundAlertsOff}
                title={soundEnabled ? t.soundAlertsOn : t.soundAlertsOff}
                className={`pressable inline-flex items-center justify-center rounded-xl border p-2 text-xs font-medium ${
                  soundEnabled
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-white/10 bg-white/5 text-slate-400 hover:text-slate-200"
                }`}
              >
                {soundEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
              </button>
              {/* Language Switcher (EN LTR / HE RTL) */}
              <button
                type="button"
                onClick={toggleLocale}
                aria-label={t.langSwitchTitle}
                title={t.langSwitchTitle}
                className="pressable inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/40 hover:bg-sky-500/15"
              >
                <Languages className="h-3.5 w-3.5 text-sky-400" />
                <span>{t.langSwitchLabel}</span>
              </button>

              {/* Theme Mode toggle (Dark default / Light) */}
              <button
                type="button"
                onClick={toggleThemeMode}
                aria-label={themeMode === "dark" ? t.themeToLight : t.themeToDark}
                title={themeMode === "dark" ? t.themeToLight : t.themeToDark}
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
                  {t.used}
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
                  {t.remaining}
                </button>
              </div>

              {deferredInstallPrompt && (
                <button
                  type="button"
                  onClick={handleInstallPwa}
                  aria-label={t.installApp}
                  className="pressable inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.installApp}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => fetchUsage(Boolean(data?.canLiveRefresh))}
                disabled={refreshing}
                aria-label={t.refresh}
                className="pressable inline-flex items-center gap-1.5 rounded-xl border border-blue-500/30 bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-500/25 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                <span>{data?.canLiveRefresh ? t.liveRefresh : t.refresh}</span>
              </button>

              {data?.user && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="pressable lg:hidden rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:text-rose-300"
                  aria-label={t.logout}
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
                {/* Internal Kanban / List / Activity Feed / Flow / Intelligence Switcher */}
                <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar rounded-xl border border-white/10 bg-black/50 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setWorkflowMode("kanban")}
                    className={`pressable inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                      workflowMode === "kanban"
                        ? "bg-white/15 text-white"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Kanban className="h-3.5 w-3.5" />
                    {t.modeKanban}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkflowMode("list")}
                    className={`pressable inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                      workflowMode === "list"
                        ? "bg-white/15 text-white"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    {t.modeList}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkflowMode("activity")}
                    className={`pressable inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                      workflowMode === "activity"
                        ? "bg-white/15 text-white"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Activity className="h-3.5 w-3.5" />
                    {t.modeActivityFeed}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkflowMode("flow")}
                    className={`pressable inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                      workflowMode === "flow"
                        ? "bg-white/15 text-white"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Network className="h-3.5 w-3.5" />
                    {t.modeFlow}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkflowMode("intelligence")}
                    className={`pressable inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                      workflowMode === "intelligence"
                        ? "bg-white/15 text-white"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {t.modeIntelligence}
                  </button>
                </div>

                <div className="relative flex-1 sm:w-56">
                  <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.searchSessionOrProject}
                    className="w-full rounded-xl border border-white/10 bg-black/50 py-1.5 ps-8 pe-3 text-xs text-zinc-100 placeholder:text-slate-400 focus:border-blue-500/50 focus:outline-none"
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
                        <span>{pid === "all" ? t.allFilter : theme!.shortName}</span>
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
              <span>{t.staleBanner}</span>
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
          ) : !snapshot && storageUnavailable ? (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-8 text-center">
              <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-rose-400" />
              <h2 className="text-base sm:text-lg font-bold text-rose-100">
                {t.storageUnavailable}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-xs sm:text-sm text-rose-200/80">
                {t.storageUnavailableDesc}
              </p>
            </div>
          ) : !snapshot ? (
            <div className="rounded-2xl border border-white/10 bg-[#0c0e15]/95 p-8 text-center">
              <Cloud className="mx-auto mb-3 h-10 w-10 text-blue-400/80" />
              <h2 className="text-base sm:text-lg font-bold text-white">
                {t.waitingTitle}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-xs sm:text-sm text-slate-400">
                {t.waitingDesc(appName)}
              </p>
              <CopyCommandChip command="npm run sync" />
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {tab === "overview" && (
                <div className="space-y-5 sm:space-y-6">
                  {/* Smart Fleet Alerts Banner (zero noise when healthy) */}
                  {visibleFleetAlerts.length > 0 && (
                    <div className="space-y-2">
                      {visibleFleetAlerts.map((al) => (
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
                          <div className="flex items-center gap-1.5 shrink-0">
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
                            <button
                              type="button"
                              onClick={() => dismissFleetAlert(al)}
                              aria-label={t.dismissAlert}
                              title={t.dismissAlert}
                              className="pressable rounded-lg p-1 text-slate-300 hover:bg-black/30 hover:text-white"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Smart Routing & Capacity Advisor + Fleet Health Score (0-100) */}
                  {overviewMetrics?.recommended && (
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-white/[0.09] bg-[#0d111c]/95 px-4 py-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          title={t.healthTitle}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums ${
                            overviewMetrics.healthScore >= 85
                              ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                              : overviewMetrics.healthScore >= 60
                                ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                                : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>{t.healthLabel(overviewMetrics.healthScore)}</span>
                        </span>
                        <div className="flex items-center gap-2">
                          <Compass
                            className={`h-4 w-4 shrink-0 ${
                              PROVIDER_THEMES[overviewMetrics.recommended.provider].metricText
                            }`}
                          />
                          <div>
                            <span className="text-slate-300">{t.recommendedNext}</span>
                            <strong
                              className={`font-bold ${
                                PROVIDER_THEMES[overviewMetrics.recommended.provider].metricText
                              }`}
                            >
                              {overviewMetrics.recommended.label}
                            </strong>
                            <span className="text-slate-400 tabular-nums">
                              {" "}
                              {t.freeIn5h(formatPercent(overviewMetrics.recommended.remaining5h))}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 tabular-nums">
                        {overviewMetrics.headroom.map((h) => {
                          const theme = PROVIDER_THEMES[h.provider];
                          return (
                            <span
                              key={h.provider}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-mono text-[11px] ${theme.badgeBg} ${theme.badgeText}`}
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
                        <span className="truncate">{t.kpiLiveProcesses}</span>
                      </div>
                      <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-white">
                        {snapshot.system.processes.length}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {t.kpiActiveSessions(snapshot.analytics.activeSessions)}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3 sm:p-4">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Gauge className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                        <span className="truncate">{t.kpiPeak5h}</span>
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
                        <span className="truncate">{t.kpiPeakWeekly}</span>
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
                        <span className="truncate">{t.kpiSubagents}</span>
                      </div>
                      <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-white">
                        {snapshot.analytics.totalSubagents}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {t.kpiToolCalls(snapshot.analytics.totalToolCalls)}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3 sm:p-4">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Layers className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span className="truncate">{t.kpiCacheHit}</span>
                      </div>
                      <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-emerald-300">
                        {snapshot.analytics.cacheHitRatioPct}%
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {t.kpiTokens(formatTokensCompact(snapshot.analytics.totalTokens.total))}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3 sm:p-4">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <DollarSign className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                        <span className="truncate">{t.kpiApiValue}</span>
                      </div>
                      <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-white">
                        {formatUsd(snapshot.analytics.totalEstimatedCostUsd)}
                      </div>
                      <div className="truncate text-[10px] text-slate-400">
                        {t.kpiResetPrefix}
                        {overviewMetrics?.nextReset
                          ? formatCountdown(overviewMetrics.nextReset.resetsAt, nowMs, locale)
                          : "—"}
                      </div>
                    </div>
                  </div>

                  {/* Quotas Section */}
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                        <Gauge className="h-4 w-4 text-blue-400" />
                        {t.quotasSectionTitle}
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

                  {/* Live Kanban Summary Strip */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5 sm:p-4">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-white flex items-center gap-2">
                        <Kanban className="h-4 w-4 text-violet-400" />
                        {t.kanbanLiveTitle}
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
                        <span>{t.openKanbanBoard}</span>
                        <ChevronDir className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {(
                        [
                          { id: "active", label: t.laneActiveTitle, dot: "bg-emerald-400 animate-pulse", box: "border-emerald-500/25 bg-emerald-500/[0.07]", num: "text-emerald-300" },
                          { id: "waiting", label: t.laneWaitingShort, dot: "bg-amber-400", box: "border-amber-500/25 bg-amber-500/[0.07]", num: "text-amber-300" },
                          { id: "needs_attention", label: t.laneAttentionShort, dot: "bg-rose-400", box: "border-rose-500/25 bg-rose-500/[0.07]", num: "text-rose-300" },
                          { id: "completed", label: t.laneCompletedShort, dot: "bg-slate-400", box: "border-white/10 bg-white/[0.03]", num: "text-zinc-200" },
                        ] as const
                      ).map((lane) => {
                        const count = visibleSessions.filter((s) => s.lane === lane.id).length;
                        return (
                          <button
                            key={lane.id}
                            type="button"
                            onClick={() => {
                              setKanbanInitialLane(lane.id);
                              setWorkflowMode("kanban");
                              setTab("workflows");
                            }}
                            className={`pressable flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-start transition hover:brightness-110 ${lane.box}`}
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
                          {t.recentWorkflowsTitle}
                        </h2>
                        <button
                          type="button"
                          onClick={() => setTab("workflows")}
                          className="inline-flex items-center gap-1 text-xs text-blue-300 hover:text-blue-200"
                        >
                          <span>{t.openKanban}</span>
                          <ChevronDir className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="divide-y divide-white/[0.06]">
                        {visibleSessions.slice(0, 7).map((s) => {
                          const theme = PROVIDER_THEMES[s.provider];
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => markSessionSeen(s)}
                              className="pressable flex w-full items-center justify-between gap-2.5 py-2.5 px-1 text-start hover:bg-white/[0.03] rounded-lg"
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
                                    <span>{formatRelativeAgo(s.lastActivityAt, nowMs, locale)}</span>
                                    {s.subagents.length > 0 && (
                                      <span className="hidden xs:inline text-violet-300">
                                        • {t.subagentsCount(s.subagents.length)}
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
                          {t.liveProcessesTitle}
                        </h2>
                        <button
                          type="button"
                          onClick={() => setTab("system")}
                          className="inline-flex items-center gap-1 text-xs text-blue-300 hover:text-blue-200 tabular-nums"
                        >
                          <span>{t.viewAllCount(snapshot.system.processes.length)}</span>
                          <ChevronDir className="h-3.5 w-3.5" />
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

              {tab === "orchestrator" && (
                <div className="space-y-4">
                  <div className="inline-flex rounded-xl border border-white/10 bg-black/50 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setOrchestratorSubTab("missions")}
                      className={`pressable inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${
                        orchestratorSubTab === "missions"
                          ? "bg-white/15 text-white"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      <Network className="h-3.5 w-3.5 text-emerald-400" />
                      {t.subOrchestratorMissions}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrchestratorSubTab("architecture")}
                      className={`pressable inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${
                        orchestratorSubTab === "architecture"
                          ? "bg-white/15 text-white"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5 text-blue-400" />
                      {t.subProjectsArch}
                    </button>
                  </div>

                  {orchestratorSubTab === "missions" ? (
                    <OrchestratorView
                      availableModels={snapshot.availableModels ?? []}
                      projects={snapshot.projects ?? []}
                      missions={snapshot.missions ?? []}
                      ledgerSummary={snapshot.ledgerSummary ?? []}
                      onOpenMissionInFlow={(missionId) => {
                        setFlowSelection({ kind: "mission", id: missionId });
                        setWorkflowMode("flow");
                        setTab("workflows");
                      }}
                    />
                  ) : (
                    <ProjectArchitectureView
                      projects={snapshot.projects}
                      globalAgents={snapshot.globalAgents}
                      sessions={visibleSessions}
                      nowMs={nowMs}
                      initialProjectName={selectedProjectJump}
                      onSelectSession={markSessionSeen}
                    />
                  )}
                </div>
              )}

              {tab === "workflows" &&
                (workflowMode === "kanban" ? (
                  <KanbanBoard
                    sessions={filteredSessions}
                    nowMs={nowMs}
                    initialLane={kanbanInitialLane}
                    onSelectSession={markSessionSeen}
                  />
                ) : workflowMode === "activity" ? (
                  <ActivityFeedView
                    sessions={filteredSessions}
                    nowMs={nowMs}
                    onSelectSession={markSessionSeen}
                    onViewFlow={(sessionId) => {
                      setFlowSelection({ kind: "session", id: sessionId });
                      setWorkflowMode("flow");
                    }}
                  />
                ) : workflowMode === "flow" ? (
                  <FlowTraceView
                    sessions={filteredSessions}
                    missions={snapshot.missions ?? []}
                    spawnTrees={snapshot.spawnTrees ?? []}
                    initialSelection={flowSelection}
                  />
                ) : workflowMode === "intelligence" ? (
                  <WorkflowIntelligenceView
                    sessions={filteredSessions}
                    nowMs={nowMs}
                    onSelectSession={markSessionSeen}
                  />
                ) : (
                  <SessionsTreeView
                    sessions={filteredSessions}
                    nowMs={nowMs}
                    onSelectSession={markSessionSeen}
                  />
                ))}

              {tab === "analytics" && (
                <AnalyticsView
                  analytics={snapshot.analytics}
                  sessions={visibleSessions}
                  enabledProviders={enabledProviders}
                  onSelectSession={markSessionSeen}
                />
              )}

              {tab === "system" && (
                <div className="space-y-4">
                  <div className="inline-flex flex-wrap rounded-xl border border-white/10 bg-black/50 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setSystemSubTab("telemetry")}
                      className={`pressable inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${
                        systemSubTab === "telemetry"
                          ? "bg-white/15 text-white"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      <Server className="h-3.5 w-3.5 text-emerald-400" />
                      {t.subSystemTelemetry}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSystemSubTab("config")}
                      className={`pressable inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${
                        systemSubTab === "config"
                          ? "bg-white/15 text-white"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
                      {t.subConfigExplorer}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSystemSubTab("settings")}
                      className={`pressable inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${
                        systemSubTab === "settings"
                          ? "bg-white/15 text-white"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      <Settings className="h-3.5 w-3.5 text-violet-300" />
                      {t.subSystemSettings}
                    </button>
                  </div>

                  {systemSubTab === "config" ? (
                    <ConfigExplorerView configInventory={filteredConfigInventory} />
                  ) : systemSubTab === "settings" ? (
                    <SettingsView
                      visibleProviders={enabledProviders}
                      defaultProviders={defaultProviders}
                      providersSnapshot={snapshot.providers}
                      saving={prefsSaving}
                      savedAt={prefsSavedAt}
                      onChangeProviders={handleChangeVisibleProviders}
                      onReset={handleResetVisibleProviders}
                    />
                  ) : (
                    <SystemView
                      system={snapshot.system}
                      updatedAt={snapshot.updatedAt}
                      nowMs={nowMs}
                    />
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* 5-item Mobile Bottom Navigation (44x44px+ touch targets) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/10 bg-[#080a10]/95 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden">
        {navItems.map((item) => {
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
                <span className="absolute top-1.5 end-3.5 h-2 w-2 rounded-full bg-emerald-400" />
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
        onViewFlow={(sessionId) => {
          setFlowSelection({ kind: "session", id: sessionId });
          setWorkflowMode("flow");
          setTab("workflows");
        }}
      />

      {/* Attention Inbox Drawer */}
      <AttentionInbox
        open={inboxOpen}
        items={displayedInboxItems}
        recentlyUnreadIds={recentlyUnreadIds}
        dismissedCount={dismissedAttentionCount}
        showDismissed={showDismissedInbox}
        onToggleShowDismissed={() => setShowDismissedInbox((v) => !v)}
        onDismissItem={dismissAttentionItem}
        onDismissAll={dismissAllAttentionItems}
        nowMs={nowMs}
        onClose={() => setInboxOpen(false)}
        onInspectSession={markSessionSeen}
        onOpenFlowForSession={(sessionId) => {
          setFlowSelection({ kind: "session", id: sessionId });
          setWorkflowMode("flow");
          setTab("workflows");
        }}
        onOpenFlowForMission={(missionId) => {
          setFlowSelection({ kind: "mission", id: missionId });
          setWorkflowMode("flow");
          setTab("workflows");
        }}
      />

      {/* Raycast-Style Command Palette (Ctrl+K) */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        navActions={navItems.map((n) => ({
          id: n.id,
          label: n.label,
          run: () => setTab(n.id),
        }))}
        projects={snapshot?.projects ?? []}
        sessions={visibleSessions}
        onSelectProject={(name) => {
          setSelectedProjectJump(name);
          setOrchestratorSubTab("architecture");
          setTab("orchestrator");
        }}
        onSelectSession={markSessionSeen}
      />
    </div>
  );
}
