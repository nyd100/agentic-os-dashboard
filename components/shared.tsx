"use client";

import React, { useId, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  WifiOff,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { ProviderId, ProviderSnapshot, SessionLane } from "@/lib/types";

export type DisplayMode = "used" | "remaining";

/**
 * Custom Agentic OS Logo — "Tri-Node Orchestration Core"
 * Architectural chamfered hexagon chassis containing a luminous central
 * Orchestrator hub linked to 3 provider agent nodes (Claude orange,
 * Codex blue, Antigravity emerald). Sharp at 16px through 512px.
 */
export function AgenticOsLogo({ className = "h-5 w-5" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const frameGrad = `aos-frame-${uid}`;
  const coreGrad = `aos-core-${uid}`;
  const spokeGrad = `aos-spoke-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={frameGrad} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0.85" />
        </linearGradient>
        <radialGradient id={coreGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#BAE6FD" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.9" />
        </radialGradient>
        <linearGradient id={spokeGrad} x1="32" y1="32" x2="32" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#64748B" stopOpacity="0.35" />
        </linearGradient>
      </defs>

      {/* Outer chamfered hexagon command chassis */}
      <path
        d="M32 4.5L55.5 18.1V45.9L32 59.5L8.5 45.9V18.1L32 4.5Z"
        fill="#0B101D"
        fillOpacity="0.92"
        stroke={`url(#${frameGrad})`}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />

      {/* Inner hairline orbital ring linking the three agent nodes */}
      <circle
        cx="32"
        cy="32"
        r="17"
        stroke="#94A3B8"
        strokeOpacity="0.24"
        strokeWidth="1.5"
        strokeDasharray="4 4"
      />

      {/* Directional DAG orchestration spokes from core to triad */}
      <path d="M32 32L17.3 23.5" stroke="#F97316" strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.9" />
      <path d="M32 32L46.7 23.5" stroke="#3B82F6" strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.9" />
      <path d="M32 32L32 49" stroke="#10B981" strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.9" />

      {/* Provider satellite nodes (Claude Orange / Codex Blue / Antigravity Emerald) */}
      <circle cx="17.3" cy="23.5" r="5.2" fill="#F97316" stroke="#0B101D" strokeWidth="1.8" />
      <circle cx="46.7" cy="23.5" r="5.2" fill="#3B82F6" stroke="#0B101D" strokeWidth="1.8" />
      <circle cx="32" cy="49" r="5.2" fill="#10B981" stroke="#0B101D" strokeWidth="1.8" />

      {/* Outer crisp ring of the central Orchestrator Core */}
      <circle
        cx="32"
        cy="32"
        r="8.4"
        fill="#0F172A"
        stroke={`url(#${spokeGrad})`}
        strokeWidth="2"
      />
      {/* Luminous inner core */}
      <circle cx="32" cy="32" r="4.6" fill={`url(#${coreGrad})`} />
    </svg>
  );
}

export interface ProviderTheme {
  accentHex: string;
  barClass: string;
  metricText: string;
  badgeBg: string;
  badgeText: string;
  dotBg: string;
  borderHover: string;
  borderTint: string;
  glow: string;
  subtitle: string;
  shortName: string;
}

// Per-agent signature color system:
// Claude = Orange, GPT/Codex = Blue, Google/Antigravity = Green, Cursor = Violet
export const PROVIDER_THEMES: Record<ProviderId, ProviderTheme> = {
  claude: {
    accentHex: "#F97316",
    barClass: "ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-orange-500 to-amber-400",
    metricText: "text-orange-400",
    badgeBg: "bg-orange-500/15 border-orange-500/35",
    badgeText: "text-orange-300",
    dotBg: "bg-orange-400",
    borderHover: "hover:border-orange-500/45",
    borderTint: "border-orange-500/20",
    glow: "from-orange-500/16 via-transparent to-transparent",
    subtitle: "Anthropic · OAuth & Sessions",
    shortName: "Claude",
  },
  codex: {
    accentHex: "#3B82F6",
    barClass: "ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-blue-500 to-sky-400",
    metricText: "text-blue-400",
    badgeBg: "bg-blue-500/15 border-blue-500/35",
    badgeText: "text-blue-300",
    dotBg: "bg-blue-400",
    borderHover: "hover:border-blue-500/45",
    borderTint: "border-blue-500/20",
    glow: "from-blue-500/16 via-transparent to-transparent",
    subtitle: "OpenAI · App Server RPC",
    shortName: "Codex (GPT)",
  },
  antigravity: {
    accentHex: "#10B981",
    barClass: "ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-emerald-500 to-green-400",
    metricText: "text-emerald-400",
    badgeBg: "bg-emerald-500/15 border-emerald-500/35",
    badgeText: "text-emerald-300",
    dotBg: "bg-emerald-400",
    borderHover: "hover:border-emerald-500/45",
    borderTint: "border-emerald-500/20",
    glow: "from-emerald-500/16 via-transparent to-transparent",
    subtitle: "Google · agy CLI & Brain",
    shortName: "Antigravity",
  },
  cursor: {
    accentHex: "#8B5CF6",
    barClass: "ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-violet-500 to-purple-400",
    metricText: "text-violet-400",
    badgeBg: "bg-violet-500/15 border-violet-500/35",
    badgeText: "text-violet-300",
    dotBg: "bg-violet-400",
    borderHover: "hover:border-violet-500/45",
    borderTint: "border-violet-500/20",
    glow: "from-violet-500/16 via-transparent to-transparent",
    subtitle: "Cursor IDE · Usage & Composer",
    shortName: "Cursor",
  },
  "gemini-cli": {
    accentHex: "#06B6D4",
    barClass: "ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-cyan-500 to-sky-400",
    metricText: "text-cyan-400",
    badgeBg: "bg-cyan-500/15 border-cyan-500/35",
    badgeText: "text-cyan-300",
    dotBg: "bg-cyan-400",
    borderHover: "hover:border-cyan-500/45",
    borderTint: "border-cyan-500/20",
    glow: "from-cyan-500/16 via-transparent to-transparent",
    subtitle: "Google · Gemini CLI Sessions",
    shortName: "Gemini CLI",
  },
  opencode: {
    accentHex: "#EC4899",
    barClass: "ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-pink-500 to-rose-400",
    metricText: "text-pink-400",
    badgeBg: "bg-pink-500/15 border-pink-500/35",
    badgeText: "text-pink-300",
    dotBg: "bg-pink-400",
    borderHover: "hover:border-pink-500/45",
    borderTint: "border-pink-500/20",
    glow: "from-pink-500/16 via-transparent to-transparent",
    subtitle: "OpenCode · Local Sessions",
    shortName: "OpenCode",
  },
};

export function formatPercent(val: number): string {
  return Number.isInteger(val) ? `${val}%` : `${val.toFixed(1)}%`;
}

export function formatTokensCompact(n: number): string {
  if (!n || n <= 0) return "0";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function formatUsd(n: number): string {
  if (!n || n <= 0) return "$0.00";
  if (n < 0.01) return "<$0.01";
  return `$${n.toFixed(2)}`;
}

export function formatDurationHe(sec: number): string {
  if (!sec || sec < 60) return `${Math.max(1, sec || 0)} שנ׳`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins} דק׳`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}ש׳ ${remMins}ד׳` : `${hrs} שעות`;
}

export function formatCountdownHe(iso: string | null, nowMs: number): string {
  if (!iso) return "לא התחיל חלון פעיל";
  const targetMs = new Date(iso).getTime();
  if (Number.isNaN(targetMs)) return "—";
  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  if (diffSec <= 0) return "מתאפס עכשיו";

  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);

  const daysWord = days === 1 ? "יום" : `${days} ימים`;
  const hoursWord = hours === 1 ? "שעה" : `${hours} שעות`;
  const minsWord = mins === 1 ? "דקה" : `${mins} דק׳`;

  if (days > 0) return hours > 0 ? `בעוד ${daysWord} ו-${hoursWord}` : `בעוד ${daysWord}`;
  if (hours > 0) return mins > 0 ? `בעוד ${hoursWord} ו-${minsWord}` : `בעוד ${hoursWord}`;
  return `בעוד ${Math.max(1, mins)} ${Math.max(1, mins) === 1 ? "דקה" : "דקות"}`;
}

export function formatResetExactHe(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diffHours = (d.getTime() - Date.now()) / 3600_000;
  if (diffHours < 24 && diffHours > -1) {
    return d.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleString("he-IL", {
    weekday: "short",
    day: "numeric",
    month: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelativeAgoHe(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return "טרם סונכרן";
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (diffSec < 45) return "לפני רגע";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return mins === 1 ? "לפני דקה" : `לפני ${mins} דק׳`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return hours === 1 ? "לפני שעה" : `לפני ${hours} שעות`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "לפני יום" : `לפני ${days} ימים`;
}

export function ClaudeLogo({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z" />
    </svg>
  );
}

export function OpenAILogo({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true" className={className}>
      <path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z" />
    </svg>
  );
}

export function AntigravityLogo({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1 5.17 1 6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714 4.857 0 4.522 6.197 9.714 9.715z" />
    </svg>
  );
}

export function CursorLogo({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true" className={className}>
      <path d="M22.106 5.68L12.5.135a.998.998 0 00-.998 0L1.893 5.68a.84.84 0 00-.419.726v11.186c0 .3.16.577.42.727l9.607 5.547a.999.999 0 00.998 0l9.608-5.547a.84.84 0 00.42-.727V6.407a.84.84 0 00-.42-.726zm-.603 1.176L12.228 22.92c-.063.108-.228.064-.228-.061V12.34a.59.59 0 00-.295-.51l-9.11-5.26c-.107-.062-.063-.228.062-.228h18.55c.264 0 .428.286.296.514z" />
    </svg>
  );
}

export function ProviderIcon({ id, className = "h-4 w-4" }: { id: ProviderId; className?: string }) {
  if (id === "claude") return <ClaudeLogo className={`${className} text-orange-400`} />;
  if (id === "codex") return <OpenAILogo className={`${className} text-blue-400`} />;
  if (id === "cursor") return <CursorLogo className={`${className} text-violet-400`} />;
  if (id === "gemini-cli") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={`${className} text-cyan-400`}>
        <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2z" />
      </svg>
    );
  }
  if (id === "opencode") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`${className} text-pink-400`}>
        <polyline points="8 6 2 12 8 18" />
        <polyline points="16 6 22 12 16 18" />
      </svg>
    );
  }
  return <AntigravityLogo className={`${className} text-emerald-400`} />;
}

export function StatusBadge({ status }: { status: ProviderSnapshot["status"] }) {
  const { t } = useI18n();
  if (status === "ok") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 shrink-0">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
        {t.statusOk}
      </span>
    );
  }
  if (status === "signed_out") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300 shrink-0">
        <WifiOff className="h-3 w-3" />
        {t.statusSignedOut}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-300 shrink-0">
      <AlertTriangle className="h-3 w-3" />
      {t.statusError}
    </span>
  );
}

export function LaneBadge({ lane }: { lane: SessionLane }) {
  const { t } = useI18n();
  if (lane === "active") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300 shrink-0">
        <Loader2 className="h-3 w-3 animate-spin" />
        {t.laneActive}
      </span>
    );
  }
  if (lane === "waiting") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300 shrink-0">
        <Clock className="h-3 w-3" />
        {t.laneWaiting}
      </span>
    );
  }
  if (lane === "needs_attention") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-300 shrink-0">
        <AlertTriangle className="h-3 w-3" />
        {t.laneAttention}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-medium text-zinc-400 shrink-0">
      <CheckCircle2 className="h-3 w-3" />
      {t.laneCompleted}
    </span>
  );
}

export function CircularGauge({
  usedPercent,
  remainingPercent,
  displayMode,
  strokeHex,
  textClass = "text-white",
  size = 82,
}: {
  usedPercent: number;
  remainingPercent: number;
  displayMode: DisplayMode;
  strokeHex: string;
  textClass?: string;
  size?: number;
}) {
  const { t } = useI18n();
  const strokeWidth = 7;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const shownValue = displayMode === "used" ? usedPercent : remainingPercent;
  const fillRatio = Math.min(100, Math.max(0, shownValue)) / 100;
  const dashOffset = circumference * (1 - fillRatio);

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--gauge-track)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeHex}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={`font-mono text-sm sm:text-base font-bold tracking-tight ${textClass}`}>
          {formatPercent(shownValue)}
        </span>
        <span className="text-[10px] text-zinc-400">
          {displayMode === "used" ? t.usedWord : t.remainingWord}
        </span>
      </div>
    </div>
  );
}

export function Sparkline({
  values,
  color,
  label,
}: {
  values: Array<number | null>;
  color: string;
  label: string;
}) {
  const { t } = useI18n();
  const nums = values.filter((v): v is number => typeof v === "number");
  if (nums.length < 2) return null;

  const w = 136;
  const h = 28;
  const pad = 3;
  const points = nums
    .map((v, i) => {
      const x = pad + (i / (nums.length - 1)) * (w - pad * 2);
      const y = h - pad - (Math.min(100, Math.max(0, v)) / 100) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-black/30 px-3 py-2">
      <div className="text-[11px] text-zinc-400 min-w-0">
        <div className="truncate">{label}</div>
        <div className="text-[10px] text-zinc-500">{t.samplesCount(nums.length)}</div>
      </div>
      <svg
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        className="w-28 sm:w-36 shrink-0 overflow-visible"
      >
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
      </svg>
    </div>
  );
}

export function CopyCommandChip({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <button
      type="button"
      onClick={onCopy}
      className="mt-2.5 inline-flex max-w-full items-center gap-2 rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 font-mono text-[11px] sm:text-xs text-zinc-200 transition hover:border-white/25 hover:bg-black/70"
      dir="ltr"
    >
      <span className="truncate">{command}</span>
      {copied ? (
        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
      )}
    </button>
  );
}
