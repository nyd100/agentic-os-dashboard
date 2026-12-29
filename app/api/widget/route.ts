import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAppName } from "@/lib/config";
import {
  isStorageError,
  readAttentionAck,
  readPreferences,
  readSnapshot,
  readWidgetMetaUpdatedAt,
} from "@/lib/storage";
import type { ProviderId } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function timingSafeEqualStr(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isAuthorizedWidgetRequest(req: NextRequest): boolean {
  const expected = process.env.WIDGET_TOKEN;
  // On localhost without WIDGET_TOKEN set, allow previewing directly
  if (!expected && !process.env.VERCEL) return true;
  if (!expected) return false;

  const queryToken = req.nextUrl.searchParams.get("token")?.trim() || "";
  if (queryToken && timingSafeEqualStr(queryToken, expected)) return true;

  const auth = req.headers.get("authorization") || "";
  if (auth.startsWith("Bearer ")) {
    const bearer = auth.slice(7).trim();
    if (timingSafeEqualStr(bearer, expected)) return true;
  }
  return false;
}

function shortResetLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const diffSec = Math.floor((new Date(iso).getTime() - Date.now()) / 1000);
  if (Number.isNaN(diffSec) || diffSec <= 0) return "עכשיו";
  const d = Math.floor(diffSec / 86400);
  const h = Math.floor((diffSec % 86400) / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedWidgetRequest(req)) {
    return NextResponse.json({ error: "Invalid or missing widget token" }, { status: 401 });
  }

  const ifNoneMatch = req.headers.get("if-none-match");
  if (ifNoneMatch) {
    try {
      const meta = await readWidgetMetaUpdatedAt();
      if (meta.snapshot) {
        const fastEtag = `W/"${meta.snapshot}:${meta.ack || "0"}:${meta.prefs || "0"}"`;
        if (ifNoneMatch === fastEtag) {
          return new NextResponse(null, {
            status: 304,
            headers: {
              ETag: fastEtag,
              "Cache-Control": "no-store, max-age=0",
            },
          });
        }
      }
    } catch (err) {
      if (isStorageError(err)) {
        return NextResponse.json(
          { error: "Storage unavailable" },
          {
            status: 503,
            headers: { "Cache-Control": "no-store, max-age=0" },
          }
        );
      }
      console.error("[api/widget] readWidgetMetaUpdatedAt failed:", err);
      return NextResponse.json(
        { error: "Failed to read telemetry snapshot" },
        { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }
  }

  let snapshot;
  let ack;
  let prefs;
  try {
    [snapshot, ack, prefs] = await Promise.all([
      readSnapshot(),
      readAttentionAck(),
      readPreferences(),
    ]);
  } catch (err) {
    if (isStorageError(err)) {
      return NextResponse.json(
        { error: "Storage unavailable" },
        {
          status: 503,
          headers: { "Cache-Control": "no-store, max-age=0" },
        }
      );
    }
    console.error("[api/widget] readSnapshot failed:", err);
    return NextResponse.json(
      { error: "Failed to read telemetry snapshot" },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
  if (!snapshot) {
    return NextResponse.json({ error: "No telemetry snapshot yet" }, { status: 404 });
  }

  const etag = `W/"${snapshot.updatedAt}:${ack?.updatedAt || "0"}:${prefs?.updatedAt || "0"}"`;
  if (ifNoneMatch === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  }

  const enabledProviders: ProviderId[] =
    prefs?.visibleProviders && prefs.visibleProviders.length > 0
      ? prefs.visibleProviders
      : snapshot.enabledProviders && snapshot.enabledProviders.length > 0
        ? snapshot.enabledProviders
        : (Object.keys(snapshot.providers) as ProviderId[]);
  const isVisible = (id: ProviderId) => enabledProviders.includes(id);

  const claude = isVisible("claude") ? snapshot.providers.claude : undefined;
  const codex = isVisible("codex") ? snapshot.providers.codex : undefined;
  const agy = isVisible("antigravity") ? snapshot.providers.antigravity : undefined;
  const cursor = isVisible("cursor") ? snapshot.providers.cursor : undefined;
  const geminiCli = isVisible("gemini-cli") ? snapshot.providers["gemini-cli"] : undefined;
  const opencode = isVisible("opencode") ? snapshot.providers.opencode : undefined;

  const agyGemini = agy?.groups?.find((g) => /gemini/i.test(g.name || g.id));
  const agy3p = agy?.groups?.find((g) => /claude|gpt|3p/i.test(g.name || g.id));

  const agyGem5h = agyGemini?.fiveHour?.usedPercent ?? agy?.fiveHour?.usedPercent ?? 0;
  const agyGem7d = agyGemini?.weekly?.usedPercent ?? agy?.weekly?.usedPercent ?? 0;

  // Smart Capacity Advisor: pick connected provider with lowest 5h / primary usage
  const candidates: Array<{ id: string; label: string; used5h: number }> = [];
  if (claude?.status === "ok" && claude.fiveHour) {
    candidates.push({ id: "claude", label: "Claude Code", used5h: claude.fiveHour.usedPercent });
  }
  if (codex?.status === "ok" && codex.fiveHour) {
    candidates.push({ id: "codex", label: "Codex (GPT)", used5h: codex.fiveHour.usedPercent });
  }
  if (agy?.status === "ok") {
    candidates.push({ id: "antigravity", label: "Antigravity", used5h: agyGem5h });
  }
  if (cursor?.status === "ok" && (cursor.fiveHour || cursor.weekly)) {
    candidates.push({
      id: "cursor",
      label: "Cursor",
      used5h: cursor.fiveHour?.usedPercent ?? cursor.weekly?.usedPercent ?? 0,
    });
  }
  candidates.sort((a, b) => a.used5h - b.used5h);
  const recommended = candidates[0] || null;

  const hotspotIds = new Set(
    (snapshot.analytics?.errorHotspots || [])
      .filter((h) => h.errorCount >= 3)
      .map((h) => h.sessionId)
  );
  const isAcked = (id: string, at: string) => {
    const seenTs = ack?.seen?.[id];
    const disTs = ack?.dismissed?.[id];
    return Boolean((seenTs && seenTs >= at) || (disTs && disTs >= at));
  };
  let attentionCount = 0;
  for (const s of snapshot.sessions || []) {
    if (!isVisible(s.provider)) continue;
    if (s.lane === "needs_attention" || (hotspotIds.has(s.id) && s.lane !== "completed")) {
      if (!isAcked(`att-s-${s.id}`, s.lastActivityAt)) attentionCount++;
    } else if (s.lane === "waiting") {
      if (!isAcked(`att-w-${s.id}`, s.lastActivityAt)) attentionCount++;
    }
  }
  for (const m of snapshot.missions || []) {
    if (m.status === "awaiting_review") {
      if (!isAcked(`att-m-${m.id}`, m.updatedAt)) attentionCount++;
    } else if (m.status === "failed") {
      if (!isAcked(`att-mf-${m.id}`, m.updatedAt)) attentionCount++;
    }
  }

  const payload = {
    appName: getAppName(),
    enabledProviders,
    updatedAt: snapshot.updatedAt,
    staleMinutes: Math.max(
      0,
      Math.floor((Date.now() - new Date(snapshot.updatedAt).getTime()) / 60_000)
    ),
    activeSessions: snapshot.analytics?.activeSessions ?? 0,
    liveProcesses: snapshot.system?.processes?.length ?? 0,
    attentionCount,
    recommendedProvider: recommended,
    ...(claude
      ? {
          claude: {
            status: claude.status,
            plan: claude.plan || "pro",
            color: "#F97316",
            fiveHourUsed: claude.fiveHour?.usedPercent ?? null,
            fiveHourRemaining: claude.fiveHour?.remainingPercent ?? null,
            fiveHourResetsAt: claude.fiveHour?.resetsAt ?? null,
            fiveHourResetIn: shortResetLabel(claude.fiveHour?.resetsAt),
            weeklyUsed: claude.weekly?.usedPercent ?? null,
            weeklyRemaining: claude.weekly?.remainingPercent ?? null,
            weeklyResetsAt: claude.weekly?.resetsAt ?? null,
            weeklyResetIn: shortResetLabel(claude.weekly?.resetsAt),
            credits: claude.creditsInfo?.label ?? null,
          },
        }
      : {}),
    ...(codex
      ? {
          codex: {
            status: codex.status,
            plan: codex.plan || "plus",
            color: "#3B82F6",
            fiveHourUsed: codex.fiveHour?.usedPercent ?? null,
            fiveHourRemaining: codex.fiveHour?.remainingPercent ?? null,
            fiveHourResetsAt: codex.fiveHour?.resetsAt ?? null,
            fiveHourResetIn: shortResetLabel(codex.fiveHour?.resetsAt),
            weeklyUsed: codex.weekly?.usedPercent ?? null,
            weeklyRemaining: codex.weekly?.remainingPercent ?? null,
            weeklyResetsAt: codex.weekly?.resetsAt ?? null,
            weeklyResetIn: shortResetLabel(codex.weekly?.resetsAt),
            credits: codex.creditsInfo?.label ?? null,
          },
        }
      : {}),
    ...(agy
      ? {
          antigravity: {
            status: agy.status,
            color: "#10B981",
            gemini5hUsed: agyGemini?.fiveHour?.usedPercent ?? agy.fiveHour?.usedPercent ?? null,
            gemini5hRemaining:
              agyGemini?.fiveHour?.remainingPercent ?? agy.fiveHour?.remainingPercent ?? null,
            gemini5hResetIn: shortResetLabel(agyGemini?.fiveHour?.resetsAt ?? agy.fiveHour?.resetsAt),
            geminiWeeklyUsed: agyGemini?.weekly?.usedPercent ?? agy.weekly?.usedPercent ?? null,
            geminiWeeklyRemaining:
              agyGemini?.weekly?.remainingPercent ?? agy.weekly?.remainingPercent ?? null,
            geminiWeeklyResetIn: shortResetLabel(agyGemini?.weekly?.resetsAt ?? agy.weekly?.resetsAt),
            thirdParty5hUsed: agy3p?.fiveHour?.usedPercent ?? null,
            thirdPartyWeeklyUsed: agy3p?.weekly?.usedPercent ?? null,
            thirdPartyWeeklyResetIn: shortResetLabel(agy3p?.weekly?.resetsAt),
            weeklyPeakUsed: agyGem7d,
            credits: agy.creditsInfo?.label ?? null,
          },
        }
      : {}),
    ...(cursor
      ? {
          cursor: {
            status: cursor.status,
            plan: cursor.plan || "pro",
            color: "#8B5CF6",
            fiveHourUsed: cursor.fiveHour?.usedPercent ?? null,
            fiveHourRemaining: cursor.fiveHour?.remainingPercent ?? null,
            fiveHourResetsAt: cursor.fiveHour?.resetsAt ?? null,
            fiveHourResetIn: shortResetLabel(cursor.fiveHour?.resetsAt),
            weeklyUsed: cursor.weekly?.usedPercent ?? null,
            weeklyRemaining: cursor.weekly?.remainingPercent ?? null,
            weeklyResetsAt: cursor.weekly?.resetsAt ?? null,
            weeklyResetIn: shortResetLabel(cursor.weekly?.resetsAt),
            credits: cursor.creditsInfo?.label ?? null,
          },
        }
      : {}),
    ...(geminiCli
      ? {
          geminiCli: {
            status: geminiCli.status,
            color: "#06B6D4",
            fiveHourUsed: geminiCli.fiveHour?.usedPercent ?? null,
            weeklyUsed: geminiCli.weekly?.usedPercent ?? null,
            credits: geminiCli.creditsInfo?.label ?? null,
          },
        }
      : {}),
    ...(opencode
      ? {
          opencode: {
            status: opencode.status,
            color: "#EC4899",
            fiveHourUsed: opencode.fiveHour?.usedPercent ?? null,
            weeklyUsed: opencode.weekly?.usedPercent ?? null,
            credits: opencode.creditsInfo?.label ?? null,
          },
        }
      : {}),
  };

  return NextResponse.json(payload, {
    headers: {
      ETag: etag,
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
