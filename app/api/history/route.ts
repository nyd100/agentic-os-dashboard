import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  isAuthRequired,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth";
import { isStorageError, readHistoryLake, readHistoryUpdatedAt, writeHistoryLake } from "@/lib/storage";
import type { HistoryLakePayload } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const MAX_HISTORY_BYTES = 3 * 1024 * 1024; // 3 MB hard cap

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

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = await verifySessionToken(token);

  if (isAuthRequired() && !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const ifNoneMatch = req.headers.get("if-none-match");
    if (ifNoneMatch) {
      const updatedAt = await readHistoryUpdatedAt();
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

    const history = await readHistoryLake();
    const etag = `W/"${history?.updatedAt || "empty"}"`;

    if (ifNoneMatch === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": "no-store, max-age=0",
        },
      });
    }

    return NextResponse.json(
      { history },
      {
        headers: {
          ETag: etag,
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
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
    console.error("[api/history] GET failed:", err);
    return NextResponse.json(
      { error: "Failed to load history lake" },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}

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
  if (declaredLength > MAX_HISTORY_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: Partial<HistoryLakePayload>;
  try {
    const raw = await req.text();
    if (raw.length > MAX_HISTORY_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }
    body = JSON.parse(raw) as Partial<HistoryLakePayload>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body) || !Array.isArray(body.dailyRollups)) {
    return NextResponse.json(
      { error: "Invalid history payload: missing dailyRollups array" },
      { status: 400 }
    );
  }

  const sanitized: HistoryLakePayload = {
    version: 1,
    updatedAt: typeof body.updatedAt === "string" ? body.updatedAt : new Date().toISOString(),
    totalIndexedSessions: Number.isFinite(Number(body.totalIndexedSessions))
      ? Math.max(0, Math.floor(Number(body.totalIndexedSessions)))
      : 0,
    dateRange: {
      earliest: typeof body.dateRange?.earliest === "string" ? body.dateRange.earliest : null,
      latest: typeof body.dateRange?.latest === "string" ? body.dateRange.latest : null,
    },
    ...(body.allTimeSummary && typeof body.allTimeSummary === "object"
      ? { allTimeSummary: body.allTimeSummary }
      : {}),
    dailyRollups: body.dailyRollups.slice(-730),
    quotaTimeseries: Array.isArray(body.quotaTimeseries) ? body.quotaTimeseries.slice(-2200) : [],
    modelScorecard: Array.isArray(body.modelScorecard) ? body.modelScorecard.slice(0, 60) : [],
    projectRollups: Array.isArray(body.projectRollups) ? body.projectRollups.slice(0, 50) : [],
    fileHotspots: Array.isArray(body.fileHotspots) ? body.fileHotspots.slice(0, 30) : [],
    recentArchive: Array.isArray(body.recentArchive) ? body.recentArchive.slice(0, 1000) : [],
    ...(Array.isArray(body.spawnTrees) ? { spawnTrees: body.spawnTrees.slice(0, 20) } : {}),
  };

  try {
    const saved = await writeHistoryLake(sanitized);
    return NextResponse.json({
      ok: true,
      updatedAt: saved.updatedAt,
      totalIndexedSessions: saved.totalIndexedSessions,
      dailyRollupsCount: saved.dailyRollups.length,
      archiveCount: saved.recentArchive.length,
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
    console.error("[api/history] POST save failed:", err);
    return NextResponse.json(
      { error: "Failed to save history lake" },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}
