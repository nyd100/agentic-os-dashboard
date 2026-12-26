"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  GitBranch,
  Lock,
  Network,
  ShieldCheck,
  Terminal,
  XCircle,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type {
  DiscoveredModel,
  LedgerSummaryItem,
  LocalMission,
  ProjectArchitecture,
  ProviderId,
} from "@/lib/types";
import { formatUsd, PROVIDER_THEMES, ProviderIcon } from "./shared";

function modelOptionValue(m: DiscoveredModel) {
  return `${m.provider}:${m.id}`;
}

export default function OrchestratorView({
  availableModels = [],
  projects = [],
  missions = [],
  ledgerSummary = [],
  onOpenMissionInFlow,
}: {
  availableModels?: DiscoveredModel[];
  projects?: ProjectArchitecture[];
  missions?: LocalMission[];
  ledgerSummary?: LedgerSummaryItem[];
  onOpenMissionInFlow: (missionId: string) => void;
}) {
  const { t, dir } = useI18n();
  const [project, setProject] = useState<string>(projects[0]?.name || "my-project");
  const [goal, setGoal] = useState<string>("");
  const [orchestratorSpec, setOrchestratorSpec] = useState<string>("auto");
  const [coderSpec, setCoderSpec] = useState<string>("auto");
  const [frontendSpec, setFrontendSpec] = useState<string>("none");
  const [reviewerSpec, setReviewerSpec] = useState<string>("auto");
  const [policy, setPolicy] = useState<"worktree-pr" | "plan-only">("worktree-pr");
  const [maxCost, setMaxCost] = useState<number>(5);
  const [maxTurns, setMaxTurns] = useState<number>(25);
  const [oracleEnabled, setOracleEnabled] = useState<boolean>(true);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [ledgerProjectFilter, setLedgerProjectFilter] = useState<string>("all");

  const installedModels = useMemo(
    () => availableModels.filter((m) => m.installed),
    [availableModels]
  );

  const groupedModels = useMemo(() => {
    const map = new Map<ProviderId, DiscoveredModel[]>();
    for (const m of availableModels) {
      if (!map.has(m.provider)) map.set(m.provider, []);
      map.get(m.provider)!.push(m);
    }
    return [...map.entries()];
  }, [availableModels]);

  const resolvePreviewModel = (spec: string, fallbackRole: string): { provider: ProviderId; label: string } => {
    if (spec === "auto") {
      const best = installedModels.find((m) =>
        m.recommendedRoles.includes(fallbackRole as "orchestrator" | "coder" | "reviewer" | "fast")
      ) || installedModels[0];
      return best
        ? { provider: best.provider, label: `${best.id} (auto)` }
        : { provider: "claude", label: "auto" };
    }
    const colon = spec.indexOf(":");
    if (colon > 0) {
      return {
        provider: spec.slice(0, colon) as ProviderId,
        label: spec.slice(colon + 1),
      };
    }
    return { provider: "claude", label: spec };
  };

  const generatedCommand = useMemo(() => {
    const cleanGoal = (goal.trim() || "Describe your task here").replace(/"/g, '\\"');
    const cleanProj = (project.trim() || ".").replace(/"/g, '\\"');
    const parts = [
      "npm run orchestrate --",
      `--project "${cleanProj}"`,
      `--goal "${cleanGoal}"`,
      `--orchestrator ${orchestratorSpec}`,
      `--coder ${coderSpec}`,
    ];
    if (frontendSpec !== "none") parts.push(`--frontend ${frontendSpec}`);
    if (oracleEnabled && reviewerSpec !== "none") {
      parts.push(`--reviewer ${reviewerSpec}`);
    } else {
      parts.push("--no-oracle");
    }
    parts.push(`--policy ${policy}`);
    parts.push(`--max-cost ${maxCost}`);
    parts.push(`--max-turns ${maxTurns}`);
    return parts.join(" ");
  }, [goal, project, orchestratorSpec, coderSpec, frontendSpec, reviewerSpec, oracleEnabled, policy, maxCost, maxTurns]);

  const mcpSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            "agentic-os-bridge": {
              command: "node",
              args: ["scripts/agent-bridge-mcp.mjs"],
            },
          },
        },
        null,
        2
      ),
    []
  );

  const ledgerProjects = useMemo(
    () => [...new Set(ledgerSummary.map((e) => e.project))],
    [ledgerSummary]
  );

  const filteredLedger = useMemo(
    () =>
      ledgerProjectFilter === "all"
        ? ledgerSummary
        : ledgerSummary.filter((e) => e.project === ledgerProjectFilter),
    [ledgerSummary, ledgerProjectFilter]
  );

  const copyText = (text: string, setFlag: (v: boolean) => void) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setFlag(true);
    setTimeout(() => setFlag(false), 1800);
  };

  const pOrch = resolvePreviewModel(orchestratorSpec, "orchestrator");
  const pCoder = resolvePreviewModel(coderSpec, "coder");
  const pFront = frontendSpec !== "none" ? resolvePreviewModel(frontendSpec, "coder") : null;
  const pOracle = oracleEnabled && reviewerSpec !== "none" ? resolvePreviewModel(reviewerSpec, "reviewer") : null;

  return (
    <div className="space-y-5" dir={dir}>
      {/* Read-Only Security Guarantee Banner */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] px-4 py-3">
        <div className="flex items-start sm:items-center gap-2.5">
          <div className="mt-0.5 sm:mt-0 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-emerald-200">{t.readOnlyLocalBadge}</div>
            <p className="text-[11px] text-emerald-100/75 leading-relaxed">{t.readOnlyLocalDesc}</p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/30 bg-black/30 px-2.5 py-1 text-[10px] font-mono text-emerald-300">
          <ShieldCheck className="h-3 w-3" />
          Default: worktree-pr
        </span>
      </div>

      {/* Section 1: Discovered Local Models Strip */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Cpu className="h-4 w-4 text-sky-400" />
            {t.discoveredModelsTitle}
          </h3>
          <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-mono text-slate-300">
            {installedModels.length} / {availableModels.length}
          </span>
        </div>

        {groupedModels.length === 0 ? (
          <p className="text-xs text-slate-400">
            Run <code className="font-mono text-sky-300">npm run models</code> or <code className="font-mono text-sky-300">npm run sync</code> to populate installed models.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {groupedModels.map(([pid, list]) => {
              const theme = PROVIDER_THEMES[pid] || PROVIDER_THEMES.claude;
              return (
                <div key={pid} className={`rounded-xl border ${theme.borderTint} bg-black/30 p-3 space-y-2`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ProviderIcon id={pid} className="h-4 w-4" />
                      <span className="text-xs font-bold text-white">{theme.shortName}</span>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        list.some((m) => m.installed)
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-white/10 text-slate-400"
                      }`}
                    >
                      {list.some((m) => m.installed) ? "CLI Ready" : t.notInstalled}
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pe-1">
                    {list.map((m) => (
                      <div
                        key={`${m.provider}:${m.id}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="font-mono text-slate-200 truncate" dir="ltr">
                          {m.id}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-emerald-300" dir="ltr">
                          {m.fiveHourRemainingPct !== null ? `${m.fiveHourRemainingPct}% 5h` : "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Pre-Flight Model Picker & Blueprint Builder */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Network className="h-4 w-4 text-violet-400" />
          {t.preFlightPickerTitle}
        </h3>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">{t.colProject}</label>
                <input
                  list="aos-projects-list"
                  value={project}
                  onChange={(e) => setProject(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-blue-500/50 focus:outline-none"
                  dir="ltr"
                />
                <datalist id="aos-projects-list">
                  {projects.map((p) => (
                    <option key={p.id} value={p.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">{t.policyLabel}</label>
                <select
                  value={policy}
                  onChange={(e) => setPolicy(e.target.value === "plan-only" ? "plan-only" : "worktree-pr")}
                  className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-blue-500/50 focus:outline-none"
                >
                  <option value="worktree-pr">{t.policyWorktreePr}</option>
                  <option value="plan-only">{t.policyPlanOnly}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">Goal</label>
              <textarea
                rows={2}
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder={t.goalPlaceholder}
                className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-blue-500/50 focus:outline-none"
              />
            </div>

            {/* Dynamic Model Dropdowns from Discovered Local Models */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                { label: t.selectOrchestrator, value: orchestratorSpec, onChange: setOrchestratorSpec, allowNone: false },
                { label: t.selectCoder, value: coderSpec, onChange: setCoderSpec, allowNone: false },
                { label: t.selectFrontend, value: frontendSpec, onChange: setFrontendSpec, allowNone: true },
                { label: t.selectReviewer, value: reviewerSpec, onChange: setReviewerSpec, allowNone: true },
              ].map((sel) => (
                <div key={sel.label}>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">{sel.label}</label>
                  <select
                    value={sel.value}
                    onChange={(e) => sel.onChange(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-blue-500/50 focus:outline-none"
                  >
                    <option value="auto">{t.autoBestQuota}</option>
                    {sel.allowNone && <option value="none">{t.noneOptional}</option>}
                    {groupedModels.map(([pid, list]) => (
                      <optgroup key={pid} label={PROVIDER_THEMES[pid]?.shortName || pid}>
                        {list.map((m) => (
                          <option
                            key={`${m.provider}:${m.id}`}
                            value={modelOptionValue(m)}
                            disabled={!m.installed}
                          >
                            {m.id} {m.fiveHourRemainingPct !== null ? `(${m.fiveHourRemainingPct}% 5h)` : ""}
                            {!m.installed ? ` — ${t.notInstalled}` : ""}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">{t.budgetCapUsd}</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={maxCost}
                  onChange={(e) => setMaxCost(Math.max(1, Number(e.target.value) || 5))}
                  className="w-16 rounded-lg border border-white/10 bg-black/50 px-2 py-1 font-mono text-white"
                />
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">{t.maxTurnsLabel}</span>
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={maxTurns}
                  onChange={(e) => setMaxTurns(Math.max(5, Number(e.target.value) || 25))}
                  className="w-16 rounded-lg border border-white/10 bg-black/50 px-2 py-1 font-mono text-white"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={oracleEnabled}
                  onChange={(e) => setOracleEnabled(e.target.checked)}
                  className="accent-emerald-500"
                />
                {t.oracleGateLabel}
              </label>
            </div>
          </div>

          {/* Live Preview DAG + Copyable CLI */}
          <div className="space-y-3">
            <div className="rounded-xl border border-white/[0.06] bg-black/40 p-3" dir="ltr">
              <div className="text-[11px] font-semibold text-slate-400 mb-2">{t.previewDag}</div>
              <svg viewBox="0 0 540 155" className="w-full h-auto">
                {/* Edges */}
                <path
                  d={pFront ? "M 150 77 C 185 77, 180 42, 210 42" : "M 150 77 L 210 77"}
                  stroke="#60A5FA"
                  strokeWidth="2"
                  fill="none"
                />
                {pFront && (
                  <path d="M 150 77 C 185 77, 180 114, 210 114" stroke="#60A5FA" strokeWidth="2" fill="none" />
                )}
                {pOracle && (
                  <>
                    <path
                      d={pFront ? "M 355 42 C 380 42, 375 77, 400 77" : "M 355 77 L 400 77"}
                      stroke="#10B981"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                      fill="none"
                    />
                    {pFront && (
                      <path
                        d="M 355 114 C 380 114, 375 77, 400 77"
                        stroke="#10B981"
                        strokeWidth="2"
                        strokeDasharray="4 3"
                        fill="none"
                      />
                    )}
                  </>
                )}

                {/* Orchestrator */}
                <g transform="translate(10, 49)">
                  <rect width="140" height="56" rx="12" fill="#0f1422" stroke={PROVIDER_THEMES[pOrch.provider].accentHex} strokeWidth="1.8" />
                  <text x="12" y="21" fill="#94A3B8" fontSize="9" fontFamily="monospace">ORCHESTRATOR</text>
                  <text x="12" y="40" fill="#FFFFFF" fontSize="11" fontWeight="700">{pOrch.label.slice(0, 17)}</text>
                </g>

                {/* Coder */}
                <g transform={pFront ? "translate(210, 14)" : "translate(210, 49)"}>
                  <rect width="145" height="56" rx="12" fill="#0f1422" stroke={PROVIDER_THEMES[pCoder.provider].accentHex} strokeWidth="1.8" />
                  <text x="12" y="21" fill="#94A3B8" fontSize="9" fontFamily="monospace">CODER WORKER</text>
                  <text x="12" y="40" fill="#FFFFFF" fontSize="11" fontWeight="700">{pCoder.label.slice(0, 18)}</text>
                </g>

                {/* Frontend optional */}
                {pFront && (
                  <g transform="translate(210, 86)">
                    <rect width="145" height="56" rx="12" fill="#0f1422" stroke={PROVIDER_THEMES[pFront.provider].accentHex} strokeWidth="1.8" />
                    <text x="12" y="21" fill="#94A3B8" fontSize="9" fontFamily="monospace">UI WORKER</text>
                    <text x="12" y="40" fill="#FFFFFF" fontSize="11" fontWeight="700">{pFront.label.slice(0, 18)}</text>
                  </g>
                )}

                {/* Oracle optional */}
                {pOracle && (
                  <g transform="translate(400, 49)">
                    <rect width="130" height="56" rx="12" fill="#0f1422" stroke={PROVIDER_THEMES[pOracle.provider].accentHex} strokeWidth="1.8" />
                    <text x="12" y="21" fill="#94A3B8" fontSize="9" fontFamily="monospace">ORACLE GATE</text>
                    <text x="12" y="40" fill="#FFFFFF" fontSize="11" fontWeight="700">{pOracle.label.slice(0, 16)}</text>
                  </g>
                )}
              </svg>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-black/50 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                  <Terminal className="h-3.5 w-3.5 text-amber-400" />
                  {t.generatedCommand}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(generatedCommand, setCopiedCmd)}
                  className="pressable inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[10px] font-semibold text-white hover:bg-white/20"
                >
                  {copiedCmd ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copiedCmd ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="whitespace-pre-wrap break-all font-mono text-[10px] text-emerald-300 leading-relaxed" dir="ltr">
                {generatedCommand}
              </pre>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-black/50 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-300">{t.mcpConfigTitle}</span>
                <button
                  type="button"
                  onClick={() => copyText(mcpSnippet, setCopiedMcp)}
                  className="pressable inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[10px] font-semibold text-white hover:bg-white/20"
                >
                  {copiedMcp ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copiedMcp ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-mono text-[10px] text-sky-300" dir="ltr">
                {mcpSnippet}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Local Missions & Shared Project Ledger */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-emerald-400" />
            {t.localMissionsTitle} ({missions.length})
          </h3>
          {missions.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">{t.noMissionsYet}</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pe-1">
              {missions.map((m) => (
                <div key={m.id} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-slate-400" dir="ltr">
                      {m.project} · {m.policy}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {m.oracleVerdict && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            m.oracleVerdict.status === "pass"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-rose-500/20 text-rose-300"
                          }`}
                        >
                          {m.oracleVerdict.status === "pass" ? (
                            <CheckCircle2 className="h-2.5 w-2.5" />
                          ) : (
                            <XCircle className="h-2.5 w-2.5" />
                          )}
                          Oracle
                        </span>
                      )}
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white">
                        {m.status}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs font-semibold text-white line-clamp-2">{m.goal}</p>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] font-mono text-slate-400">
                      {m.nodes.length} nodes · {formatUsd(m.budgetUsedUsd)} / {formatUsd(m.guardrails.maxCostUsd)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenMissionInFlow(m.id)}
                      className="pressable inline-flex items-center gap-1 rounded-lg border border-blue-500/30 bg-blue-500/15 px-2.5 py-1 text-[10px] font-semibold text-blue-200 hover:bg-blue-500/25"
                    >
                      <Network className="h-3 w-3" />
                      {t.openInFlow}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0c0e15]/95 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-amber-400" />
              {t.sharedLedgerTitle} ({filteredLedger.length})
            </h3>
            {ledgerProjects.length > 0 && (
              <select
                value={ledgerProjectFilter}
                onChange={(e) => setLedgerProjectFilter(e.target.value)}
                className="rounded-lg border border-white/10 bg-black/50 px-2 py-1 text-[11px] text-white"
              >
                <option value="all">{t.allFilter}</option>
                {ledgerProjects.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            )}
          </div>
          {filteredLedger.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">{t.noLedgerYet}</p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pe-1">
              {filteredLedger.map((e) => (
                <div key={e.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-mono uppercase text-amber-300">
                      {e.kind}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400" dir="ltr">
                      {e.project}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200">{e.title}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
