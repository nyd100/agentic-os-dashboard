import { NextRequest, NextResponse } from "next/server";
import {
  isAuthRequired,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth";
import { isValidProviderId } from "@/lib/config";
import { isStorageError, readPreferences, writePreferences } from "@/lib/storage";
import type { ProviderId, UserPreferences } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const MAX_PREFS_BYTES = 16 * 1024;

function sanitizeProviders(input: unknown): ProviderId[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<ProviderId>();
  for (const item of input) {
    if (typeof item !== "string") continue;
    const id = item.trim().toLowerCase();
    if (isValidProviderId(id)) {
      seen.add(id);
    }
  }
  return [...seen];
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = await verifySessionToken(token);

  if (isAuthRequired() && !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const preferences = await readPreferences();
    return NextResponse.json(
      { preferences },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    if (isStorageError(err)) {
      return NextResponse.json(
        { error: "Storage unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }
    console.error("[api/preferences] GET failed:", err);
    return NextResponse.json(
      { error: "Failed to load preferences" },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = await verifySessionToken(token);

  if (isAuthRequired() && !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const declaredLength = Number(req.headers.get("content-length") || "0");
  if (declaredLength > MAX_PREFS_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: { visibleProviders?: unknown };
  try {
    const raw = await req.text();
    if (raw.length > MAX_PREFS_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }
    body = JSON.parse(raw) as { visibleProviders?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const visibleProviders = sanitizeProviders(body.visibleProviders);
  if (visibleProviders.length === 0) {
    return NextResponse.json(
      { error: "At least one valid provider must be selected" },
      { status: 400 }
    );
  }

  try {
    const next: UserPreferences = {
      updatedAt: new Date().toISOString(),
      visibleProviders,
    };
    const saved = await writePreferences(next);
    return NextResponse.json(
      { ok: true, preferences: saved },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    if (isStorageError(err)) {
      return NextResponse.json(
        { error: "Storage unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }
    console.error("[api/preferences] POST failed:", err);
    return NextResponse.json(
      { error: "Failed to save preferences" },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}
