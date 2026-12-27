export type ProviderId =
  | "claude"
  | "codex"
  | "antigravity"
  | "cursor"
  | "gemini-cli"
  | "opencode";

export type ProviderStatus = "ok" | "signed_out" | "error";

export type SessionLane = "active" | "waiting" | "needs_attention" | "completed";

export interface QuotaBucket {
  usedPercent: number;
  remainingPercent: number;
  resetsAt: string | null;
  windowLabel?: string;
  description?: string | null;
}

export interface QuotaGroup {
  id: string;
  name: string;
  description?: string | null;
  fiveHour: QuotaBucket | null;
  weekly: QuotaBucket | null;
}

export interface ProviderBreakdown {
  id: string;
  label: string;
  usedPercent: number;
  remainingPercent: number;
  resetsAt: string | null;
}

export interface ProviderSnapshot {
  provider: ProviderId;
  name: string;
  status: ProviderStatus;
  plan?: string | null;
  error?: string | null;
  hint?: string | null;
  fiveHour: QuotaBucket | null;
  weekly: QuotaBucket | null;
  groups?: QuotaGroup[];
  breakdowns?: ProviderBreakdown[];
  extraUsage?: {
    isEnabled: boolean;
    monthlyLimit?: number | null;
    usedCredits?: number | null;
    utilization?: number | null;
  } | null;
  credits?: {
    hasCredits: boolean;
    unlimited: boolean;
    balance?: string | null;
  } | null;
  creditsInfo?: {
    available: number | null;
    unit: string;
    enabled: boolean;
    unlimited?: boolean;
    label: string;
  } | null;
  fetchedAt: string;
}

export interface TokenUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  reasoning: number;
  total: number;
}

export interface SubagentSummary {
  id: string;
  name: string;
  role?: string | null;
  task?: string | null;
  model?: string | null;
  status: "active" | "completed" | "error";
  turns: number;
  toolCalls: number;
  topTools?: Array<{ name: string; count: number }>;
  tokens: number;
  lastActivityAt: string | null;
}

export interface TimelineEvent {
  at: string | null;
  kind: "user" | "assistant" | "tool" | "subagent" | "error";
  label: string;
  detail?: string | null;
}

export interface SessionTodoItem {
  id: string;
  content: string;
  status: "pending" | "in_progress" | "completed";
}

export interface AgentSession {
  id: string;
  provider: ProviderId;
  title: string;
  project: string;
  projectKey?: string;
  gitBranch?: string | null;
  model?: string | null;
  lane: SessionLane;
  startedAt: string | null;
  lastActivityAt: string;
  durationSec: number;
  turnsCount: number;
  toolCallsCount: number;
  errorCount: number;
  topTools: Array<{ name: string; count: number }>;
  tokens: TokenUsage;
  estimatedCostUsd: number;
  subagents: SubagentSummary[];
  timeline: TimelineEvent[];
  todos?: SessionTodoItem[];
}

export interface ProviderConfigSummary {
  provider: ProviderId;
  installed: boolean;
  configFile?: string | null;
  defaultModel?: string | null;
  sandboxPolicy?: string | null;
  approvalMode?: string | null;
  reasoningEffort?: string | null;
  hooksCount: number;
  hookEvents: string[];
  skillsCount: number;
  skills: string[];
  agentsCount: number;
  agents: string[];
  commandsCount: number;
  commands: string[];
  rulesCount: number;
  rules: string[];
  mcpServers: string[];
  plugins: string[];
  memoryFiles: Array<{ name: string; sizeKb: number }>;
}

export interface ConfiguredAgent {
  id: string;
  name: string;
  description: string;
  model?: string | null;
  tools: string[];
  scope: "global" | "project";
}

export interface ProjectArchitecture {
  id: string;
  name: string;
  providers: ProviderId[];
  sessionsCount: number;
  activeSessions: number;
  subagentsCount: number;
  totalToolCalls: number;
  totalTokens: number;
  estimatedCostUsd: number;
  lastActivityAt: string;
  configuredAgents: ConfiguredAgent[];
  skills: string[];
  instructionFiles: string[];
  topTools: Array<{ name: string; count: number }>;
}

export interface LiveProcess {
  pid: number;
  name: string;
  category: ProviderId | "ollama" | "mcp" | "monitor" | "other";
  label: string;
  memoryMb: number;
  startedAt: string | null;
}

export interface AutomationItem {
  id: string;
  name: string;
  source: "claude" | "windows" | "antigravity" | "cursor";
  schedule: string;
  status: "active" | "idle";
}

export interface McpServerItem {
  name: string;
  source: "claude" | "codex" | "antigravity" | "cursor";
  status: "configured" | "running";
}

export interface SystemTelemetry {
  platform: string;
  cpuCount: number;
  memoryTotalGb: number;
  memoryUsedGb: number;
  memoryUsedPct: number;
  uptimeHours: number;
  processes: LiveProcess[];
  automations?: AutomationItem[];
  mcpServers?: McpServerItem[];
  enabledPlugins?: string[];
}

export interface WasteFinding {
  id: string;
  severity: "high" | "medium" | "tip";
  kind: "instruction_bloat" | "mcp_overhead" | "low_cache" | "opus_overkill" | "error_loop";
  title: string;
  detail: string;
  target?: string;
  metric?: string;
}

export interface BranchCostItem {
  branch: string;
  project: string;
  providers: ProviderId[];
  sessions: number;
  tokens: number;
  estimatedCostUsd: number;
  lastActivityAt: string;
}

export interface ErrorHotspot {
  sessionId: string;
  provider: ProviderId;
  title: string;
  project: string;
  errorCount: number;
  toolCallsCount: number;
  errorRatePct: number;
  lastActivityAt: string;
  repeatedTool?: string | null;
}

export interface AnalyticsSummary {
  totalSessions: number;
  activeSessions: number;
  totalSubagents: number;
  totalToolCalls: number;
  totalErrors: number;
  totalTokens: TokenUsage;
  cacheHitRatioPct: number;
  totalEstimatedCostUsd: number;
  todayEstimatedCostUsd: number;
  todaySessions: number;
  byProvider: Record<
    ProviderId,
    {
      sessions: number;
      active: number;
      subagents: number;
      toolCalls: number;
      tokens: number;
      estimatedCostUsd: number;
    }
  >;
  byModel: Array<{
    model: string;
    provider: ProviderId;
    sessions: number;
    tokens: number;
    estimatedCostUsd: number;
  }>;
  topTools: Array<{
    name: string;
    count: number;
    provider?: ProviderId;
  }>;
  dailyActivity: Array<{
    date: string;
    sessions: number;
    tokens: number;
    costUsd: number;
    toolCalls: number;
  }>;
  hourlyHeatmap?: number[][]; // 7 days (Sun..Sat) x 24 hours
  errorHotspots?: ErrorHotspot[];
  wasteCheckup?: WasteFinding[];
  byBranch?: BranchCostItem[];
}

export interface HistoryPoint {
  t: string;
  claude5h: number | null;
  claude7d: number | null;
  codex5h: number | null;
  codex7d: number | null;
  agyGemini5h: number | null;
  agyGemini7d: number | null;
  agy3p5h: number | null;
  agy3p7d: number | null;
  cursor5h?: number | null;
  cursor7d?: number | null;
  activeProcesses?: number;
  activeSessions?: number;
}

export interface DiscoveredModel {
  id: string;
  label: string;
  provider: ProviderId;
  installed: boolean;
  available: boolean;
  isDefault?: boolean;
  source: "cli" | "cache" | "quota" | "history" | "config";
  fiveHourRemainingPct: number | null;
  weeklyRemainingPct: number | null;
  status: ProviderStatus | "not_installed";
  recommendedRoles: Array<"orchestrator" | "coder" | "reviewer" | "fast">;
}

export interface MissionNode {
  id: string;
  role: "orchestrator" | "coder" | "frontend" | "tester" | "reviewer" | "worker";
  label: string;
  provider: ProviderId;
  model: string;
  status: "queued" | "running" | "waiting_approval" | "done" | "failed" | "aborted";
  dependsOn: string[];
  worktreeBranch?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  durationSec?: number;
  turns?: number;
  tokens?: number;
  estimatedCostUsd?: number;
  diffSummary?: string | null;
  outputSummary?: string | null;
  error?: string | null;
}

export interface MissionEdge {
  from: string;
  to: string;
  kind: "delegates" | "depends_on" | "reviews" | "handoff";
}

export interface LocalMission {
  id: string;
  project: string;
  goal: string;
  policy: "plan-only" | "worktree-pr";
  status: "planned" | "running" | "completed" | "failed" | "aborted" | "awaiting_review";
  startedAt: string;
  updatedAt: string;
  orchestratorModel: string;
  guardrails: {
    maxCostUsd: number;
    maxTurns: number;
    timeoutMin: number;
    oracleEnabled: boolean;
  };
  budgetUsedUsd: number;
  nodes: MissionNode[];
  edges: MissionEdge[];
  oracleVerdict?: {
    status: "pass" | "fail" | "skipped";
    model: string;
    summary: string;
    findings?: string[];
  } | null;
}

export interface LedgerSummaryItem {
  id: string;
  project: string;
  kind: "decision" | "convention" | "pitfall" | "handoff";
  title: string;
  authorProvider?: ProviderId;
  authorModel?: string | null;
  createdAt: string;
}

export interface SpawnGraphNode {
  id: string;
  parentId: string | null;
  label: string;
  role?: string | null;
  model?: string | null;
  status: "active" | "completed" | "error";
  tokens?: number;
  toolCalls?: number;
}

export interface SpawnGraphTree {
  rootId: string;
  provider: ProviderId;
  title: string;
  project: string;
  lastActivityAt: string;
  nodes: SpawnGraphNode[];
}

export interface HistoryDailyRollup {
  date: string;
  sessions: number;
  tokens: number;
  costUsd: number;
  errors: number;
  byProvider: Partial<
    Record<ProviderId, { sessions: number; tokens: number; costUsd: number }>
  >;
}

export interface HistoryModelScore {
  model: string;
  provider: ProviderId;
  sessions: number;
  avgDurationSec: number;
  totalTokens: number;
  totalCostUsd: number;
  costPerTurn: number;
  cacheHitPct: number;
  errorRatePct: number;
}

export interface HistoryProjectRollup {
  project: string;
  providers: ProviderId[];
  sessions: number;
  tokens: number;
  costUsd: number;
  lastActivityAt: string;
}

export interface HistoryFileHotspot {
  file: string;
  project: string;
  provider: ProviderId;
  edits: number;
  errors: number;
  lastEditedAt: string;
}

export interface HistoryArchiveEntry {
  id: string;
  provider: ProviderId;
  title: string;
  project: string;
  gitBranch?: string | null;
  model?: string | null;
  lastActivityAt: string;
  durationSec: number;
  turnsCount: number;
  toolCallsCount: number;
  errorCount: number;
  tokensTotal: number;
  estimatedCostUsd: number;
  subagentsCount: number;
}

export interface HistoryAllTimeSummary {
  totalSessions: number;
  totalTokens: number;
  totalCostUsd: number;
  totalErrors: number;
  cacheHitPct: number;
  byProvider: Partial<
    Record<ProviderId, { sessions: number; tokens: number; costUsd: number }>
  >;
}

export interface HistoryLakePayload {
  version: 1;
  updatedAt: string;
  totalIndexedSessions: number;
  dateRange: { earliest: string | null; latest: string | null };
  allTimeSummary?: HistoryAllTimeSummary;
  dailyRollups: HistoryDailyRollup[];
  quotaTimeseries: HistoryPoint[];
  modelScorecard: HistoryModelScore[];
  projectRollups: HistoryProjectRollup[];
  fileHotspots: HistoryFileHotspot[];
  recentArchive: HistoryArchiveEntry[];
  spawnTrees?: SpawnGraphTree[];
}

export interface UsageSnapshot {
  version: 2;
  updatedAt: string;
  source: "sync" | "local";
  enabledProviders?: ProviderId[];
  providers: Partial<Record<ProviderId, ProviderSnapshot>>;
  sessions: AgentSession[];
  projects?: ProjectArchitecture[];
  globalAgents?: ConfiguredAgent[];
  system: SystemTelemetry;
  analytics: AnalyticsSummary;
  history?: HistoryPoint[];
  availableModels?: DiscoveredModel[];
  missions?: LocalMission[];
  ledgerSummary?: LedgerSummaryItem[];
  spawnTrees?: SpawnGraphTree[];
  configInventory?: ProviderConfigSummary[];
}

export interface AuthUser {
  email: string;
  name: string;
  picture?: string | null;
}

export interface AttentionAckState {
  updatedAt: string;
  seen: Record<string, string>;
  dismissed: Record<string, string>;
  dismissedFleet: Record<string, string>;
}

export interface UserPreferences {
  updatedAt: string;
  visibleProviders: ProviderId[];
}

export interface UsageApiResponse {
  snapshot: UsageSnapshot | null;
  mode: "vercel" | "local";
  canLiveRefresh: boolean;
  staleMinutes: number | null;
  appName?: string;
  enabledProviders?: ProviderId[];
  user?: AuthUser | null;
}
