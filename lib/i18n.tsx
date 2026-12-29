"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ProviderId } from "./types";

export type Locale = "en" | "he";

export const DEFAULT_LOCALE: Locale =
  process.env.NEXT_PUBLIC_DEFAULT_LOCALE === "he" ? "he" : "en";

const STORAGE_KEY = "agentic-os-locale";

export interface Dictionary {
  // Common
  appSubtitle: string;
  langSwitchLabel: string;
  langSwitchTitle: string;
  themeToLight: string;
  themeToDark: string;
  refresh: string;
  liveRefresh: string;
  installApp: string;
  logout: string;
  open: string;
  close: string;
  details: string;
  all: string;
  allFilter: string;
  used: string;
  remaining: string;
  usedWord: string;
  remainingWord: string;
  noData: string;
  loadingError: string;
  syncStatus: string;
  modeCloud: string;
  modeLocal: string;
  searchPlaceholder: string;
  noResults: string;
  esc: string;

  // Navigation
  navOverview: string;
  navOverviewShort: string;
  navArchitecture: string;
  navArchitectureShort: string;
  navWorkflows: string;
  navWorkflowsShort: string;
  navAnalytics: string;
  navAnalyticsShort: string;
  navSystem: string;
  navSystemShort: string;

  // Command Palette
  cpPlaceholder: string;
  cpGroupNav: string;
  cpGroupProjects: string;
  cpGroupSessions: string;
  cpSubagents: string;
  cpSessions: string;

  // Status & Lane Badges
  statusOk: string;
  statusSignedOut: string;
  statusError: string;
  laneActive: string;
  laneActiveTitle: string;
  laneActiveShort: string;
  laneActiveSub: string;
  laneWaiting: string;
  laneWaitingTitle: string;
  laneWaitingShort: string;
  laneWaitingSub: string;
  laneAttention: string;
  laneAttentionTitle: string;
  laneAttentionShort: string;
  laneAttentionSub: string;
  laneCompleted: string;
  laneCompletedTitle: string;
  laneCompletedShort: string;
  laneCompletedSub: string;
  emptyLane: string;

  // Overview
  staleBanner: string;
  waitingTitle: string;
  waitingDesc: (appName: string) => string;
  healthLabel: (score: number) => string;
  healthTitle: string;
  recommendedNext: string;
  freeIn5h: (pct: string) => string;
  alertOffline: (name: string) => string;
  alertError: (name: string) => string;
  alertQuotaHigh: (name: string, pct: string) => string;
  alertAttentionSessions: (count: number) => string;
  openKanban: string;
  openKanbanBoard: string;
  kpiLiveProcesses: string;
  kpiActiveSessions: (count: number) => string;
  kpiPeak5h: string;
  kpiPeakWeekly: string;
  kpiSubagents: string;
  kpiToolCalls: (count: number) => string;
  kpiCacheHit: string;
  kpiTokens: (formatted: string) => string;
  kpiApiValue: string;
  kpiResetPrefix: string;
  quotasSectionTitle: string;
  kanbanLiveTitle: string;
  recentWorkflowsTitle: string;
  liveProcessesTitle: string;
  viewAllCount: (count: number) => string;
  subagentsCount: (count: number) => string;
  toolsCount: (count: number) => string;
  durationLabel: string;
  subagentHierarchy: (count: number) => string;
  noSessionsMatch: string;
  searchSessionOrProject: string;
  modeKanban: string;
  modeList: string;

  // Quota Cards
  signedOutTitle: string;
  errorTitle: string;
  window5h: string;
  window5hShort: string;
  window5hGemini: string;
  windowWeekly: string;
  windowWeekly7d: string;
  windowWeeklyGemini: string;
  windowMonthly: string;
  windowRequests: string;
  nearLimit: string;
  modelBreakdown: string;
  burnRate5h: string;
  burnRateStable: string;
  burnRateExhaust: (rate: number, eta: number) => string;
  burnRateSafe: (rate: number) => string;
  creditsBalance: string;
  trend5h: string;
  samplesCount: (n: number) => string;
  noQuotaData: (title: string) => string;

  // Session Inspector
  estCostValue: string;
  totalTokens: string;
  toolCallsLabel: string;
  cacheEfficiency: string;
  tokenBreakdown: string;
  subagentTree: (count: number) => string;
  topToolsInSession: string;
  recentTimeline: string;
  noTimelineEvents: string;

  // Project Architecture
  noProjectsFound: string;
  archTitle: string;
  archSubtitle: string;
  selectProject: string;
  lastActivity: string;
  sessionsWord: string;
  subagentsWord: string;
  tokensWord: string;
  valueWord: string;
  topologyTitle: string;
  topologyHint: string;
  topologyAria: (name: string) => string;
  activeSubagentsTitle: string;
  delegatedSessions: (count: number) => string;
  noSubagentsInProject: string;
  turnsCount: (n: number) => string;
  blueprintsTitle: string;
  definitionsCount: (n: number) => string;
  scopeProject: string;
  scopeGlobal: string;
  projectSkillsTitle: (count: number) => string;
  noProjectSkills: string;
  directSessionsTitle: (count: number) => string;
  allSessionsDelegated: string;

  // Analytics
  timeRange: string;
  range24h: string;
  range7d: string;
  rangeAll: string;
  exportCsv: string;
  exportJson: string;
  roiTitle: string;
  roiSubtitle: (usd: number, count: number) => string;
  roiMultiplier: string;
  estSavings: string;
  cacheSavings: string;
  usageValueLabel: (count: number) => string;
  todayPrefix: string;
  subagentsAndTools: string;
  toolsAndErrors: (tools: number, errors: number) => string;
  dailyByAgentTitle: string;
  todayLabel: string;
  heatmapTitle: string;
  heatmapHint: string;
  heatmapTooltip: (day: string, hour: string, val: number) => string;
  noHeatmapData: string;
  errorRadarTitle: string;
  totalErrorsCount: (n: number) => string;
  noErrorsFound: string;
  loopPrefix: string;
  highToolLoad: string;
  dailyActivityTitle: string;
  activeDaysCount: (n: number) => string;
  noDailyData: string;
  topToolsTitle: string;
  callsCount: (n: number) => string;
  byModelTitle: string;
  colModel: string;
  colProvider: string;
  colSessions: string;
  colTokens: string;
  colCost: string;
  weekdayShort: readonly string[];

  // System View
  sysProcesses: string;
  sysActiveNow: string;
  sysRam: string;
  sysCpuCores: string;
  sysUptime: string;
  sysSynced: string;
  sysAutomationsTitle: (n: number) => string;
  sysNoAutomations: string;
  sysActiveBadge: string;
  sysMcpTitle: (n: number) => string;
  sysNoMcp: string;
  sysPluginsTitle: (n: number) => string;
  sysLiveProcsTitle: string;
  sysByMemory: string;
  sysNoProcs: string;
  sysColProc: string;
  sysColCat: string;
  sysColRam: string;
  sysColStarted: string;
  sysSyncControlTitle: string;
  sysSyncControlDesc: string;

  // Login Page
  loginBadge: string;
  loginDesc: string;
  loginCta: string;
  loginOauthSetupTitle: string;
  loginOauthSetupDesc1: string;
  loginOauthSetupDesc2: string;
  loginOauthSetupDesc3: string;
  loginErrors: Record<string, string>;
  loginErrorFallback: string;

  // Widget Page
  widgetTokenInvalid: string;
  widgetLoadError: string;
  widgetLoading: string;
  widgetOpenDashboard: string;
  widgetNow: string;
  widgetFree: string;

  // Pacing, Waste Checkup, Branch Attribution, Lazy Loading
  loadingView: string;
  pacingFast: (ratio: number) => string;
  pacingUnder: string;
  pacingOn: string;
  pacingLabel: string;
  wasteTitle: string;
  wasteClean: string;
  wasteFoundCount: (n: number) => string;
  wasteHigh: string;
  wasteMedium: string;
  wasteTip: string;
  byBranchTitle: string;
  colBranch: string;
  colProject: string;
  noBranchData: string;

  // v2.0: Attention Inbox, Flow & Trace, Orchestrator Blueprint, History Lake
  tabOrchestrator: string;
  subOrchestratorMissions: string;
  subProjectsArch: string;
  modeFlow: string;
  waitingForYou: string;
  inboxEmpty: string;
  inboxAttentionCount: (n: number) => string;
  inboxBlockedReason: string;
  inboxWaitingReason: string;
  inboxMissionReview: string;
  inboxMissionFailed: string;
  jumpToFlow: string;
  jumpToSession: string;
  viewFlowTrace: string;
  flowGraphTitle: string;
  traceWaterfallTitle: string;
  passiveSessions: string;
  orchestratorMissions: string;
  spawnTreesLabel: string;
  nodeInspector: string;
  worktreeBranch: string;
  oracleVerdict: string;
  noFlowData: string;
  allEvents: string;
  errorsOnly: string;
  subagentsOnly: string;
  toolsOnly: string;
  readOnlyLocalBadge: string;
  readOnlyLocalDesc: string;
  discoveredModelsTitle: string;
  preFlightPickerTitle: string;
  selectOrchestrator: string;
  selectCoder: string;
  selectFrontend: string;
  selectReviewer: string;
  autoBestQuota: string;
  noneOptional: string;
  policyLabel: string;
  policyWorktreePr: string;
  policyPlanOnly: string;
  budgetCapUsd: string;
  maxTurnsLabel: string;
  oracleGateLabel: string;
  goalPlaceholder: string;
  generatedCommand: string;
  mcpConfigTitle: string;
  previewDag: string;
  localMissionsTitle: string;
  sharedLedgerTitle: string;
  noMissionsYet: string;
  noLedgerYet: string;
  notInstalled: string;
  openInFlow: string;
  historyLakeTitle: string;
  historyLakeSubtitle: string;
  loadingHistory: string;
  noHistoryYet: string;
  indexedSessions: string;
  heatmap365Title: string;
  metricSessions: string;
  metricCost: string;
  metricTokens: string;
  modelScorecardTitle: string;
  costPerTurn: string;
  errorRate: string;
  avgDuration: string;
  fileHotspotsTitle: string;
  archiveSearchTitle: string;
  archiveSearchPlaceholder: string;
  editsCount: (n: number) => string;
  quotaTrendTitle: string;
  inboxNewBadge: string;
  inboxReadBadge: string;
  inboxMarkHandled: string;
  inboxMarkAllHandled: string;
  inboxShowHandled: (n: number) => string;
  inboxHideHandled: string;
  dismissAlert: string;

  // v2.3: Activity Feed, Workflow Intelligence, Config Explorer, Todos, Cost Coverage, Sound
  modeActivityFeed: string;
  modeIntelligence: string;
  activityFeedTitle: string;
  activityFeedEmpty: string;
  loadMoreEvents: string;
  allProjects: string;
  concurrencyTitle: string;
  toolFlowTitle: string;
  errorPropTitle: string;
  complexityScatterTitle: string;
  parallelPeak: string;
  delegationRate: string;
  avgSubagents: string;
  noTransitionsYet: string;
  subSystemTelemetry: string;
  subConfigExplorer: string;
  configReadOnlyNote: string;
  hooksLabel: string;
  skillsLabel: string;
  agentsLabel: string;
  commandsLabel: string;
  rulesLabel: string;
  memoryFilesLabel: string;
  sandboxPolicyLabel: string;
  approvalModeLabel: string;
  tasksProgress: string;
  costCoverageLabel: string;
  costCoverageDesc: string;
  rangeAllTime: string;
  range365d: string;
  range90d: string;
  range30d: string;
  allTimeHistoryBanner: string;
  soundAlertsOn: string;
  soundAlertsOff: string;
  prevPage: string;
  nextPage: string;
  subSystemSettings: string;
  openSettings: string;
  settingsTitle: string;
  settingsSubtitle: string;
  settingsProvidersTitle: string;
  settingsProvidersHint: string;
  settingsSaved: string;
  settingsSyncedAcrossDevices: string;
  settingsResetDefaults: string;
  settingsMinOneProvider: string;
  settingsLocalCollectionTitle: string;
  settingsLocalCollectionDesc: string;
  settingsStatusConnected: string;
  settingsStatusSignedOut: string;
  settingsStatusNotSynced: string;
  storageUnavailable: string;
  storageUnavailableDesc: string;
}

const EN: Dictionary = {
  appSubtitle: "AI Agent Control Plane",
  langSwitchLabel: "עב",
  langSwitchTitle: "Switch to Hebrew (RTL)",
  themeToLight: "Switch to Light Mode",
  themeToDark: "Switch to Dark Mode",
  refresh: "Refresh",
  liveRefresh: "Live Refresh",
  installApp: "Install App",
  logout: "Sign out",
  open: "Open",
  close: "Close",
  details: "Details",
  all: "All",
  allFilter: "All",
  used: "Used",
  remaining: "Left",
  usedWord: "used",
  remainingWord: "remaining",
  noData: "No data available",
  loadingError: "Failed to load telemetry data",
  syncStatus: "Sync Status",
  modeCloud: "CLOUD",
  modeLocal: "LOCAL",
  searchPlaceholder: "Quick search...",
  noResults: "No results found",
  esc: "ESC",

  navOverview: "Control Center",
  navOverviewShort: "Overview",
  navArchitecture: "Project Architecture",
  navArchitectureShort: "Projects",
  navWorkflows: "Kanban & Workflows",
  navWorkflowsShort: "Kanban",
  navAnalytics: "Analytics & Costs",
  navAnalyticsShort: "Analytics",
  navSystem: "System & Processes",
  navSystemShort: "System",

  cpPlaceholder: "Jump to project, session, or view...",
  cpGroupNav: "Navigation",
  cpGroupProjects: "Projects",
  cpGroupSessions: "Recent Sessions",
  cpSubagents: "subagents",
  cpSessions: "sessions",

  statusOk: "Connected",
  statusSignedOut: "Signed Out",
  statusError: "Error",
  laneActive: "Active",
  laneActiveTitle: "Active Now",
  laneActiveShort: "Active",
  laneActiveSub: "Agents currently working",
  laneWaiting: "Waiting",
  laneWaitingTitle: "Waiting / Background",
  laneWaitingShort: "Waiting",
  laneWaitingSub: "Recently open sessions",
  laneAttention: "Attention",
  laneAttentionTitle: "Needs Attention",
  laneAttentionShort: "Alerts",
  laneAttentionSub: "Recent errors or blockers",
  laneCompleted: "Completed",
  laneCompletedTitle: "Completed",
  laneCompletedShort: "Done",
  laneCompletedSub: "Recent task history",
  emptyLane: "No sessions in this column",

  staleBanner:
    "Telemetry has not synced for over 25 minutes (your machine may be asleep or offline). Sync will resume automatically.",
  waitingTitle: "Waiting for first sync from your machine",
  waitingDesc: (appName) => `${appName} is ready and secured on Vercel. Run the sync command locally:`,
  healthLabel: (score) => `Health: ${score}/100`,
  healthTitle:
    "System Health Score (0-100): connected providers, quota headroom, error-free sessions, and sync freshness",
  recommendedNext: "Recommended next: ",
  freeIn5h: (pct) => `(${pct} free in 5h window)`,
  alertOffline: (name) => `${name} is currently signed out`,
  alertError: (name) => `${name} is reporting an error`,
  alertQuotaHigh: (name, pct) => `${name} reached ${pct} in the 5h window`,
  alertAttentionSessions: (count) =>
    `${count} ${count === 1 ? "session needs" : "sessions need"} attention on the Kanban board`,
  openKanban: "Open Kanban",
  openKanbanBoard: "Open Kanban Board",
  kpiLiveProcesses: "Live Processes",
  kpiActiveSessions: (count) => `${count} active sessions`,
  kpiPeak5h: "5h Peak",
  kpiPeakWeekly: "Weekly Peak",
  kpiSubagents: "Subagents",
  kpiToolCalls: (count) => `${count} tool calls`,
  kpiCacheHit: "Cache Hit",
  kpiTokens: (formatted) => `${formatted} tokens`,
  kpiApiValue: "Est. API Value",
  kpiResetPrefix: "Reset: ",
  quotasSectionTitle: "Usage Quotas (5-Hour & Weekly)",
  kanbanLiveTitle: "Live Kanban Status",
  recentWorkflowsTitle: "Recent Workflows",
  liveProcessesTitle: "Active Local Processes",
  viewAllCount: (count) => `View all (${count})`,
  subagentsCount: (count) => `${count} subagents`,
  toolsCount: (count) => `${count} tools`,
  durationLabel: "Duration:",
  subagentHierarchy: (count) => `Subagent Hierarchy (${count})`,
  noSessionsMatch: "No sessions match the current filter.",
  searchSessionOrProject: "Search session or project...",
  modeKanban: "Kanban",
  modeList: "List",

  signedOutTitle: "Account is currently signed out locally",
  errorTitle: "Failed to read quota",
  window5h: "5-Hour Window",
  window5hShort: "5h Limit",
  window5hGemini: "5h · Gemini",
  windowWeekly: "Weekly Limit",
  windowWeekly7d: "Weekly Limit (7 days)",
  windowWeeklyGemini: "Weekly · Gemini",
  windowMonthly: "Monthly",
  windowRequests: "Requests",
  nearLimit: "Near limit",
  modelBreakdown: "Breakdown by Model",
  burnRate5h: "Burn Rate (5h)",
  burnRateStable: "Stable (0%/hr)",
  burnRateExhaust: (rate, eta) => `${rate}%/hr · hits limit in ~${eta}h`,
  burnRateSafe: (rate) => `${rate}%/hr · safe until reset`,
  creditsBalance: "Credits / Resets",
  trend5h: "5-Hour Trend",
  samplesCount: (n) => `${n} samples`,
  noQuotaData: (title) => `${title}: No data available`,

  estCostValue: "Estimated Cost",
  totalTokens: "Total Tokens",
  toolCallsLabel: "Tool Calls",
  cacheEfficiency: "Cache Efficiency",
  tokenBreakdown: "Token Breakdown",
  subagentTree: (count) => `Subagent Tree (${count})`,
  topToolsInSession: "Top Tools in Session",
  recentTimeline: "Recent Execution Timeline",
  noTimelineEvents: "No events recorded for this session.",

  noProjectsFound: "No projects were discovered in the latest scan.",
  archTitle: "Project Selection & Subagent Architecture",
  archSubtitle:
    "Select a project to inspect its topology map, runtime subagent tree, agent blueprints, and attached skills",
  selectProject: "Select project",
  lastActivity: "Last activity:",
  sessionsWord: "sessions",
  subagentsWord: "subagents",
  tokensWord: "tokens",
  valueWord: "value",
  topologyTitle: "Interactive Topology Map (Project → Lead Agent → Subagents)",
  topologyHint: "Click any lead agent node to inspect details",
  topologyAria: (name) => `Agent architecture for ${name}`,
  activeSubagentsTitle: "Runtime Subagent Breakdown",
  delegatedSessions: (count) => `${count} delegated sessions`,
  noSubagentsInProject: "No subagents were spawned in recent sessions for this project.",
  turnsCount: (n) => `${n} turns`,
  blueprintsTitle: "Configured Agent Blueprints",
  definitionsCount: (n) => `${n} definitions`,
  scopeProject: "Project",
  scopeGlobal: "Global",
  projectSkillsTitle: (count) => `Project Skills (${count})`,
  noProjectSkills: "No project-scoped skills directory found (using global skills).",
  directSessionsTitle: (count) => `Direct Sessions (${count})`,
  allSessionsDelegated: "All sessions in this project delegated to subagents.",

  timeRange: "Range:",
  range24h: "24h",
  range7d: "7 days",
  rangeAll: "All",
  exportCsv: "Export CSV",
  exportJson: "Export JSON",
  roiTitle: "Subscription ROI Calculator (Flat Subscription vs. API Pay-As-You-Go)",
  roiSubtitle: (usd, count) =>
    `Estimated API equivalent value vs. estimated monthly subscriptions (~$${usd}/mo for ${count} active tools)`,
  roiMultiplier: "Value Multiple",
  estSavings: "Est. Savings",
  cacheSavings: "Cache Savings",
  usageValueLabel: (count) => `Usage Value (${count} sessions)`,
  todayPrefix: "Today:",
  subagentsAndTools: "Subagents & Tools",
  toolsAndErrors: (tools, errors) => `${tools} tools · ${errors} errors`,
  dailyByAgentTitle: "Daily Activity by Provider (Last 7 Days)",
  todayLabel: "Today",
  heatmapTitle: "Weekly Activity Heatmap (24×7)",
  heatmapHint: "Agent peak hours",
  heatmapTooltip: (day, hour, val) => `${day} · ${hour}:00 — intensity ${val}`,
  noHeatmapData: "Not enough hourly data to build the heatmap yet.",
  errorRadarTitle: "Error & Retry Loop Radar",
  totalErrorsCount: (n) => `${n} total errors`,
  noErrorsFound: "All clear — no stuck loops or unusual errors detected in recent sessions.",
  loopPrefix: "Loop:",
  highToolLoad: "High tool load",
  dailyActivityTitle: "Daily Activity",
  activeDaysCount: (n) => `${n} active days`,
  noDailyData: "No daily activity data yet.",
  topToolsTitle: "Top Active Tools (Tool Leaderboard)",
  callsCount: (n) => `${n} calls`,
  byModelTitle: "Breakdown by Model",
  colModel: "Model",
  colProvider: "Provider",
  colSessions: "Sessions",
  colTokens: "Tokens",
  colCost: "Est. Cost",
  weekdayShort: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],

  sysProcesses: "Agent Processes",
  sysActiveNow: "Active right now",
  sysRam: "RAM Usage",
  sysCpuCores: "CPU Cores",
  sysUptime: "Uptime",
  sysSynced: "Synced",
  sysAutomationsTitle: (n) => `Automations & Scheduled Tasks (${n})`,
  sysNoAutomations: "No scheduled tasks detected.",
  sysActiveBadge: "Active",
  sysMcpTitle: (n) => `Configured & Running MCP Servers (${n})`,
  sysNoMcp: "No MCP servers detected.",
  sysPluginsTitle: (n) => `Enabled Claude Plugins (${n})`,
  sysLiveProcsTitle: "Active Agent & MCP Processes",
  sysByMemory: "By memory usage",
  sysNoProcs: "No active agent processes detected during the last sync.",
  sysColProc: "Process / Service",
  sysColCat: "Category",
  sysColRam: "Memory (RAM)",
  sysColStarted: "Started",
  sysSyncControlTitle: "Local Background Sync Control",
  sysSyncControlDesc:
    "The local collector silently pushes sanitized telemetry to Vercel every 15 minutes.",

  loginBadge: "Protected Private Access",
  loginDesc:
    "Monitor quotas, live processes, subagents, and analytics for Claude Code, OpenAI Codex, Google Antigravity, and Cursor IDE.",
  loginCta: "Sign in with Google",
  loginOauthSetupTitle: "Google OAuth Configuration Required",
  loginOauthSetupDesc1: "Set ",
  loginOauthSetupDesc2: " and ",
  loginOauthSetupDesc3: " in Vercel and configure your Google Cloud Console Redirect URI to ",
  loginErrors: {
    unauthorized_email:
      "Access denied. This dashboard is private and restricted to the configured allowlisted account.",
    invalid_state: "Your sign-in request expired (state mismatch). Please try again.",
    oauth_not_configured:
      "Google OAuth or ALLOWED_EMAIL is not configured yet on Vercel (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / AUTH_SECRET / ALLOWED_EMAIL).",
    token_exchange_failed: "Failed to exchange code with Google. Check your Redirect URI.",
    access_denied: "Sign-in was cancelled by the user.",
    oauth_error: "OAuth authentication error. Please try again.",
  },
  loginErrorFallback: "Sign-in error. Please try again.",

  widgetTokenInvalid: "Missing or invalid widget token",
  widgetLoadError: "Failed to load widget data",
  widgetLoading: "Loading widget...",
  widgetOpenDashboard: "Open Dashboard",
  widgetNow: "Now",
  widgetFree: "Free",

  loadingView: "Loading view...",
  pacingFast: (ratio) => `Fast ×${ratio}`,
  pacingUnder: "Under pace",
  pacingOn: "On pace",
  pacingLabel: "Pace vs. window elapsed",
  wasteTitle: "Token Waste Checkup",
  wasteClean: "Optimized — no instruction bloat, low-cache sessions, or Opus overkill detected.",
  wasteFoundCount: (n) => `${n} finding${n === 1 ? "" : "s"}`,
  wasteHigh: "High",
  wasteMedium: "Medium",
  wasteTip: "Tip",
  byBranchTitle: "Cost by Git Branch",
  colBranch: "Branch",
  colProject: "Project",
  noBranchData: "No Git branch metadata recorded yet.",

  tabOrchestrator: "Orchestrator",
  subOrchestratorMissions: "Blueprint & Missions",
  subProjectsArch: "Projects",
  modeFlow: "Flow & Trace",
  waitingForYou: "Waiting for You",
  inboxEmpty: "All clear — no blocked sessions, errors, or missions awaiting review.",
  inboxAttentionCount: (n) => `${n} need attention`,
  inboxBlockedReason: "Needs attention / error loop detected",
  inboxWaitingReason: "Waiting for input or next turn",
  inboxMissionReview: "Isolated worktree ready for review",
  inboxMissionFailed: "Local mission failed",
  jumpToFlow: "Flow Graph",
  jumpToSession: "Inspect",
  viewFlowTrace: "View Flow & Trace",
  flowGraphTitle: "Execution Flow Graph (DAG)",
  traceWaterfallTitle: "Session Trace Waterfall",
  passiveSessions: "Sessions",
  orchestratorMissions: "Missions",
  spawnTreesLabel: "Spawn Trees",
  nodeInspector: "Node Inspector",
  worktreeBranch: "Worktree Branch",
  oracleVerdict: "Oracle Verdict",
  noFlowData: "No multi-step flow or subagent graph data available yet.",
  allEvents: "All",
  errorsOnly: "Errors",
  subagentsOnly: "Subagents",
  toolsOnly: "Tools",
  readOnlyLocalBadge: "Read-Only Web UI · Local-Only Execution",
  readOnlyLocalDesc: "No remote commands ever run from Vercel. Pick from your actually installed models below, then copy & run the generated command locally on your machine.",
  discoveredModelsTitle: "Discovered Local Models & Live Quotas",
  preFlightPickerTitle: "Pre-Flight Model Picker & Mission Blueprint",
  selectOrchestrator: "Orchestrator Model",
  selectCoder: "Coder Worker Model",
  selectFrontend: "Frontend / UI Worker (Optional)",
  selectReviewer: "Oracle / Reviewer Model",
  autoBestQuota: "Auto (Highest Remaining Quota)",
  noneOptional: "None",
  policyLabel: "Execution Policy",
  policyWorktreePr: "worktree-pr (Isolated Branch)",
  policyPlanOnly: "plan-only (Analyze Only)",
  budgetCapUsd: "Budget Cap ($)",
  maxTurnsLabel: "Max Turns",
  oracleGateLabel: "Cross-Model Oracle Review Gate",
  goalPlaceholder: "Describe the feature, fix, or refactor goal...",
  generatedCommand: "Copy-Ready Local CLI Command",
  mcpConfigTitle: "MCP Bridge Config (Cross-Model Tool Calling)",
  previewDag: "Live Blueprint DAG Preview",
  localMissionsTitle: "Local Orchestrator Missions",
  sharedLedgerTitle: "Shared Project Ledger",
  noMissionsYet: "No local missions recorded yet. Run `npm run orchestrate` locally to start.",
  noLedgerYet: "No ledger entries yet. Add decisions via `npm run ledger -- add ...`.",
  notInstalled: "Not installed",
  openInFlow: "Open DAG",
  historyLakeTitle: "Local History Lake (365 Days)",
  historyLakeSubtitle: "Aggregated locally in SQLite · zero raw conversation bodies uploaded",
  loadingHistory: "Loading 365-day history lake...",
  noHistoryYet: "No History Lake synced yet. Run `npm run index-history` or `npm run sync` locally.",
  indexedSessions: "Indexed Sessions",
  heatmap365Title: "365-Day Activity Heatmap",
  metricSessions: "Sessions",
  metricCost: "Cost ($)",
  metricTokens: "Tokens",
  modelScorecardTitle: "Model Efficiency Scorecard",
  costPerTurn: "Cost / Turn",
  errorRate: "Error %",
  avgDuration: "Avg Duration",
  fileHotspotsTitle: "Top Edited File Hotspots",
  archiveSearchTitle: "Cross-Agent Historical Archive",
  archiveSearchPlaceholder: "Search across historical sessions, projects, models...",
  editsCount: (n) => `${n} edits`,
  quotaTrendTitle: "90-Day Quota Saturation Trend",
  inboxNewBadge: "New",
  inboxReadBadge: "Read",
  inboxMarkHandled: "Handled",
  inboxMarkAllHandled: "Mark all handled",
  inboxShowHandled: (n) => `Show handled (${n})`,
  inboxHideHandled: "Hide handled",
  dismissAlert: "Dismiss",

  modeActivityFeed: "Activity Feed",
  modeIntelligence: "Intelligence",
  activityFeedTitle: "Global Cross-Provider Activity Feed",
  activityFeedEmpty: "No events match your current filters.",
  loadMoreEvents: "Load more events",
  allProjects: "All projects",
  concurrencyTitle: "Parallel Concurrency Timeline (Gantt)",
  toolFlowTitle: "Tool → Tool Execution Flow",
  errorPropTitle: "Error Propagation Map",
  complexityScatterTitle: "Session Complexity Scatter (Turns vs. Cost)",
  parallelPeak: "Parallel Peak",
  delegationRate: "Delegation Rate",
  avgSubagents: "Avg Subagents",
  noTransitionsYet: "Not enough consecutive tool calls yet.",
  subSystemTelemetry: "Telemetry & Processes",
  subConfigExplorer: "Config Explorer",
  configReadOnlyNote: "Read-only & secret-redacted inventory — env vars, API keys, and tokens are never read or uploaded.",
  hooksLabel: "Hooks",
  skillsLabel: "Skills",
  agentsLabel: "Agents",
  commandsLabel: "Commands",
  rulesLabel: "Rules",
  memoryFilesLabel: "Memory / Instructions",
  sandboxPolicyLabel: "Sandbox Policy",
  approvalModeLabel: "Approval Mode",
  tasksProgress: "Task / Todo Progress",
  costCoverageLabel: "API-Equivalent Estimate",
  costCoverageDesc: "Token costs are API-equivalent estimates computed from model rates for comparison — not your flat subscription invoice.",
  rangeAllTime: "All-Time",
  range365d: "365d",
  range90d: "90d",
  range30d: "30d",
  allTimeHistoryBanner: "Showing aggregated totals from your Local History Lake",
  soundAlertsOn: "Sound alerts on (click to mute)",
  soundAlertsOff: "Sound alerts muted (click to enable)",
  prevPage: "Prev",
  nextPage: "Next",
  subSystemSettings: "Settings",
  openSettings: "Settings",
  settingsTitle: "Dashboard & Provider Settings",
  settingsSubtitle: "Choose which AI tools appear across Overview, Kanban, Analytics, Config Explorer, and Android widgets.",
  settingsProvidersTitle: "Visible AI Tools",
  settingsProvidersHint: "Toggle tools on or off instantly. Changes sync securely across all your signed-in devices.",
  settingsSaved: "Saved & synced",
  settingsSyncedAcrossDevices: "Synced across devices",
  settingsResetDefaults: "Reset defaults",
  settingsMinOneProvider: "At least one tool must stay enabled.",
  settingsLocalCollectionTitle: "Local Data Collection (Zero-RCE)",
  settingsLocalCollectionDesc: "For security, the cloud dashboard cannot edit files on your PC. To stop collecting telemetry from a tool locally as well, update ENABLED_PROVIDERS in .env.local or re-run the setup wizard:",
  settingsStatusConnected: "Connected",
  settingsStatusSignedOut: "Signed out",
  settingsStatusNotSynced: "Not synced locally",
  storageUnavailable: "Storage unavailable",
  storageUnavailableDesc: "Could not reach cloud storage. Saved data was not modified — try refreshing later.",
};

const HE: Dictionary = {
  appSubtitle: "מערכת ניהול סוכנים",
  langSwitchLabel: "EN",
  langSwitchTitle: "Switch to English (LTR)",
  themeToLight: "מעבר למצב בהיר",
  themeToDark: "מעבר למצב כהה",
  refresh: "רענן",
  liveRefresh: "רענון חי",
  installApp: "התקן",
  logout: "התנתק",
  open: "פתח",
  close: "סגור",
  details: "פרטים",
  all: "הכול",
  allFilter: "הכל",
  used: "שימוש",
  remaining: "נותר",
  usedWord: "בשימוש",
  remainingWord: "נותר",
  noData: "אין נתונים זמינים",
  loadingError: "שגיאה בטעינת נתונים",
  syncStatus: "סטטוס סנכרון",
  modeCloud: "CLOUD",
  modeLocal: "LOCAL",
  searchPlaceholder: "חיפוש מהיר...",
  noResults: "לא נמצאו תוצאות",
  esc: "ESC",

  navOverview: "מרכז בקרה",
  navOverviewShort: "בקרה",
  navArchitecture: "ארכיטקטורת פרויקטים",
  navArchitectureShort: "פרויקטים",
  navWorkflows: "לוח Kanban ותהליכים",
  navWorkflowsShort: "קאנבן",
  navAnalytics: "אנליטיקס ועלויות",
  navAnalyticsShort: "אנליטיקס",
  navSystem: "תהליכים ומערכת",
  navSystemShort: "מערכת",

  cpPlaceholder: "קפוץ לפרויקט, סשן או מסך...",
  cpGroupNav: "ניווט",
  cpGroupProjects: "פרויקטים",
  cpGroupSessions: "סשנים אחרונים",
  cpSubagents: "תת-סוכנים",
  cpSessions: "סשנים",

  statusOk: "מחובר",
  statusSignedOut: "מנותק",
  statusError: "שגיאה",
  laneActive: "פעיל",
  laneActiveTitle: "פעילים עכשיו",
  laneActiveShort: "פעילים",
  laneActiveSub: "סוכנים שעובדים כרגע",
  laneWaiting: "ממתין",
  laneWaitingTitle: "ממתינים / ברקע",
  laneWaitingShort: "ממתינים",
  laneWaitingSub: "סשנים פתוחים לאחרונה",
  laneAttention: "תשומת לב",
  laneAttentionTitle: "דורש תשומת לב",
  laneAttentionShort: "תשומת לב",
  laneAttentionSub: "שגיאות או חסימות אחרונות",
  laneCompleted: "הושלם",
  laneCompletedTitle: "הושלמו",
  laneCompletedShort: "הושלמו",
  laneCompletedSub: "היסטוריית משימות אחרונות",
  emptyLane: "אין סשנים בעמודה זו",

  staleBanner:
    "הנתונים לא סונכרנו ביותר מ-25 דקות (ייתכן שהמחשב כבוי או בשינה). הסנכרון יתחדש אוטומטית.",
  waitingTitle: "ממתין לסנכרון ראשון מהמחשב",
  waitingDesc: (appName) => `${appName} מוכן ומאובטח ב-Vercel. הרץ במחשב את פקודת הסנכרון:`,
  healthLabel: (score) => `בריאות: ${score}/100`,
  healthTitle:
    "ציון בריאות מערכת (0-100): חיבורי סוכנים, זמינות מכסות, סשנים ללא שגיאות ועדכניות סנכרון",
  recommendedNext: "מומלץ למשימה הבאה: ",
  freeIn5h: (pct) => `(פנוי ${pct} בחלון 5h)`,
  alertOffline: (name) => `${name} מנותק כרגע`,
  alertError: (name) => `${name} במצב שגיאה`,
  alertQuotaHigh: (name, pct) => `${name} הגיע ל-${pct} בחלון 5 שעות`,
  alertAttentionSessions: (count) => `${count} סשנים דורשים תשומת לב בלוח ה-Kanban`,
  openKanban: "פתח קאנבן",
  openKanbanBoard: "פתח לוח Kanban",
  kpiLiveProcesses: "תהליכים חיים",
  kpiActiveSessions: (count) => `${count} סשנים פעילים`,
  kpiPeak5h: "שיא 5 שעות",
  kpiPeakWeekly: "שיא שבועי",
  kpiSubagents: "תת-סוכנים",
  kpiToolCalls: (count) => `${count} קריאות כלים`,
  kpiCacheHit: "Cache Hit",
  kpiTokens: (formatted) => `${formatted} טוקנים`,
  kpiApiValue: "שווי API מוערך",
  kpiResetPrefix: "איפוס: ",
  quotasSectionTitle: "מגבלות שימוש (5 שעות ושבועית)",
  kanbanLiveTitle: "מצב לוח Kanban חי",
  recentWorkflowsTitle: "תהליכי עבודה אחרונים",
  liveProcessesTitle: "תהליכים פעילים במחשב",
  viewAllCount: (count) => `הכל (${count})`,
  subagentsCount: (count) => `${count} תת-סוכנים`,
  toolsCount: (count) => `${count} כלים`,
  durationLabel: "משך:",
  subagentHierarchy: (count) => `היררכיית תת-סוכנים (${count})`,
  noSessionsMatch: "לא נמצאו סשנים התואמים לסינון הנוכחי.",
  searchSessionOrProject: "חיפוש סשן או פרויקט...",
  modeKanban: "Kanban",
  modeList: "רשימה",

  signedOutTitle: "החשבון מנותק כרגע במחשב המקומי",
  errorTitle: "שגיאה בקריאת המכסה",
  window5h: "חלון 5 שעות",
  window5hShort: "מגבלת 5 שעות",
  window5hGemini: "5 שעות · Gemini",
  windowWeekly: "מגבלה שבועית",
  windowWeekly7d: "מגבלה שבועית (7 ימים)",
  windowWeeklyGemini: "שבועי · Gemini",
  windowMonthly: "חודשי",
  windowRequests: "בקשות",
  nearLimit: "קרוב למגבלה",
  modelBreakdown: "פירוט לפי מודלים",
  burnRate5h: "קצב שריפה (5h)",
  burnRateStable: "יציב (0%/שעה)",
  burnRateExhaust: (rate, eta) => `${rate}%/ש׳ · יסתיים בעוד ~${eta}ש׳`,
  burnRateSafe: (rate) => `${rate}%/ש׳ · יספיק עד האיפוס`,
  creditsBalance: "יתרת קרדיטים / Resets",
  trend5h: "מגמת 5 שעות",
  samplesCount: (n) => `${n} דגימות`,
  noQuotaData: (title) => `${title}: אין נתונים זמינים`,

  estCostValue: "שווי עלות מוערך",
  totalTokens: "סה״כ טוקנים",
  toolCallsLabel: "קריאות לכלים",
  cacheEfficiency: "יעילות Cache",
  tokenBreakdown: "פירוט טוקנים",
  subagentTree: (count) => `עץ תת-סוכנים (${count})`,
  topToolsInSession: "כלים עיקריים בסשן",
  recentTimeline: "ציר זמן פעילות אחרונה",
  noTimelineEvents: "אין אירועים מתועדים בסשן זה.",

  noProjectsFound: "לא נמצאו פרויקטים בסריקה האחרונה.",
  archTitle: "בחירת פרויקט ומיפוי ארכיטקטורת תת-סוכנים",
  archSubtitle:
    "בחר פרויקט כדי לראות את מפת הצמתים, עץ תת-הסוכנים, הגדרות Agent Blueprints ו-Skills משויכים",
  selectProject: "בחר פרויקט",
  lastActivity: "פעילות אחרונה:",
  sessionsWord: "סשנים",
  subagentsWord: "תת-סוכנים",
  tokensWord: "טוקנים",
  valueWord: "שווי",
  topologyTitle: "מפת טופולוגיה אינטראקטיבית (פרויקט ← סוכן ראשי ← תת-סוכנים)",
  topologyHint: "לחץ על כל סוכן ראשי לפתיחת פרטים",
  topologyAria: (name) => `ארכיטקטורת סוכנים עבור ${name}`,
  activeSubagentsTitle: "פירוט תת-סוכנים בפועל",
  delegatedSessions: (count) => `${count} סשנים עם האצלה`,
  noSubagentsInProject: "לא הופעלו תת-סוכנים בסשנים האחרונים של פרויקט זה.",
  turnsCount: (n) => `${n} תורות`,
  blueprintsTitle: "סוכנים מוגדרים (Agent Blueprints)",
  definitionsCount: (n) => `${n} הגדרות`,
  scopeProject: "פרויקט",
  scopeGlobal: "גלובלי",
  projectSkillsTitle: (count) => `Skills משויכים לפרויקט (${count})`,
  noProjectSkills: "לא נמצאה תיקיית Skills ייעודית בתוך הפרויקט (נעשה שימוש ב-Skills הגלובליים).",
  directSessionsTitle: (count) => `סשנים ישירים נוספים (${count})`,
  allSessionsDelegated: "כל הסשנים בפרויקט זה הפעילו תת-סוכנים.",

  timeRange: "טווח זמן:",
  range24h: "24 שעות",
  range7d: "7 ימים",
  rangeAll: "הכול",
  exportCsv: "ייצוא CSV",
  exportJson: "ייצוא JSON",
  roiTitle: "מחשבון ROI למנויים (מנוי קבוע מול תשלום API)",
  roiSubtitle: (usd, count) =>
    `שווי שימוש API מוערך מול עלות מנויים חודשית משוערת (~$${usd}/חודש עבור ${count} מערכות פעילות)`,
  roiMultiplier: "מכפיל ערך",
  estSavings: "חיסכון משוער",
  cacheSavings: "חיסכון Cache",
  usageValueLabel: (count) => `שווי שימוש (${count} סשנים)`,
  todayPrefix: "היום:",
  subagentsAndTools: "תת-סוכנים וכלים",
  toolsAndErrors: (tools, errors) => `${tools} כלים · ${errors} שגיאות`,
  dailyByAgentTitle: "פעילות יומית לפי סוכן (7 ימים אחרונים)",
  todayLabel: "היום",
  heatmapTitle: "מפת חום פעילות שבועית (24×7)",
  heatmapHint: "שעות עומס סוכנים",
  heatmapTooltip: (day, hour, val) => `יום ${day} · ${hour}:00 — עוצמה ${val}`,
  noHeatmapData: "אין מספיק נתוני שעות לבניית מפת חום.",
  errorRadarTitle: "רדאר שגיאות ולופים חוזרים",
  totalErrorsCount: (n) => `${n} שגיאות כולל`,
  noErrorsFound: "נקי מתקלות — לא זוהו לופים תקועים או שגיאות חריגות בסשנים האחרונים.",
  loopPrefix: "לופ:",
  highToolLoad: "עומס כלים",
  dailyActivityTitle: "פעילות יומית",
  activeDaysCount: (n) => `${n} ימים פעילים`,
  noDailyData: "אין נתוני פעילות יומית",
  topToolsTitle: "הכלים הכי פעילים (Tool Leaderboard)",
  callsCount: (n) => `${n} קריאות`,
  byModelTitle: "פירוט לפי מודל",
  colModel: "מודל",
  colProvider: "ספק",
  colSessions: "סשנים",
  colTokens: "טוקנים",
  colCost: "שווי עלות",
  weekdayShort: ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"],

  sysProcesses: "תהליכי סוכנים",
  sysActiveNow: "פעילים כרגע",
  sysRam: "זיכרון RAM",
  sysCpuCores: "ליבות מעבד",
  sysUptime: "זמן פעילות",
  sysSynced: "סונכרן",
  sysAutomationsTitle: (n) => `אוטומציות ומשימות מתוזמנות (${n})`,
  sysNoAutomations: "לא נמצאו משימות מתוזמנות.",
  sysActiveBadge: "פעיל",
  sysMcpTitle: (n) => `שרתי MCP מוגדרים ופעילים (${n})`,
  sysNoMcp: "לא זוהו שרתי MCP.",
  sysPluginsTitle: (n) => `פלאגינים פעילים ב-Claude (${n})`,
  sysLiveProcsTitle: "תהליכי סוכנים ושרתי MCP פעילים",
  sysByMemory: "לפי צריכת זיכרון",
  sysNoProcs: "לא זוהו תהליכי סוכנים פעילים ברגע הסנכרון האחרון.",
  sysColProc: "תהליך / שירות",
  sysColCat: "קטגוריה",
  sysColRam: "זיכרון (RAM)",
  sysColStarted: "הופעל",
  sysSyncControlTitle: "שליטה בסנכרון האוטומטי במחשב",
  sysSyncControlDesc: "הסוכן המקומי מסנכרן את כל הטלמטריה ל-Vercel כל 15 דקות ברקע בצורה שקטה.",

  loginBadge: "גישה פרטית מוגנת",
  loginDesc:
    "ניטור מכסות, תהליכים, תת-סוכנים ואנליטיקס עבור Claude Code, OpenAI Codex, Google Antigravity ו-Cursor IDE.",
  loginCta: "התחבר עם Google ID",
  loginOauthSetupTitle: "נדרשת הגדרת Google OAuth ב-Vercel",
  loginOauthSetupDesc1: "הוסף את ",
  loginOauthSetupDesc2: " ו-",
  loginOauthSetupDesc3: " ב-Vercel והגדר Redirect URI ב-Google Cloud Console לכתובת ",
  loginErrors: {
    unauthorized_email: "הגישה חסומה. הדשבורד הזה מוגן ומורשה אך ורק עבור החשבון המוגדר.",
    invalid_state: "פג תוקף בקשת ההתחברות (State mismatch). נסה להתחבר שוב.",
    oauth_not_configured:
      "מפתחות Google OAuth או ALLOWED_EMAIL עדיין לא הוגדרו ב-Vercel (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / AUTH_SECRET / ALLOWED_EMAIL).",
    token_exchange_failed: "שגיאה באימות הקוד מול שרתי Google. בדוק את ה-Redirect URI.",
    access_denied: "ההתחברות בוטלה על ידי המשתמש.",
    oauth_error: "שגיאת אימות מול Google. נסה שוב.",
  },
  loginErrorFallback: "שגיאת התחברות. נסה שוב.",

  widgetTokenInvalid: "טוקן ווידג׳ט חסר או שגוי",
  widgetLoadError: "שגיאת טעינה",
  widgetLoading: "טוען ווידג׳ט...",
  widgetOpenDashboard: "פתח דשבורד",
  widgetNow: "עכשיו",
  widgetFree: "פנוי",

  loadingView: "טוען תצוגה...",
  pacingFast: (ratio) => `קצב מהיר ×${ratio}`,
  pacingUnder: "מתחת לקצב",
  pacingOn: "קצב מאוזן",
  pacingLabel: "קצב ביחס לזמן שחלף בחלון",
  wasteTitle: "ביקורת בזבוז טוקנים (Token Waste Checkup)",
  wasteClean: "יעיל ונקי — לא זוהו קובצי הוראות מנופחים, Cache נמוך או בזבוז מודלים.",
  wasteFoundCount: (n) => `${n} ממצאים`,
  wasteHigh: "גבוה",
  wasteMedium: "בינוני",
  wasteTip: "טיפ",
  byBranchTitle: "עלות לפי Git Branch",
  colBranch: "Branch",
  colProject: "פרויקט",
  noBranchData: "אין עדיין נתוני ענפי Git בסשנים האחרונים.",

  tabOrchestrator: "אורקסטרטור",
  subOrchestratorMissions: "תכנון ומשימות",
  subProjectsArch: "פרויקטים",
  modeFlow: "זרימה ו־Trace",
  waitingForYou: "ממתין לך",
  inboxEmpty: "הכל נקי — אין סשנים תקועים, שגיאות או משימות שממתינות לאישור.",
  inboxAttentionCount: (n) => `${n} דורשים טיפול`,
  inboxBlockedReason: "דורש תשומת לב / זוהתה לולאת שגיאות",
  inboxWaitingReason: "ממתין לקלט או לצעד הבא",
  inboxMissionReview: "ענף Worktree מבודד מוכן לבדיקה",
  inboxMissionFailed: "משימה לוקאלית נכשלה",
  jumpToFlow: "תרשים זרימה",
  jumpToSession: "פתח סשן",
  viewFlowTrace: "הצג זרימה ו־Trace",
  flowGraphTitle: "תרשים זרימת משימה (DAG)",
  traceWaterfallTitle: "מפל שלבי הרצה (Trace Waterfall)",
  passiveSessions: "סשנים",
  orchestratorMissions: "משימות",
  spawnTreesLabel: "עצי האצלה",
  nodeInspector: "פרטי צומת",
  worktreeBranch: "ענף Worktree",
  oracleVerdict: "פסק דין Oracle",
  noFlowData: "אין עדיין נתוני זרימה או תת־סוכנים להצגה.",
  allEvents: "הכל",
  errorsOnly: "שגיאות",
  subagentsOnly: "תת־סוכנים",
  toolsOnly: "כלים",
  readOnlyLocalBadge: "דשבורד לקריאה בלבד · הרצה לוקאלית בלבד",
  readOnlyLocalDesc: "אין שום הרצת פקודות מרחוק דרך Vercel. בחר מודלים מתוך מה שמותקן בפועל אצלך במחשב, והעתק את הפקודה להרצה לוקאלית.",
  discoveredModelsTitle: "מודלים זמינים במחשב ומכסות חיות",
  preFlightPickerTitle: "בחירת מודלים מראש ותכנון משימה (Blueprint)",
  selectOrchestrator: "מודל מנצח (Orchestrator)",
  selectCoder: "מודל מבצע (Coder)",
  selectFrontend: "מודל UI / Frontend (אופציונלי)",
  selectReviewer: "מודל מבקר (Oracle / Reviewer)",
  autoBestQuota: "אוטומטי (הכי הרבה מכסה פנויה)",
  noneOptional: "ללא",
  policyLabel: "מדיניות הרצה",
  policyWorktreePr: "worktree-pr (ענף מבודד לאישור)",
  policyPlanOnly: "plan-only (תכנון וניתוח בלבד)",
  budgetCapUsd: "תקרת תקציב ($)",
  maxTurnsLabel: "מקסימום צעדים",
  oracleGateLabel: "שער ביקורת Oracle ממודל אחר",
  goalPlaceholder: "תאר את הפיצ׳ר, התיקון או הריפקטור...",
  generatedCommand: "פקודת CLI מוכנה להרצה לוקאלית",
  mcpConfigTitle: "הגדרת MCP Bridge (חיבור בין מודלים)",
  previewDag: "תצוגה מקדימה של תרשים ה־DAG",
  localMissionsTitle: "משימות אורקסטרטור לוקאליות",
  sharedLedgerTitle: "יומן החלטות משותף (Ledger)",
  noMissionsYet: "אין עדיין משימות לוקאליות. הרץ `npm run orchestrate` במחשב שלך.",
  noLedgerYet: "אין עדיין רשומות ביומן. הוסף החלטות עם `npm run ledger -- add ...`.",
  notInstalled: "לא מותקן",
  openInFlow: "פתח DAG",
  historyLakeTitle: "אגם ההיסטוריה הלוקאלית (365 יום)",
  historyLakeSubtitle: "מאוגרג מקומית ב־SQLite · אפס תוכן שיחות גולמי מועלה לענן",
  loadingHistory: "טוען היסטוריית 365 יום...",
  noHistoryYet: "טרם סונכרנה היסטוריה מורחבת. הרץ `npm run index-history` או `npm run sync` מקומית.",
  indexedSessions: "סשנים מאונדקסים",
  heatmap365Title: "מפת חום פעילות ל־365 יום",
  metricSessions: "סשנים",
  metricCost: "עלות ($)",
  metricTokens: "טוקנים",
  modelScorecardTitle: "כרטיס יעילות מודלים",
  costPerTurn: "עלות / תור",
  errorRate: "% שגיאות",
  avgDuration: "משך ממוצע",
  fileHotspotsTitle: "קבצים חמים (נערכים בתדירות גבוהה)",
  archiveSearchTitle: "חיפוש היסטורי חוצה־סוכנים",
  archiveSearchPlaceholder: "חפש לפי סשן, פרויקט או מודל...",
  editsCount: (n) => `${n} עריכות`,
  quotaTrendTitle: "מגמת עומס מכסות (90 יום)",
  inboxNewBadge: "חדש",
  inboxReadBadge: "נקרא",
  inboxMarkHandled: "טופל",
  inboxMarkAllHandled: "סמן הכל כטופל",
  inboxShowHandled: (n) => `הצג שטופלו (${n})`,
  inboxHideHandled: "הסתר שטופלו",
  dismissAlert: "הסתר התראה",

  modeActivityFeed: "פיד פעילות",
  modeIntelligence: "אינטליגנציה",
  activityFeedTitle: "פיד פעילות גלובלי חוצה־סוכנים",
  activityFeedEmpty: "אין אירועים שתואמים לסינון הנוכחי.",
  loadMoreEvents: "טען עוד אירועים",
  allProjects: "כל הפרויקטים",
  concurrencyTitle: "ציר זמן מקביליות (Gantt)",
  toolFlowTitle: "זרימת כלים (Tool → Tool)",
  errorPropTitle: "מפת הפצת שגיאות",
  complexityScatterTitle: "פיזור מורכבות סשנים (תורות מול עלות)",
  parallelPeak: "שיא מקביליות",
  delegationRate: "אחוז האצלה",
  avgSubagents: "ממוצע תת־סוכנים",
  noTransitionsYet: "אין עדיין מספיק קריאות כלים רצופות.",
  subSystemTelemetry: "טלמטריה ותהליכים",
  subConfigExplorer: "סייר הגדרות",
  configReadOnlyNote: "תצוגה לקריאה בלבד ומסוננת סודות — משתני סביבה, מפתחות API וטוקנים לעולם לא נקראים או מועלים.",
  hooksLabel: "Hooks",
  skillsLabel: "Skills",
  agentsLabel: "סוכנים",
  commandsLabel: "פקודות",
  rulesLabel: "חוקים",
  memoryFilesLabel: "קובצי זיכרון / הוראות",
  sandboxPolicyLabel: "מדיניות Sandbox",
  approvalModeLabel: "מצב אישורים",
  tasksProgress: "התקדמות משימות (Todos)",
  costCoverageLabel: "הערכה שוות־ערך ל־API",
  costCoverageDesc: "העלויות הן הערכה שוות־ערך לפי תעריפי API לצורכי השוואה — לא החיוב בפועל של המנוי הקבוע שלך.",
  rangeAllTime: "כל הזמנים",
  range365d: "365 יום",
  range90d: "90 יום",
  range30d: "30 יום",
  allTimeHistoryBanner: "מציג סיכום מצטבר מלא מאגם ההיסטוריה המקומית",
  soundAlertsOn: "התראות קוליות פעילות (לחץ להשתקה)",
  soundAlertsOff: "התראות קוליות מושתקות (לחץ להפעלה)",
  prevPage: "הקודם",
  nextPage: "הבא",
  subSystemSettings: "הגדרות",
  openSettings: "הגדרות",
  settingsTitle: "הגדרות דשבורד וכלים מנוטרים",
  settingsSubtitle: "בחר אילו כלי AI יוצגו בלוח הבקרה, Kanban, אנליטיקס, סייר הגדרות ובווידג׳טים באנדרואיד.",
  settingsProvidersTitle: "כלים מוצגים",
  settingsProvidersHint: "הפעל או הסתר כלים באופן מיידי. הבחירה מסתנכרנת בצורה מאובטחת בין כל המכשירים המחוברים.",
  settingsSaved: "נשמר וסונכרן",
  settingsSyncedAcrossDevices: "מסונכרן בין מכשירים",
  settingsResetDefaults: "איפוס לברירת מחדל",
  settingsMinOneProvider: "חייב להישאר לפחות כלי אחד פעיל.",
  settingsLocalCollectionTitle: "איסוף נתונים מקומי (Zero-RCE)",
  settingsLocalCollectionDesc: "מטעמי אבטחה, הדשבורד בענן אינו משנה קבצים במחשב שלך. כדי להפסיק גם את האיסוף המקומי של כלי מסוים, עדכן את ENABLED_PROVIDERS בקובץ .env.local או הרץ את אשף ההתקנה:",
  settingsStatusConnected: "מחובר",
  settingsStatusSignedOut: "מנותק",
  settingsStatusNotSynced: "לא מסונכרן מקומית",
  storageUnavailable: "האחסון אינו זמין כרגע (Storage unavailable)",
  storageUnavailableDesc: "לא ניתן להתחבר לאחסון בענן כרגע. הנתונים השמורים לא נפגעו — נסה לרענן שוב בעוד כמה רגעים.",
};

const DICTS: Record<Locale, Dictionary> = { en: EN, he: HE };

interface I18nContextValue {
  locale: Locale;
  dir: "ltr" | "rtl";
  isRtl: boolean;
  setLocale: (loc: Locale) => void;
  toggleLocale: () => void;
  t: Dictionary;
}

const I18nContext = createContext<I18nContextValue>({
  locale: DEFAULT_LOCALE,
  dir: DEFAULT_LOCALE === "he" ? "rtl" : "ltr",
  isRtl: DEFAULT_LOCALE === "he",
  setLocale: () => {},
  toggleLocale: () => {},
  t: DICTS[DEFAULT_LOCALE],
});

function applyHtmlLocale(loc: Locale) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = loc;
  document.documentElement.dir = loc === "he" ? "rtl" : "ltr";
}

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "he") {
        setLocaleState(saved);
        applyHtmlLocale(saved);
        return;
      }
    } catch {}
    applyHtmlLocale(DEFAULT_LOCALE);
  }, []);

  const setLocale = useCallback((loc: Locale) => {
    setLocaleState(loc);
    try {
      localStorage.setItem(STORAGE_KEY, loc);
    } catch {}
    applyHtmlLocale(loc);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: Locale = prev === "en" ? "he" : "en";
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {}
      applyHtmlLocale(next);
      return next;
    });
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      dir: locale === "he" ? "rtl" : "ltr",
      isRtl: locale === "he",
      setLocale,
      toggleLocale,
      t: DICTS[locale],
    }),
    [locale, setLocale, toggleLocale]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}

// ---------------------------------------------------------------------------
// Localized Formatters & Collector-String Translators
// ---------------------------------------------------------------------------
export function formatDuration(sec: number, locale: Locale): string {
  if (!sec || sec < 60) {
    const s = Math.max(1, sec || 0);
    return locale === "he" ? `${s} שנ׳` : `${s}s`;
  }
  const mins = Math.floor(sec / 60);
  if (mins < 60) {
    return locale === "he" ? `${mins} דק׳` : `${mins}m`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (locale === "he") {
    return remMins > 0 ? `${hrs}ש׳ ${remMins}ד׳` : `${hrs} שעות`;
  }
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

export function formatCountdown(iso: string | null, nowMs: number, locale: Locale): string {
  if (!iso) {
    return locale === "he" ? "לא התחיל חלון פעיל" : "No active window yet";
  }
  const targetMs = new Date(iso).getTime();
  if (Number.isNaN(targetMs)) return "—";
  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  if (diffSec <= 0) {
    return locale === "he" ? "מתאפס עכשיו" : "Resetting now";
  }

  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);

  if (locale === "he") {
    const daysWord = days === 1 ? "יום" : `${days} ימים`;
    const hoursWord = hours === 1 ? "שעה" : `${hours} שעות`;
    const minsWord = mins === 1 ? "דקה" : `${mins} דק׳`;
    if (days > 0) return hours > 0 ? `בעוד ${daysWord} ו-${hoursWord}` : `בעוד ${daysWord}`;
    if (hours > 0) return mins > 0 ? `בעוד ${hoursWord} ו-${minsWord}` : `בעוד ${hoursWord}`;
    const m = Math.max(1, mins);
    return `בעוד ${m} ${m === 1 ? "דקה" : "דקות"}`;
  }

  if (days > 0) return hours > 0 ? `in ${days}d ${hours}h` : `in ${days}d`;
  if (hours > 0) return mins > 0 ? `in ${hours}h ${mins}m` : `in ${hours}h`;
  return `in ${Math.max(1, mins)}m`;
}

export function formatResetExact(iso: string | null, locale: Locale): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diffHours = (d.getTime() - Date.now()) / 3600_000;
  const tag = locale === "he" ? "he-IL" : "en-US";
  if (diffHours < 24 && diffHours > -1) {
    return d.toLocaleTimeString(tag, { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleString(tag, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelativeAgo(
  iso: string | null | undefined,
  nowMs: number,
  locale: Locale
): string {
  if (!iso) return locale === "he" ? "טרם סונכרן" : "Not synced yet";
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (diffSec < 45) return locale === "he" ? "לפני רגע" : "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) {
    return locale === "he"
      ? mins === 1
        ? "לפני דקה"
        : `לפני ${mins} דק׳`
      : `${mins}m ago`;
  }
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return locale === "he"
      ? hours === 1
        ? "לפני שעה"
        : `לפני ${hours} שעות`
      : `${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  return locale === "he"
    ? days === 1
      ? "לפני יום"
      : `לפני ${days} ימים`
    : `${days}d ago`;
}

export function formatShortReset(raw: string | null | undefined, locale: Locale): string {
  if (!raw || raw === "—" || raw === "עכשיו") {
    if (raw === "עכשיו") return locale === "he" ? "עכשיו" : "Now";
    return locale === "he" ? "פנוי" : "Free";
  }
  if (locale === "he") {
    return raw
      .replace("d ", "י׳ ")
      .replace("h ", "ש׳ ")
      .replace(/d$/, "י׳")
      .replace(/h$/, "ש׳")
      .replace(/m$/, "ד׳");
  }
  return raw;
}

export function localizeWindowLabel(raw: string | null | undefined, locale: Locale): string {
  if (!raw) return "";
  if (locale === "he") return raw;
  const map: Record<string, string> = {
    "5 שעות": "5h",
    "שבועי": "Weekly",
    "חודשי": "Monthly",
    "בקשות": "Requests",
  };
  return map[raw] || raw.replace("בקשות", "requests");
}

export function localizeHint(
  raw: string | null | undefined,
  provider: ProviderId,
  locale: Locale
): string {
  if (!raw) return "";
  if (locale === "he" || !/[\u0590-\u05FF]/.test(raw)) return raw;
  if (provider === "claude") {
    return "Run `claude auth login` in your terminal to connect Claude Code and display 5h/weekly quotas.";
  }
  if (provider === "codex") {
    return "Run `codex login` in your terminal to connect OpenAI Codex.";
  }
  if (provider === "cursor") {
    return "Sign in to Cursor IDE or set CURSOR_SESSION_TOKEN in .env.local to display Cursor quotas.";
  }
  return "Sign in to Google Antigravity (`agy`) to display Gemini and third-party model quotas.";
}
