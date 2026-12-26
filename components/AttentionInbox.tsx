"use client";

import React, { useMemo } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  GitBranch,
  Inbox,
  Network,
  X,
} from "lucide-react";
import { formatRelativeAgo, useI18n } from "@/lib/i18n";
import type { AgentSession, ErrorHotspot, LocalMission } from "@/lib/types";
import { PROVIDER_THEMES, ProviderIcon } from "./shared";

export interface AttentionItem {
  id: string;
  severity: "high" | "medium";
  kind: "session_blocked" | "session_waiting" | "mission_review" | "mission_failed";
  title: string;
  subtitle: string;
  reason: string;
  at: string;
  provider?: AgentSession["provider"];
  session?: AgentSession;
  mission?: LocalMission;
}

export function buildAttentionItems(
  sessions: AgentSession[],
  missions: LocalMission[] = [],
  errorHotspots: ErrorHotspot[] = [],
  t: {
    inboxBlockedReason: string;
    inboxWaitingReason: string;
    inboxMissionReview: string;
    inboxMissionFailed: string;
  }
): AttentionItem[] {
  const items: AttentionItem[] = [];
  const hotspotIds = new Set(errorHotspots.filter((h) => h.errorCount >= 3).map((h) => h.sessionId));

  for (const s of sessions) {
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

  for (const m of missions) {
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
}

export default function AttentionInbox({
  open,
  items,
  nowMs,
  onClose,
  onInspectSession,
  onOpenFlowForSession,
  onOpenFlowForMission,
}: {
  open: boolean;
  items: AttentionItem[];
  nowMs: number;
  onClose: () => void;
  onInspectSession: (s: AgentSession) => void;
  onOpenFlowForSession: (sessionId: string) => void;
  onOpenFlowForMission: (missionId: string) => void;
}) {
  const { t, locale, dir } = useI18n();
  const highCount = useMemo(() => items.filter((i) => i.severity === "high").length, [items]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm backdrop-fade" dir={dir}>
      <div className="absolute inset-0" onClick={onClose} />
      <aside className="drawer-panel relative z-10 flex h-full w-full max-w-lg flex-col border-s border-white/10 bg-[#0b0d14] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-300">
              <Inbox className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">{t.waitingForYou}</h2>
              <p className="text-[11px] text-slate-400">
                {items.length > 0 ? t.inboxAttentionCount(items.length) : t.inboxEmpty}
                {highCount > 0 ? ` · ${highCount} urgent` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pressable rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:bg-white/10"
            aria-label={t.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/5 px-6 py-14 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-400 mb-3" />
              <p className="text-sm text-emerald-200">{t.inboxEmpty}</p>
            </div>
          ) : (
            items.map((item) => {
              const theme = item.provider ? PROVIDER_THEMES[item.provider] : null;
              const isHigh = item.severity === "high";
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-3.5 transition-colors ${
                    isHigh
                      ? "border-rose-500/30 bg-rose-500/[0.06]"
                      : "border-amber-500/25 bg-amber-500/[0.05]"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                        theme ? theme.badgeBg : "border-white/15 bg-white/10 text-amber-300"
                      }`}
                    >
                      {item.provider ? (
                        <ProviderIcon id={item.provider} className="h-4 w-4" />
                      ) : (
                        <GitBranch className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            isHigh
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {isHigh ? (
                            <AlertTriangle className="h-2.5 w-2.5" />
                          ) : (
                            <Clock className="h-2.5 w-2.5" />
                          )}
                          {item.reason}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                          {formatRelativeAgo(item.at, nowMs, locale)}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-white line-clamp-2">{item.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400 truncate" dir="ltr">
                        {item.subtitle}
                      </p>
                      <div className="mt-2.5 flex items-center gap-2">
                        {item.session && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onInspectSession(item.session!);
                              }}
                              className="pressable rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20"
                            >
                              {t.jumpToSession}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenFlowForSession(item.session!.id);
                              }}
                              className="pressable inline-flex items-center gap-1 rounded-lg border border-blue-500/30 bg-blue-500/15 px-2.5 py-1 text-[11px] font-medium text-blue-200 hover:bg-blue-500/25"
                            >
                              <Network className="h-3 w-3" />
                              {t.jumpToFlow}
                            </button>
                          </>
                        )}
                        {item.mission && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenFlowForMission(item.mission!.id);
                            }}
                            className="pressable inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                          >
                            <Network className="h-3 w-3" />
                            {t.jumpToFlow}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
