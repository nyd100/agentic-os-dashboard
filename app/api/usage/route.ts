import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { NextRequest, NextResponse } from "next/server";
import {
  isAuthRequired,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth";
import { ALL_PROVIDERS, getAppName, getEnabledProviders, isValidProviderId } from "@/lib/config";
import { isStorageError, readSnapshot, readSnapshotUpdatedAt, writeSnapshot } from "@/lib/storage";
import type { ProviderId, ProviderSnapshot, UsageApiResponse, UsageSnapshot } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function isVercelEnv(): boolean {
  return Boolean(process.env.VERCEL);
}

function timingSafeBearerMatch(authHeader: string | null, expectedSecret: string): boolean {
  if (!authHeader || !expectedSecret) return false;
  const prefix = "Bearer ";
  if (!authHeader.startsWith(prefix)) return false;
  const provided = authHeader.slice(prefix.length).trim();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expectedSecret, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function runLocalCollector(): Promise<UsageSnapshot> {
  const collectorPath = path.join(process.cwd(), "scripts", "collect.mjs");
  const collectorUrl = pathToFileURL(collectorPath).href;
  const mod = (await import(/* webpackIgnore: true */ collectorUrl)) as {
    collectAll: (source?: string) => Promise<UsageSnapshot>;
  };
  return await mod.collectAll("local");
}

function computeStaleMinutes(updatedAt: string | undefined): number | null {
  if (!updatedAt) return null;
  const diffMs = Date.now() - new Date(updatedAt).getTime();
  if (Number.isNaN(diffMs)) return null;
  return Math.max(0, Math.floor(diffMs / 60_000));
}

export async function GET(req: NextRequest) {
  const isVercel = isVercelEnv();
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = await verifySessionToken(token);

  if (isAuthRequired() && !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const live = req.nextUrl.searchParams.get("live") === "1";

  try {
    const ifNoneMatch = req.headers.get("if-none-match");
    if (!live && ifNoneMatch) {
      const updatedAt = await readSnapshotUpdatedAt();
      const fastEtag = `W/"${updatedAt || "empty"}"`;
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

    let snapshot: UsageSnapshot | null = null;

    if (!isVercel && live) {
      const fresh = await runLocalCollector();
      snapshot = await writeSnapshot(fresh);
    } else {
      snapshot = await readSnapshot();
      if (!snapshot && !isVercel) {
        const fresh = await runLocalCollector();
        snapshot = await writeSnapshot(fresh);
      }
    }

    const etag = `W/"${snapshot?.updatedAt || "empty"}"`;
    if (!live && ifNoneMatch === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": "no-store, max-age=0",
        },
      });
    }

    const payload: UsageApiResponse = {
      snapshot,
      mode: isVercel ? "vercel" : "local",
      canLiveRefresh: !isVercel,
      staleMinutes: computeStaleMinutes(snapshot?.updatedAt),
      appName: getAppName(),
      enabledProviders: getEnabledProviders(),
      user: user ?? null,
    };

    return NextResponse.json(payload, {
      headers: {
        ETag: etag,
        "Cache-Control": "no-store, max-age=0",
      },
    });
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
    console.error("[api/usage] GET failed:", err);
    return NextResponse.json(
      { error: "Failed to load telemetry snapshot" },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}

const MAX_SYNC_BYTES = 4 * 1024 * 1024; // 4 MB hard cap for sync payloads

export async function POST(req: NextRequest) {
  const syncSecret = process.env.SYNC_SECRET;
  if (!syncSecret) {
    return NextResponse.json(
      { error: "SYNC_SECRET is not configured on the server" },
      { status: 500 }
    );
  }

  const authHeader = req.headers.get("authorization");
  if (!timingSafeBearerMatch(authHeader, syncSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const declaredLength = Number(req.headers.get("content-length") || "0");
  if (declaredLength > MAX_SYNC_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: UsageSnapshot;
  try {
    const raw = await req.text();
    if (raw.length > MAX_SYNC_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }
    body = JSON.parse(raw) as UsageSnapshot;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body) || !body.providers || typeof body.providers !== "object" || Array.isArray(body.providers)) {
    return NextResponse.json(
      { error: "Invalid snapshot payload: missing providers object" },
      { status: 400 }
    );
  }

  // Copy only whitelisted provider keys (prevents prototype pollution & unknown keys)
  const cleanProviders: Partial<Record<ProviderId, ProviderSnapshot>> = {};
  for (const pid of ALL_PROVIDERS) {
    if (Object.prototype.hasOwnProperty.call(body.providers, pid)) {
      const val = body.providers[pid];
      if (val && typeof val === "object" && !Array.isArray(val)) {
        cleanProviders[pid] = val;
      }
    }
  }

  if (Object.keys(cleanProviders).length === 0) {
    return NextResponse.json(
      { error: "Invalid snapshot payload: no recognized providers present" },
      { status: 400 }
    );
  }

  const cleanEnabledProviders: ProviderId[] = Array.isArray(body.enabledProviders)
    ? body.enabledProviders.filter((id): id is ProviderId => typeof id === "string" && isValidProviderId(id))
    : (Object.keys(cleanProviders) as ProviderId[]);

  const sanitized: UsageSnapshot = {
    version: 2,
    updatedAt: typeof body.updatedAt === "string" ? body.updatedAt : new Date().toISOString(),
    source: "sync",
    enabledProviders: cleanEnabledProviders.length > 0 ? cleanEnabledProviders : (Object.keys(cleanProviders) as ProviderId[]),
    providers: cleanProviders,
    sessions: Array.isArray(body.sessions) ? body.sessions.slice(0, 60) : [],
    projects: Array.isArray(body.projects) ? body.projects.slice(0, 40) : [],
    globalAgents: Array.isArray(body.globalAgents) ? body.globalAgents.slice(0, 20) : [],
    system: body.system,
    analytics: body.analytics,
    ...(Array.isArray(body.availableModels) ? { availableModels: body.availableModels.slice(0, 80) } : {}),
    ...(Array.isArray(body.missions) ? { missions: body.missions.slice(0, 25) } : {}),
    ...(Array.isArray(body.ledgerSummary) ? { ledgerSummary: body.ledgerSummary.slice(0, 40) } : {}),
    ...(Array.isArray(body.spawnTrees) ? { spawnTrees: body.spawnTrees.slice(0, 15) } : {}),
    ...(Array.isArray(body.configInventory) ? { configInventory: body.configInventory.slice(0, 10) } : {}),
  };

  try {
    const saved = await writeSnapshot(sanitized);
    return NextResponse.json({
      ok: true,
      updatedAt: saved.updatedAt,
      historyCount: saved.history?.length ?? 0,
      sessionsCount: saved.sessions.length,
    });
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
    console.error("[api/usage] POST save failed:", err);
    return NextResponse.json(
      { error: "Failed to save snapshot" },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}
