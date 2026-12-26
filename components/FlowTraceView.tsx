"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  GitBranch,
  Layers,
  Loader2,
  Network,
  ShieldCheck,
  Terminal,
  Wrench,
  XCircle,
} from "lucide-react";
import { formatDuration, useI18n } from "@/lib/i18n";
import type {
  AgentSession,
  LocalMission,
  MissionEdge,
  MissionNode,
  ProviderId,
  SpawnGraphTree,
  TimelineEvent,
} from "@/lib/types";
import { formatTokensCompact, formatUsd, PROVIDER_THEMES, ProviderIcon } from "./shared";

interface DisplayNode {
  id: string;
  label: string;
  role: string;
  provider: ProviderId;
  model: string;
  status: "queued" | "running" | "active" | "waiting_approval" | "done" | "completed" | "failed" | "error" | "aborted";
  layer: number;
  tokens?: number;
  durationSec?: number;
  estimatedCostUsd?: number;
  toolCalls?: number;
  worktreeBranch?: string | null;
  diffSummary?: string | null;
  outputSummary?: string | null;
  error?: string | null;
}

interface DisplayEdge {
  from: string;
  to: string;
  kind: MissionEdge["kind"];
}

function statusMeta(status: DisplayNode["status"]) {
  switch (status) {
    case "running":
    case "active":
      return { color: "#38BDF8", badge: "bg-sky-500/20 text-sky-300 border-sky-500/40", pulse: true, label: "Running" };
    case "done":
    case "completed":
      return { color: "#10B981", badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40", pulse: false, label: "Done" };
    case "failed":
    case "error":
      return { color: "#F43F5E", badge: "bg-rose-500/20 text-rose-300 border-rose-500/40", pulse: false, label: "Error" };
    case "waiting_approval":
      return { color: "#F59E0B", badge: "bg-amber-500/20 text-amber-300 border-amber-500/40", pulse: true, label: "Review" };
    case "aborted":
      return { color: "#94A3B8", badge: "bg-slate-500/20 text-slate-300 border-slate-500/40", pulse: false, label: "Aborted" };
    default:
      return { color: "#64748B", badge: "bg-white/10 text-slate-300 border-white/15", pulse: false, label: "Queued" };
  }
}

function buildGraphFromMission(m: LocalMission): { nodes: DisplayNode[]; edges: DisplayEdge[] } {
  const layerMap = new Map<string, number>();
  const byId = new Map<string, MissionNode>(m.nodes.map((n) => [n.id, n]));
  const getLayer = (id: string, depth = 0): number => {
    if (layerMap.has(id)) return layerMap.get(id)!;
    if (depth > 8) return depth;
    const node = byId.get(id);
    if (!node || !node.dependsOn || node.dependsOn.length === 0) {
      layerMap.set(id, 0);
      return 0;
    }
    const maxParent = Math.max(...node.dependsOn.map((d) => getLayer(d, depth + 1)));
    const lv = maxParent + 1;
    layerMap.set(id, lv);
    return lv;
  };
  const nodes: DisplayNode[] = m.nodes.map((n) => ({
    id: n.id,
    label: n.label,
    role: n.role,
    provider: n.provider,
    model: n.model,
    status: n.status,
    layer: getLayer(n.id),
    tokens: n.tokens,
    durationSec: n.durationSec,
    estimatedCostUsd: n.estimatedCostUsd,
    worktreeBranch: n.worktreeBranch,
    diffSummary: n.diffSummary,
    outputSummary: n.outputSummary,
    error: n.error,
  }));
  return { nodes, edges: m.edges };
}

function buildGraphFromSession(s: AgentSession): { nodes: DisplayNode[]; edges: DisplayEdge[] } {
  const nodes: DisplayNode[] = [
    {
      id: s.id,
      label: s.title.slice(0, 42),
      role: "orchestrator",
      provider: s.provider,
      model: s.model || s.provider,
      status: s.lane === "active" ? "active" : s.lane === "needs_attention" ? "error" : "completed",
      layer: 0,
      tokens: s.tokens.total,
      durationSec: s.durationSec,
      estimatedCostUsd: s.estimatedCostUsd,
      toolCalls: s.toolCallsCount,
    },
  ];
  const edges: DisplayEdge[] = [];
  s.subagents.forEach((sub, idx) => {
    const nid = sub.id || `sub-${idx}`;
    nodes.push({
      id: nid,
      label: (sub.name || sub.role || `Subagent ${idx + 1}`).slice(0, 36),
      role: sub.role || "worker",
      provider: s.provider,
      model: sub.model || s.model || s.provider,
      status: sub.status === "error" ? "error" : sub.status === "active" ? "active" : "completed",
      layer: 1,
      tokens: sub.tokens,
      toolCalls: sub.toolCalls,
      outputSummary: sub.task || null,
    });
    edges.push({ from: s.id, to: nid, kind: "delegates" });
  });
  return { nodes, edges };
}

function buildGraphFromSpawnTree(tree: SpawnGraphTree): { nodes: DisplayNode[]; edges: DisplayEdge[] } {
  const depthMap = new Map<string, number>();
  const parentMap = new Map(tree.nodes.map((n) => [n.id, n.parentId]));
  const getDepth = (id: string, guard = 0): number => {
    if (depthMap.has(id)) return depthMap.get(id)!;
    const p = parentMap.get(id);
    if (!p || guard > 6) {
      depthMap.set(id, 0);
      return 0;
    }
    const d = getDepth(p, guard + 1) + 1;
    depthMap.set(id, d);
    return d;
  };
  const nodes: DisplayNode[] = tree.nodes.map((n) => ({
    id: n.id,
    label: n.label,
    role: n.role || (n.parentId ? "worker" : "orchestrator"),
    provider: tree.provider,
    model: n.model || tree.provider,
    status: n.status,
    layer: getDepth(n.id),
    tokens: n.tokens,
    toolCalls: n.toolCalls,
  }));
  const edges: DisplayEdge[] = tree.nodes
    .filter((n) => n.parentId)
    .map((n) => ({ from: n.parentId!, to: n.id, kind: "delegates" }));
  return { nodes, edges };
}

const EVENT_COLORS: Record<TimelineEvent["kind"], { bar: string; badge: string }> = {
  user: { bar: "bg-sky-500/80", badge: "text-sky-300 bg-sky-500/15" },
  assistant: { bar: "bg-emerald-500/80", badge: "text-emerald-300 bg-emerald-500/15" },
  tool: { bar: "bg-amber-500/80", badge: "text-amber-300 bg-amber-500/15" },
  subagent: { bar: "bg-violet-500/80", badge: "text-violet-300 bg-violet-500/15" },
  error: { bar: "bg-rose-500/85", badge: "text-rose-300 bg-rose-500/15" },
};

export default function FlowTraceView({
  sessions,
  missions = [],
  spawnTrees = [],
  initialSelection = null,
}: {
  sessions: AgentSession[];
  missions?: LocalMission[];
  spawnTrees?: SpawnGraphTree[];
  initialSelection?: { kind: "session" | "mission" | "tree"; id: string } | null;
}) {
  const { t, dir, locale } = useI18n();
  const [sourceKind, setSourceKind] = useState<"mission" | "session" | "tree">(() => {
    if (initialSelection) return initialSelection.kind;
    if (missions.length > 0) return "mission";
    return "session";
  });
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialSelection) return initialSelection.id;
    if (missions.length > 0) return missions[0].id;
    const withSubs = sessions.find((s) => s.subagents.length > 0);
    return (withSubs || sessions[0])?.id || "";
  });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [eventFilter, setEventFilter] = useState<"all" | "error" | "subagent" | "tool">("all");

  const activeMission = useMemo(
    () => (sourceKind === "mission" ? missions.find((m) => m.id === selectedId) || missions[0] || null : null),
    [sourceKind, missions, selectedId]
  );
  const activeSession = useMemo(
    () => (sourceKind === "session" ? sessions.find((s) => s.id === selectedId) || sessions[0] || null : null),
    [sourceKind, sessions, selectedId]
  );
  const activeTree = useMemo(
    () => (sourceKind === "tree" ? spawnTrees.find((tr) => tr.rootId === selectedId) || spawnTrees[0] || null : null),
    [sourceKind, spawnTrees, selectedId]
  );

  const graph = useMemo(() => {
    if (sourceKind === "mission" && activeMission) return buildGraphFromMission(activeMission);
    if (sourceKind === "session" && activeSession) return buildGraphFromSession(activeSession);
    if (sourceKind === "tree" && activeTree) return buildGraphFromSpawnTree(activeTree);
    return { nodes: [], edges: [] };
  }, [sourceKind, activeMission, activeSession, activeTree]);

  // Topological SVG layout (dir="ltr" coordinates)
  const layout = useMemo(() => {
    const nodeW = 200;
    const nodeH = 74;
    const colGap = 76;
    const rowGap = 24;
    const padX = 28;
    const padY = 28;

    const layers = new Map<number, DisplayNode[]>();
    for (const n of graph.nodes) {
      if (!layers.has(n.layer)) layers.set(n.layer, []);
      layers.get(n.layer)!.push(n);
    }
    const maxLayer = Math.max(0, ...layers.keys());
    const maxRows = Math.max(1, ...[...layers.values()].map((arr) => arr.length));
    const width = Math.max(520, padX * 2 + (maxLayer + 1) * nodeW + maxLayer * colGap);
    const height = Math.max(200, padY * 2 + maxRows * nodeH + Math.max(0, maxRows - 1) * rowGap);

    const coords = new Map<string, { x: number; y: number; node: DisplayNode }>();
    for (const [lv, arr] of layers.entries()) {
      const colHeight = arr.length * nodeH + Math.max(0, arr.length - 1) * rowGap;
      const startY = (height - colHeight) / 2;
      const x = padX + lv * (nodeW + colGap);
      arr.forEach((node, idx) => {
        coords.set(node.id, { x, y: startY + idx * (nodeH + rowGap), node });
      });
    }
    return { width, height, nodeW, nodeH, coords };
  }, [graph.nodes]);

  const inspectedNode = useMemo(() => {
    if (!selectedNodeId) return graph.nodes[0] || null;
    return graph.nodes.find((n) => n.id === selectedNodeId) || graph.nodes[0] || null;
  }, [graph.nodes, selectedNodeId]);

  const filteredTimeline = useMemo(() => {
    if (!activeSession) return [];
    const list = activeSession.timeline || [];
    if (eventFilter === "all") return list;
    return list.filter((e) => e.kind === eventFilter);
  }, [activeSession, eventFilter]);

  return (
    <div className="space-y-4" dir={dir}>
      {/* Source Kind Switcher + Item Picker */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-white/10 bg-black/40 p-0.5 text-xs w-fit">
          <button
            type="button"
            onClick={() => {
              setSourceKind("mission");
              setSelectedId(missions[0]?.id || "");
              setSelectedNodeId(null);
            }}
            className={`pressable inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium ${
              sourceKind === "mission" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            {t.orchestratorMissions} ({missions.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceKind("session");
              const withSubs = sessions.find((s) => s.subagents.length > 0);
              setSelectedId((withSubs || sessions[0])?.id || "");
              setSelectedNodeId(null);
            }}
            className={`pressable inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium ${
              sourceKind === "session" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            <Bot className="h-3.5 w-3.5 text-blue-400" />
            {t.passiveSessions} ({sessions.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceKind("tree");
              setSelectedId(spawnTrees[0]?.rootId || "");
              setSelectedNodeId(null);
            }}
            className={`pressable inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium ${
              sourceKind === "tree" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-violet-400" />
            {t.spawnTreesLabel} ({spawnTrees.length})
          </button>
        </div>

        <select
          value={selectedId}
          onChange={(e) => {
            setSelectedId(e.target.value);
            setSelectedNodeId(null);
          }}
          className="w-full sm:max-w-sm rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-blue-500/50 focus:outline-none"
        >
          {sourceKind === "mission" &&
            (missions.length === 0 ? (
              <option value="">{t.noMissionsYet}</option>
            ) : (
              missions.map((m) => (
                <option key={m.id} value={m.id}>
                  [{m.status}] {m.project}: {m.goal.slice(0, 48)}
                </option>
              ))
            ))}
          {sourceKind === "session" &&
            sessions.map((s) => (
              <option key={s.id} value={s.id}>
                [{s.provider}] {s.title.slice(0, 46)} ({s.subagents.length} sub)
              </option>
            ))}
          {sourceKind === "tree" &&
            (spawnTrees.length === 0 ? (
              <option value="">{t.noFlowData}</option>
            ) : (
              spawnTrees.map((tr) => (
                <option key={tr.rootId} value={tr.rootId}>
                  [{tr.provider}] {tr.project}: {tr.title.slice(0, 42)} ({tr.nodes.length} nodes)
                </option>
              ))
            ))}
        </select>
      </div>

      {/* DAG Canvas + Node Inspector */}
      {graph.nodes.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-12 text-center">
          <Network className="h-9 w-9 text-slate-500 mb-3" />
          <p className="text-sm text-slate-400">{t.noFlowData}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="xl:col-span-2 rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Network className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-bold text-white">{t.flowGraphTitle}</h3>
              </div>
              {activeMission?.oracleVerdict && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    activeMission.oracleVerdict.status === "pass"
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                  }`}
                >
                  {activeMission.oracleVerdict.status === "pass" ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <XCircle className="h-3 w-3" />
                  )}
                  Oracle: {activeMission.oracleVerdict.status.toUpperCase()}
                </span>
              )}
            </div>

            {/* Desktop/Tablet Interactive SVG DAG */}
            <div className="hidden sm:block overflow-x-auto rounded-xl border border-white/[0.06] bg-black/30 p-2" dir="ltr">
              <svg
                viewBox={`0 0 ${layout.width} ${layout.height}`}
                className="w-full min-w-[520px] h-auto"
                role="img"
                aria-label="Execution Flow DAG"
              >
                {/* Curved Bezier Edges */}
                {graph.edges.map((e, idx) => {
                  const from = layout.coords.get(e.from);
                  const to = layout.coords.get(e.to);
                  if (!from || !to) return null;
                  const x1 = from.x + layout.nodeW;
                  const y1 = from.y + layout.nodeH / 2;
                  const x2 = to.x;
                  const y2 = to.y + layout.nodeH / 2;
                  const cx = (x1 + x2) / 2;
                  const strokeColor =
                    e.kind === "reviews" ? "#10B981" : e.kind === "depends_on" ? "#F59E0B" : "#60A5FA";
                  return (
                    <path
                      key={`${e.from}-${e.to}-${idx}`}
                      d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke={strokeColor}
                      strokeOpacity="0.55"
                      strokeWidth="2"
                      strokeDasharray={e.kind === "reviews" ? "5 4" : undefined}
                    />
                  );
                })}

                {/* Nodes */}
                {[...layout.coords.values()].map(({ x, y, node }) => {
                  const theme = PROVIDER_THEMES[node.provider] || PROVIDER_THEMES.claude;
                  const st = statusMeta(node.status);
                  const selected = inspectedNode?.id === node.id;
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${x}, ${y})`}
                      className="cursor-pointer"
                      onClick={() => setSelectedNodeId(node.id)}
                    >
                      <rect
                        width={layout.nodeW}
                        height={layout.nodeH}
                        rx="14"
                        fill="#0f1422"
                        stroke={selected ? "#FFFFFF" : theme.accentHex}
                        strokeOpacity={selected ? "0.95" : "0.55"}
                        strokeWidth={selected ? "2.2" : "1.5"}
                      />
                      <rect x="0" y="14" width="4" height={layout.nodeH - 28} rx="2" fill={theme.accentHex} />
                      <circle cx={layout.nodeW - 16} cy="16" r="4.5" fill={st.color} />
                      <text x="14" y="21" fill="#94A3B8" fontSize="10" fontWeight="600" fontFamily="monospace">
                        {node.role.toUpperCase()} · {node.provider}
                      </text>
                      <text x="14" y="40" fill="#F8FAFC" fontSize="12" fontWeight="700">
                        {node.label.length > 23 ? node.label.slice(0, 22) + "…" : node.label}
                      </text>
                      <text x="14" y="59" fill="#CBD5E1" fontSize="10" fontFamily="monospace">
                        {(node.model || "").slice(0, 18)}
                        {node.tokens ? ` · ${formatTokensCompact(node.tokens)}` : ""}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Mobile Vertical Step Tree (S26 Ultra ergonomic, zero horizontal scroll) */}
            <div className="sm:hidden space-y-2">
              {graph.nodes.map((node) => {
                const theme = PROVIDER_THEMES[node.provider] || PROVIDER_THEMES.claude;
                const st = statusMeta(node.status);
                const selected = inspectedNode?.id === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setSelectedNodeId(node.id)}
                    style={{ marginInlineStart: `${Math.min(3, node.layer) * 14}px` }}
                    className={`w-full text-start rounded-xl border p-3 transition-colors ${
                      selected
                        ? "border-white/50 bg-white/[0.08]"
                        : `${theme.borderTint} bg-black/30`
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-300">
                        <ProviderIcon id={node.provider} className="h-3.5 w-3.5" />
                        {node.role}
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.badge}`}>
                        {st.label}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-white truncate">{node.label}</p>
                    <p className="text-[10px] font-mono text-slate-400 truncate" dir="ltr">
                      {node.model} {node.tokens ? `· ${formatTokensCompact(node.tokens)}` : ""}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Node Inspector */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Terminal className="h-4 w-4 text-emerald-400" />
              {t.nodeInspector}
            </h3>
            {inspectedNode && (
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                      (PROVIDER_THEMES[inspectedNode.provider] || PROVIDER_THEMES.claude).badgeBg
                    }`}
                  >
                    <ProviderIcon id={inspectedNode.provider} className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{inspectedNode.label}</p>
                    <p className="text-[11px] font-mono text-slate-400 truncate" dir="ltr">
                      {inspectedNode.provider}:{inspectedNode.model}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-2.5">
                    <div className="text-slate-400 mb-0.5">Role</div>
                    <div className="font-semibold text-white uppercase">{inspectedNode.role}</div>
                  </div>
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-2.5">
                    <div className="text-slate-400 mb-0.5">{t.metricTokens}</div>
                    <div className="font-semibold text-white font-mono">
                      {inspectedNode.tokens ? formatTokensCompact(inspectedNode.tokens) : "—"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-2.5">
                    <div className="text-slate-400 mb-0.5">{t.avgDuration}</div>
                    <div className="font-semibold text-white font-mono">
                      {inspectedNode.durationSec ? formatDuration(inspectedNode.durationSec, locale) : "—"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-2.5">
                    <div className="text-slate-400 mb-0.5">{t.metricCost}</div>
                    <div className="font-semibold text-emerald-300 font-mono">
                      {inspectedNode.estimatedCostUsd ? formatUsd(inspectedNode.estimatedCostUsd) : "—"}
                    </div>
                  </div>
                </div>

                {inspectedNode.worktreeBranch && (
                  <div className="rounded-xl border border-blue-500/25 bg-blue-500/10 p-2.5 text-[11px]">
                    <div className="flex items-center gap-1.5 text-blue-300 font-semibold mb-0.5">
                      <GitBranch className="h-3.5 w-3.5" />
                      {t.worktreeBranch}
                    </div>
                    <div className="font-mono text-white break-all" dir="ltr">
                      {inspectedNode.worktreeBranch}
                    </div>
                  </div>
                )}

                {inspectedNode.diffSummary && (
                  <div className="rounded-xl border border-white/[0.08] bg-black/40 p-2.5">
                    <pre className="whitespace-pre-wrap font-mono text-[10px] text-slate-300 max-h-32 overflow-y-auto" dir="ltr">
                      {inspectedNode.diffSummary}
                    </pre>
                  </div>
                )}

                {inspectedNode.outputSummary && (
                  <div className="rounded-xl border border-white/[0.08] bg-black/40 p-2.5">
                    <p className="text-[11px] text-slate-300 whitespace-pre-wrap max-h-40 overflow-y-auto leading-relaxed">
                      {inspectedNode.outputSummary}
                    </p>
                  </div>
                )}

                {inspectedNode.error && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                    <span className="break-words">{inspectedNode.error}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Trace Waterfall (for selected session timeline) */}
      {sourceKind === "session" && activeSession && activeSession.timeline.length > 0 && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-400" />
              {t.traceWaterfallTitle}
            </h3>
            <div className="flex items-center gap-1.5 text-[11px]">
              {(
                [
                  { id: "all", label: t.allEvents },
                  { id: "tool", label: t.toolsOnly },
                  { id: "subagent", label: t.subagentsOnly },
                  { id: "error", label: t.errorsOnly },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setEventFilter(f.id)}
                  className={`pressable rounded-lg border px-2 py-1 font-medium ${
                    eventFilter === f.id
                      ? "border-white/25 bg-white/15 text-white"
                      : "border-white/[0.07] bg-white/[0.03] text-slate-400 hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            {filteredTimeline.map((ev, idx) => {
              const total = Math.max(1, filteredTimeline.length);
              const leftPct = Math.round((idx / total) * 84);
              const widthPct = Math.max(12, Math.round((1 / total) * 100));
              const ec = EVENT_COLORS[ev.kind] || EVENT_COLORS.tool;
              return (
                <div
                  key={`${ev.at || idx}-${idx}`}
                  className="grid grid-cols-12 items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-xs"
                >
                  <div className="col-span-5 sm:col-span-4 flex items-center gap-2 min-w-0">
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${ec.badge}`}>
                      {ev.kind}
                    </span>
                    <span className="truncate text-slate-200">{ev.label}</span>
                  </div>
                  <div className="col-span-7 sm:col-span-8 relative h-4 rounded-full bg-white/[0.05] overflow-hidden" dir="ltr">
                    <div
                      className={`absolute top-0 bottom-0 rounded-full ${ec.bar}`}
                      style={{ left: `${leftPct}%`, width: `${Math.min(100 - leftPct, widthPct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {filteredTimeline.length === 0 && (
              <div className="py-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <Wrench className="h-3.5 w-3.5" />
                {t.noFlowData}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick spinner fallback indicator */}
      {sourceKind === "mission" && activeMission?.status === "running" && (
        <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs text-sky-200">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Mission running locally...
        </div>
      )}
    </div>
  );
}
