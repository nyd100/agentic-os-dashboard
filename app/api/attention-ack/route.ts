import { NextRequest, NextResponse } from "next/server";
import {
  isAuthRequired,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth";
import { isStorageError, readAttentionAck, writeAttentionAck } from "@/lib/storage";
import type { AttentionAckState } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const MAX_ACK_BYTES = 64 * 1024;
const MAX_MAP_ENTRIES = 300;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function sanitizeStringMap(input: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  let count = 0;
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (count >= MAX_MAP_ENTRIES) break;
    if (FORBIDDEN_KEYS.has(key)) continue;
    if (typeof key !== "string" || key.length === 0 || key.length > 120) continue;
    if (typeof val !== "string" || val.length > 240) continue;
    out[key] = val;
    count++;
  }
  return out;
}

function mergeTimestampMaps(
  prev: Record<string, string>,
  next: Record<string, string>
): Record<string, string> {
  const merged: Record<string, string> = { ...prev };
  for (const [k, v] of Object.entries(next)) {
    if (!merged[k] || v >= merged[k]) {
      merged[k] = v;
    }
  }
  // Keep newest entries if over cap
  const entries = Object.entries(merged);
  if (entries.length <= MAX_MAP_ENTRIES) return merged;
  entries.sort((a, b) => (b[1] > a[1] ? 1 : -1));
  return Object.fromEntries(entries.slice(0, MAX_MAP_ENTRIES));
}

function mergeFleetMaps(
  prev: Record<string, string>,
  next: Record<string, string>
): Record<string, string> {
  const merged: Record<string, string> = { ...prev, ...next };
  const entries = Object.entries(merged);
  if (entries.length <= MAX_MAP_ENTRIES) return merged;
  return Object.fromEntries(entries.slice(-MAX_MAP_ENTRIES));
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = await verifySessionToken(token);

  if (isAuthRequired() && !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const ack = await readAttentionAck();
    return NextResponse.json(
      { ack },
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
    console.error("[api/attention-ack] GET failed:", err);
    return NextResponse.json(
      { error: "Failed to load attention state" },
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
  if (declaredLength > MAX_ACK_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: Partial<AttentionAckState>;
  try {
    const raw = await req.text();
    if (raw.length > MAX_ACK_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }
    body = JSON.parse(raw) as Partial<AttentionAckState>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  try {
    const prev = await readAttentionAck(true);
    const merged: AttentionAckState = {
      updatedAt: new Date().toISOString(),
      seen: mergeTimestampMaps(prev?.seen || {}, sanitizeStringMap(body.seen)),
      dismissed: mergeTimestampMaps(prev?.dismissed || {}, sanitizeStringMap(body.dismissed)),
      dismissedFleet: mergeFleetMaps(
        prev?.dismissedFleet || {},
        sanitizeStringMap(body.dismissedFleet)
      ),
    };
    const saved = await writeAttentionAck(merged);
    return NextResponse.json(
      { ok: true, ack: saved },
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
    console.error("[api/attention-ack] POST failed:", err);
    return NextResponse.json(
      { error: "Failed to save attention state" },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}
