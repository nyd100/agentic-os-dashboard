"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Bot,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileCode2,
  FolderGit2,
  GitBranch,
  Layers,
  Network,
  Shield,
  Sparkles,
  Wrench,
} from "lucide-react";
import { formatRelativeAgo, useI18n } from "@/lib/i18n";
import type {
  AgentSession,
  ConfiguredAgent,
  ProjectArchitecture,
  ProviderId,
} from "@/lib/types";
import { formatTokensCompact, formatUsd, LaneBadge, PROVIDER_THEMES, ProviderIcon } from "./shared";

function deriveFallbackProjects(sessions: AgentSession[]): ProjectArchitecture[] {
  const map = new Map<string, ProjectArchitecture>();
  for (const s of sessions) {
    const key = s.project || "workspace";
    const cur = map.get(key) || {
      id: key.toLowerCase().replace(/[^a-z0-9_-]+/g, "-"),
      name: key,
      providers: [],
      sessionsCount: 0,
      activeSessions: 0,
      subagentsCount: 0,
      totalToolCalls: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      lastActivityAt: s.lastActivityAt,
      configuredAgents: [],
      skills: [],
      instructionFiles: [],
      topTools: [],
    };
    if (!cur.providers.includes(s.provider)) cur.providers.push(s.provider);
    cur.sessionsCount++;
    if (s.lane === "active" || s.lane === "waiting") cur.activeSessions++;
    cur.subagentsCount += s.subagents.length;
    cur.totalToolCalls += s.toolCallsCount;
    cur.totalTokens += s.tokens.total;
    cur.estimatedCostUsd = Math.round((cur.estimatedCostUsd + s.estimatedCostUsd) * 100) / 100;
    if (new Date(s.lastActivityAt).getTime() > new Date(cur.lastActivityAt).getTime()) {
      cur.lastActivityAt = s.lastActivityAt;
    }
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => b.subagentsCount - a.subagentsCount);
}

// Interactive Visual RTL Node-Link Architecture Graph (Project -> Lead Agents -> Subagents)
function VisualArchitectureGraph({
  project,
  leads,
  onSelectSession,
}: {
  project: ProjectArchitecture;
  leads: AgentSession[];
  onSelectSession: (s: AgentSession) => void;
}) {
  const { t, isRtl } = useI18n();
  const visibleLeads = leads.slice(0, 4);
  if (visibleLeads.length === 0) return null;

  // Build layout coordinates (LTR: Project left -> Leads middle -> Subagents right; RTL mirrors)
  const subNodes: Array<{
    id: string;
    leadIdx: number;
    label: string;
    tools: number;
    color: string;
    y: number;
  }> = [];

  const leadNodes: Array<{
    session: AgentSession;
    color: string;
    y: number;
  }> = [];

  let cursorY = 46;
  const subGap = 44;

  visibleLeads.forEach((lead, li) => {
    const color = PROVIDER_THEMES[lead.provider].accentHex;
    const subs = lead.subagents.slice(0, 4);
    if (subs.length === 0) {
      leadNodes.push({ session: lead, color, y: cursorY });
      cursorY += 56;
    } else {
      const startY = cursorY;
      subs.forEach((sub) => {
        subNodes.push({
          id: `${lead.id}:${sub.id}`,
          leadIdx: li,
          label: sub.name,
          tools: sub.toolCalls,
          color,
          y: cursorY,
        });
        cursorY += subGap;
      });
      const endY = cursorY - subGap;
      leadNodes.push({ session: lead, color, y: (startY + endY) / 2 });
      cursorY += 18;
    }
  });

  const svgHeight = Math.max(170, cursorY + 14);
  const rootY = svgHeight / 2;
  const rootX = isRtl ? 760 : 140;
  const leadX = 450;
  const subX = isRtl ? 120 : 780;

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#0a0d16]/95 p-4 sm:p-5 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Network className="h-4 w-4 text-blue-400" />
          {t.topologyTitle}
        </h3>
        <span className="text-[11px] text-slate-400">{t.topologyHint}</span>
      </div>

      <div className="overflow-x-auto no-scrollbar" dir="ltr">
        <svg
          viewBox={`0 0 900 ${svgHeight}`}
          className="w-full min-w-[640px] h-auto select-none"
          role="img"
          aria-label={t.topologyAria(project.name)}
        >
          {/* Edges: Root -> Lead */}
          {leadNodes.map((ln, idx) => {
            const x1 = isRtl ? rootX - 88 : rootX + 88;
            const x2 = isRtl ? leadX + 95 : leadX - 95;
            const c1 = isRtl ? rootX - 180 : rootX + 180;
            const c2 = isRtl ? leadX + 180 : leadX - 180;
            return (
              <path
                key={`e-root-${idx}`}
                d={`M ${x1} ${rootY} C ${c1} ${rootY}, ${c2} ${ln.y}, ${x2} ${ln.y}`}
                fill="none"
                stroke={ln.color}
                strokeOpacity="0.45"
                strokeWidth="2"
              />
            );
          })}

          {/* Edges: Lead -> Subagent */}
          {subNodes.map((sn) => {
            const parent = leadNodes[sn.leadIdx];
            const x1 = isRtl ? leadX - 95 : leadX + 95;
            const x2 = isRtl ? subX + 96 : subX - 96;
            const c1 = isRtl ? leadX - 175 : leadX + 175;
            const c2 = isRtl ? subX + 165 : subX - 165;
            return (
              <path
                key={`e-sub-${sn.id}`}
                d={`M ${x1} ${parent.y} C ${c1} ${parent.y}, ${c2} ${sn.y}, ${x2} ${sn.y}`}
                fill="none"
                stroke="#8B5CF6"
                strokeOpacity="0.45"
                strokeWidth="1.6"
                strokeDasharray="4 3"
              />
            );
          })}

          {/* Root Node (Right side for RTL visual flow) */}
          <g transform={`translate(${rootX}, ${rootY})`}>
            <rect
              x="-88"
              y="-28"
              width="176"
              height="56"
              rx="14"
              fill="var(--graph-root-bg)"
              stroke="#3B82F6"
              strokeOpacity="0.7"
              strokeWidth="1.5"
            />
            <text
              x="0"
              y="-4"
              textAnchor="middle"
              fill="var(--graph-text)"
              fontSize="12"
              fontWeight="700"
            >
              {project.name.length > 20 ? project.name.slice(0, 19) + "…" : project.name}
            </text>
            <text
              x="0"
              y="14"
              textAnchor="middle"
              fill="var(--graph-root-sub)"
              fontSize="10"
              fontFamily="monospace"
            >
              {project.sessionsCount} sessions · {project.subagentsCount} subagents
            </text>
          </g>

          {/* Lead Agent Nodes (Middle) */}
          {leadNodes.map((ln, idx) => {
            const title =
              ln.session.title.length > 22
                ? ln.session.title.slice(0, 21) + "…"
                : ln.session.title;
            return (
              <g
                key={`n-lead-${idx}`}
                transform={`translate(${leadX}, ${ln.y})`}
                onClick={() => onSelectSession(ln.session)}
                className="cursor-pointer"
              >
                <rect
                  x="-95"
                  y="-22"
                  width="190"
                  height="44"
                  rx="12"
                  fill="var(--graph-node-bg)"
                  stroke={ln.color}
                  strokeOpacity="0.75"
                  strokeWidth="1.5"
                />
                <circle cx="80" cy="0" r="4" fill={ln.color} />
                <text
                  x="-6"
                  y="-3"
                  textAnchor="middle"
                  fill="var(--graph-text)"
                  fontSize="11"
                  fontWeight="600"
                >
                  {title}
                </text>
                <text
                  x="-6"
                  y="12"
                  textAnchor="middle"
                  fill="var(--graph-subtext)"
                  fontSize="9.5"
                  fontFamily="monospace"
                >
                  {PROVIDER_THEMES[ln.session.provider].shortName} · {ln.session.subagents.length} subs
                </text>
              </g>
            );
          })}

          {/* Subagent Nodes (Left side) */}
          {subNodes.map((sn) => {
            const label = sn.label.length > 21 ? sn.label.slice(0, 20) + "…" : sn.label;
            return (
              <g key={`n-sub-${sn.id}`} transform={`translate(${subX}, ${sn.y})`}>
                <rect
                  x="-96"
                  y="-16"
                  width="192"
                  height="32"
                  rx="10"
                  fill="var(--graph-sub-bg)"
                  stroke="#8B5CF6"
                  strokeOpacity="0.55"
                  strokeWidth="1.2"
                />
                <circle cx="84" cy="0" r="3" fill="#A78BFA" />
                <text
                  x="-4"
                  y="-1"
                  textAnchor="middle"
                  fill="var(--graph-sub-text)"
                  fontSize="10.5"
                  fontWeight="600"
                >
                  {label}
                </text>
                <text
                  x="-4"
                  y="10.5"
                  textAnchor="middle"
                  fill="var(--graph-subtext)"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  {sn.tools} tools
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export default function ProjectArchitectureView({
  projects: rawProjects,
  globalAgents = [],
  sessions,
  nowMs,
  initialProjectName,
  onSelectSession,
}: {
  projects?: ProjectArchitecture[];
  globalAgents?: ConfiguredAgent[];
  sessions: AgentSession[];
  nowMs: number;
  initialProjectName?: string | null;
  onSelectSession: (s: AgentSession) => void;
}) {
  const { t, locale, dir, isRtl } = useI18n();
  const ChevronDir = isRtl ? ChevronLeft : ChevronRight;
  const projects = useMemo(
    () => (rawProjects && rawProjects.length > 0 ? rawProjects : deriveFallbackProjects(sessions)),
    [rawProjects, sessions]
  );

  const [selectedProjectName, setSelectedProjectName] = useState<string>(
    () => initialProjectName || projects[0]?.name || ""
  );

  useEffect(() => {
    if (initialProjectName) setSelectedProjectName(initialProjectName);
  }, [initialProjectName]);

  const activeProject = useMemo(
    () => projects.find((p) => p.name === selectedProjectName) || projects[0] || null,
    [projects, selectedProjectName]
  );

  const projectSessions = useMemo(() => {
    if (!activeProject) return [];
    return sessions
      .filter((s) => s.project === activeProject.name)
      .sort(
        (a, b) =>
          b.subagents.length - a.subagents.length ||
          new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
      );
  }, [sessions, activeProject]);

  const sessionsWithSubagents = useMemo(
    () => projectSessions.filter((s) => s.subagents.length > 0),
    [projectSessions]
  );

  const standaloneSessions = useMemo(
    () => projectSessions.filter((s) => s.subagents.length === 0),
    [projectSessions]
  );

  const allDefinedAgents = useMemo(() => {
    if (!activeProject) return globalAgents;
    const projectAgents = activeProject.configuredAgents || [];
    const showGlobal = activeProject.providers.includes("claude") ? globalAgents : [];
    return [...projectAgents, ...showGlobal];
  }, [activeProject, globalAgents]);

  if (!activeProject) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/90 p-10 text-center text-sm text-slate-400">
        {t.noProjectsFound}
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6 text-start" dir={dir}>
      {/* Project Selector Header */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Network className="h-4 w-4 text-blue-400" />
              {t.archTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {t.archSubtitle}
            </p>
          </div>

          <select
            value={activeProject.name}
            onChange={(e) => setSelectedProjectName(e.target.value)}
            aria-label={t.selectProject}
            className="w-full sm:w-64 rounded-xl border border-white/15 bg-black/60 px-3 py-2 text-xs font-medium text-white focus:border-blue-500/60 focus:outline-none"
            dir="ltr"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.name} className="bg-[#0c0e15]">
                {p.name} ({p.subagentsCount} {t.subagentsWord} · {p.sessionsCount} {t.sessionsWord})
              </option>
            ))}
          </select>
        </div>

        {/* Quick Project Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {projects.map((p) => {
            const selected = p.name === activeProject.name;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedProjectName(p.name)}
                className={`pressable inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                  selected
                    ? "border-blue-500/45 bg-blue-500/15 text-white"
                    : "border-white/[0.07] bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]"
                }`}
              >
                <span className="flex items-center gap-1">
                  {p.providers.map((pid: ProviderId) => (
                    <span
                      key={pid}
                      className={`h-2 w-2 rounded-full ${PROVIDER_THEMES[pid].dotBg}`}
                    />
                  ))}
                </span>
                <span dir="ltr">{p.name}</span>
                {p.subagentsCount > 0 && (
                  <span className="rounded-md bg-violet-500/20 px-1.5 py-0.5 font-mono text-[10px] text-violet-200 tabular-nums">
                    {p.subagentsCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Project Summary Header */}
      <div className="rounded-2xl border border-blue-500/25 bg-gradient-to-b from-[#111626] to-[#0c0e15] p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-blue-500/35 bg-blue-500/15">
              <FolderGit2 className="h-6 w-6 text-blue-300" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-white truncate" dir="ltr">
                  {activeProject.name}
                </h3>
                {activeProject.providers.map((pid) => {
                  const t = PROVIDER_THEMES[pid];
                  return (
                    <span
                      key={pid}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${t.badgeBg} ${t.badgeText}`}
                    >
                      <ProviderIcon id={pid} className="h-3 w-3" />
                      {t.shortName}
                    </span>
                  );
                })}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-300">
                <span>{t.lastActivity} {formatRelativeAgo(activeProject.lastActivityAt, nowMs, locale)}</span>
                {activeProject.instructionFiles.length > 0 && (
                  <span
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-300"
                    dir="ltr"
                  >
                    <FileCode2 className="h-3.5 w-3.5" />
                    {activeProject.instructionFiles.join(", ")}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 sm:gap-3 shrink-0 tabular-nums">
            <div className="rounded-xl border border-white/[0.07] bg-black/40 px-2.5 py-2 text-center">
              <div className="font-mono text-sm sm:text-base font-bold text-white">
                {activeProject.sessionsCount}
              </div>
              <div className="text-[10px] text-slate-400">{t.sessionsWord}</div>
            </div>
            <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 px-2.5 py-2 text-center">
              <div className="font-mono text-sm sm:text-base font-bold text-violet-300">
                {activeProject.subagentsCount}
              </div>
              <div className="text-[10px] text-violet-200/80">{t.subagentsWord}</div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-black/40 px-2.5 py-2 text-center">
              <div className="font-mono text-sm sm:text-base font-bold text-blue-300">
                {formatTokensCompact(activeProject.totalTokens)}
              </div>
              <div className="text-[10px] text-slate-400">{t.tokensWord}</div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-black/40 px-2.5 py-2 text-center">
              <div className="font-mono text-sm sm:text-base font-bold text-emerald-300">
                {formatUsd(activeProject.estimatedCostUsd)}
              </div>
              <div className="text-[10px] text-slate-400">{t.valueWord}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive SVG Node-Link Topology Map */}
      <VisualArchitectureGraph
        project={activeProject}
        leads={projectSessions}
        onSelectSession={onSelectSession}
      />

      {/* Detailed Lead -> Subagents Breakdown */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Bot className="h-4 w-4 text-violet-400" />
            {t.activeSubagentsTitle}
          </h3>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            {t.delegatedSessions(sessionsWithSubagents.length)}
          </span>
        </div>

        {sessionsWithSubagents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 bg-[#0c0e15]/70 p-6 text-center text-xs text-slate-400">
            {t.noSubagentsInProject}
          </div>
        ) : (
          <div className="space-y-4">
            {sessionsWithSubagents.map((lead) => {
              const theme = PROVIDER_THEMES[lead.provider];
              return (
                <div
                  key={lead.id}
                  className={`rounded-2xl border ${theme.borderTint} bg-[#0c0e15]/95 p-4`}
                >
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between pb-3.5 border-b border-white/[0.07]">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${theme.badgeBg}`}
                      >
                        <ProviderIcon id={lead.provider} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                          <span className={`text-[10px] font-bold uppercase tracking-wider ${theme.badgeText}`}>
                            LEAD · {theme.shortName}
                          </span>
                          <LaneBadge lane={lead.lane} />
                          {lead.model && (
                            <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-300" dir="ltr">
                              {lead.model}
                            </span>
                          )}
                          {lead.gitBranch && (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-blue-300" dir="ltr">
                              <GitBranch className="h-3 w-3" />
                              {lead.gitBranch}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectSession(lead)}
                          className="text-start text-xs sm:text-sm font-bold text-white hover:text-blue-300 transition line-clamp-2"
                        >
                          {lead.title}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 justify-end">
                      <span className="rounded-lg border border-violet-500/30 bg-violet-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-violet-200 tabular-nums">
                        {t.subagentsCount(lead.subagents.length)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectSession(lead)}
                        className="pressable inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/10"
                      >
                        {t.details}
                        <ChevronDir className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3.5 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {lead.subagents.map((sub) => (
                      <div
                        key={sub.id}
                        className="rounded-xl border border-white/[0.08] bg-[#111420] p-3 transition-colors hover:border-violet-500/35"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                sub.status === "active"
                                  ? "bg-emerald-400 animate-pulse"
                                  : "bg-violet-400"
                              }`}
                            />
                            <span className="text-xs font-bold text-zinc-100 truncate">
                              {sub.name}
                            </span>
                          </div>
                          {sub.model && (
                            <span className="shrink-0 rounded bg-white/5 px-1.5 py-0.5 font-mono text-[9px] text-slate-300 max-w-[110px] truncate" dir="ltr">
                              {sub.model}
                            </span>
                          )}
                        </div>

                        {sub.task && (
                          <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-2 mb-2">
                            {sub.task}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-[10px] text-slate-400 font-mono tabular-nums">
                          <div className="flex items-center gap-2.5">
                            <span className="inline-flex items-center gap-1">
                              <Wrench className="h-3 w-3 text-slate-400" />
                              {sub.toolCalls}
                            </span>
                            <span>{t.turnsCount(sub.turns)}</span>
                            {sub.tokens > 0 && (
                              <span className={theme.metricText}>
                                {formatTokensCompact(sub.tokens)}
                              </span>
                            )}
                          </div>
                          {sub.topTools && sub.topTools.length > 0 && (
                            <div className="flex items-center gap-1 truncate max-w-[160px]" dir="ltr">
                              {sub.topTools.slice(0, 2).map((t) => (
                                <span
                                  key={t.name}
                                  className="rounded bg-black/50 px-1.5 py-0.5 text-[9px] text-slate-300"
                                >
                                  {t.name}:{t.count}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Configured Agent Blueprints */}
      {allDefinedAgents.length > 0 && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3.5">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Shield className="h-4 w-4 text-orange-400" />
              {t.blueprintsTitle}
            </h3>
            <span className="text-[11px] text-slate-400 font-mono tabular-nums">
              {t.definitionsCount(allDefinedAgents.length)}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {allDefinedAgents.map((agent) => (
              <div
                key={agent.id}
                className="rounded-xl border border-orange-500/20 bg-orange-500/[0.05] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cpu className="h-4 w-4 shrink-0 text-orange-400" />
                    <span className="font-mono text-xs font-bold text-white truncate" dir="ltr">
                      {agent.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {agent.model && (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-orange-200" dir="ltr">
                        {agent.model}
                      </span>
                    )}
                    <span className="rounded border border-white/10 bg-black/40 px-1.5 py-0.5 text-[10px] text-slate-300">
                      {agent.scope === "project" ? t.scopeProject : t.scopeGlobal}
                    </span>
                  </div>
                </div>
                {agent.description && (
                  <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-3">
                    {agent.description}
                  </p>
                )}
                {agent.tools.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1" dir="ltr">
                    {agent.tools.map((t) => (
                      <span
                        key={t}
                        className="rounded-md border border-orange-500/20 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-orange-200"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Project Skills + Direct Sessions */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
            <Sparkles className="h-4 w-4 text-blue-400" />
            {t.projectSkillsTitle(activeProject.skills.length)}
          </h3>
          {activeProject.skills.length === 0 ? (
            <p className="text-xs text-slate-400">
              {t.noProjectSkills}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5" dir="ltr">
              {activeProject.skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-lg border border-blue-500/25 bg-blue-500/10 px-2.5 py-1 font-mono text-[11px] text-blue-200"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 sm:p-5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
            <Layers className="h-4 w-4 text-emerald-400" />
            {t.directSessionsTitle(standaloneSessions.length)}
          </h3>
          {standaloneSessions.length === 0 ? (
            <p className="text-xs text-slate-400">{t.allSessionsDelegated}</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {standaloneSessions.slice(0, 8).map((s) => {
                const theme = PROVIDER_THEMES[s.provider];
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelectSession(s)}
                    className="pressable flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-black/30 px-3 py-2 text-start text-xs hover:bg-white/[0.05]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ProviderIcon id={s.provider} className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate text-slate-200">{s.title}</span>
                    </div>
                    <span className={`shrink-0 font-mono text-[11px] tabular-nums ${theme.metricText}`}>
                      {s.estimatedCostUsd > 0 ? formatUsd(s.estimatedCostUsd) : t.toolsCount(s.toolCallsCount)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
