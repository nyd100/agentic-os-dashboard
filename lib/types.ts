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
}

export interface AuthUser {
  email: string;
  name: string;
  picture?: string | null;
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
