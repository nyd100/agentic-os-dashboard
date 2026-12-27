import fs from "node:fs/promises";
import path from "node:path";
import { get, put } from "@vercel/blob";
import type {
  AttentionAckState,
  HistoryLakePayload,
  HistoryPoint,
  UsageSnapshot,
  UserPreferences,
} from "./types";

const BLOB_PATH = "agentic-os-snapshot.json";
const LOCAL_CACHE_PATH = path.join(process.cwd(), ".usage-cache.json");
const HISTORY_BLOB_PATH = "agentic-os-history.json";
const LOCAL_HISTORY_CACHE_PATH = path.join(process.cwd(), ".history-cache.json");
const ATTENTION_ACK_BLOB_PATH = "agentic-os-attention-ack.json";
const LOCAL_ACK_PATH = path.join(process.cwd(), ".attention-ack.json");
const PREFERENCES_BLOB_PATH = "agentic-os-preferences.json";
const LOCAL_PREFERENCES_PATH = path.join(process.cwd(), ".preferences.json");
const MAX_HISTORY_POINTS = 72; // 18 hours at 15-minute intervals
const MEM_CACHE_TTL_MS = 15_000; // 15s hot cache to drastically cut Blob reads
const HISTORY_MEM_CACHE_TTL_MS = 30_000;
const ACK_MEM_CACHE_TTL_MS = 15_000;
const PREFS_MEM_CACHE_TTL_MS = 15_000;

let memSnapshot: UsageSnapshot | null = null;
let memCachedAtMs = 0;
let memHistory: HistoryLakePayload | null = null;
let memHistoryCachedAtMs = 0;
let memAck: AttentionAckState | null = null;
let memAckCachedAtMs = 0;
let memPrefs: UserPreferences | null = null;
let memPrefsCachedAtMs = 0;

function hasBlobStorage(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export function buildHistoryPoint(snapshot: UsageSnapshot): HistoryPoint {
  const agy = snapshot.providers.antigravity;
  const agyGroups = agy?.groups || [];
  const geminiGroup = agyGroups.find((g) => /gemini/i.test(g.name || g.id));
  const thirdPartyGroup = agyGroups.find((g) => /claude|gpt|3p/i.test(g.name || g.id));

  return {
    t: snapshot.updatedAt,
    claude5h: snapshot.providers.claude?.fiveHour?.usedPercent ?? null,
    claude7d: snapshot.providers.claude?.weekly?.usedPercent ?? null,
    codex5h: snapshot.providers.codex?.fiveHour?.usedPercent ?? null,
    codex7d: snapshot.providers.codex?.weekly?.usedPercent ?? null,
    agyGemini5h: geminiGroup?.fiveHour?.usedPercent ?? null,
    agyGemini7d: geminiGroup?.weekly?.usedPercent ?? null,
    agy3p5h: thirdPartyGroup?.fiveHour?.usedPercent ?? null,
    agy3p7d: thirdPartyGroup?.weekly?.usedPercent ?? null,
    cursor5h: snapshot.providers.cursor?.fiveHour?.usedPercent ?? null,
    cursor7d: snapshot.providers.cursor?.weekly?.usedPercent ?? null,
    activeProcesses: snapshot.system?.processes?.length ?? 0,
    activeSessions: snapshot.analytics?.activeSessions ?? 0,
  };
}

export function mergeHistory(
  previous: UsageSnapshot | null,
  next: UsageSnapshot
): UsageSnapshot {
  const prevHistory = Array.isArray(previous?.history) ? previous.history : [];
  const nextPoint = buildHistoryPoint(next);
  const lastPoint = prevHistory[prevHistory.length - 1];

  const shouldAppend =
    !lastPoint ||
    Math.abs(new Date(nextPoint.t).getTime() - new Date(lastPoint.t).getTime()) >= 30_000;

  const history = shouldAppend
    ? [...prevHistory, nextPoint].slice(-MAX_HISTORY_POINTS)
    : [...prevHistory.slice(0, -1), nextPoint];

  return {
    ...next,
    history,
  };
}

export function invalidateSnapshotCache(): void {
  memSnapshot = null;
  memCachedAtMs = 0;
}

export async function readSnapshot(bypassCache = false): Promise<UsageSnapshot | null> {
  if (!bypassCache && memSnapshot && Date.now() - memCachedAtMs < MEM_CACHE_TTL_MS) {
    return memSnapshot;
  }

  if (hasBlobStorage()) {
    try {
      const result = await get(BLOB_PATH, {
        access: "private",
        useCache: false,
      });
      if (!result || result.statusCode !== 200 || !result.stream) return null;
      const text = await new Response(result.stream).text();
      const parsed = JSON.parse(text) as UsageSnapshot;
      memSnapshot = parsed;
      memCachedAtMs = Date.now();
      return parsed;
    } catch (err) {
      console.error("[storage] Blob read failed:", err);
      return null;
    }
  }

  try {
    const raw = await fs.readFile(LOCAL_CACHE_PATH, "utf8");
    const parsed = JSON.parse(raw) as UsageSnapshot;
    memSnapshot = parsed;
    memCachedAtMs = Date.now();
    return parsed;
  } catch {
    return null;
  }
}

export async function writeSnapshot(incoming: UsageSnapshot): Promise<UsageSnapshot> {
  const previous = await readSnapshot(true);
  const merged = mergeHistory(previous, incoming);
  const serialized = JSON.stringify(merged);

  if (hasBlobStorage()) {
    await put(BLOB_PATH, serialized, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    memSnapshot = merged;
    memCachedAtMs = Date.now();
    return merged;
  }

  await fs.writeFile(LOCAL_CACHE_PATH, JSON.stringify(merged, null, 2), "utf8");
  memSnapshot = merged;
  memCachedAtMs = Date.now();
  return merged;
}

export function invalidateHistoryCache(): void {
  memHistory = null;
  memHistoryCachedAtMs = 0;
}

export async function readHistoryLake(bypassCache = false): Promise<HistoryLakePayload | null> {
  if (!bypassCache && memHistory && Date.now() - memHistoryCachedAtMs < HISTORY_MEM_CACHE_TTL_MS) {
    return memHistory;
  }

  if (hasBlobStorage()) {
    try {
      const result = await get(HISTORY_BLOB_PATH, {
        access: "private",
        useCache: false,
      });
      if (!result || result.statusCode !== 200 || !result.stream) return null;
      const text = await new Response(result.stream).text();
      const parsed = JSON.parse(text) as HistoryLakePayload;
      memHistory = parsed;
      memHistoryCachedAtMs = Date.now();
      return parsed;
    } catch (err) {
      console.error("[storage] History Blob read failed:", err);
      return null;
    }
  }

  try {
    const raw = await fs.readFile(LOCAL_HISTORY_CACHE_PATH, "utf8");
    const parsed = JSON.parse(raw) as HistoryLakePayload;
    memHistory = parsed;
    memHistoryCachedAtMs = Date.now();
    return parsed;
  } catch {
    return null;
  }
}

export async function writeHistoryLake(incoming: HistoryLakePayload): Promise<HistoryLakePayload> {
  const serialized = JSON.stringify(incoming);

  if (hasBlobStorage()) {
    await put(HISTORY_BLOB_PATH, serialized, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    memHistory = incoming;
    memHistoryCachedAtMs = Date.now();
    return incoming;
  }

  await fs.writeFile(LOCAL_HISTORY_CACHE_PATH, serialized, "utf8");
  memHistory = incoming;
  memHistoryCachedAtMs = Date.now();
  return incoming;
}

export function invalidateAttentionAckCache(): void {
  memAck = null;
  memAckCachedAtMs = 0;
}

export async function readAttentionAck(bypassCache = false): Promise<AttentionAckState | null> {
  if (!bypassCache && memAck && Date.now() - memAckCachedAtMs < ACK_MEM_CACHE_TTL_MS) {
    return memAck;
  }

  if (hasBlobStorage()) {
    try {
      const result = await get(ATTENTION_ACK_BLOB_PATH, {
        access: "private",
        useCache: false,
      });
      if (!result || result.statusCode !== 200 || !result.stream) return null;
      const text = await new Response(result.stream).text();
      const parsed = JSON.parse(text) as AttentionAckState;
      memAck = parsed;
      memAckCachedAtMs = Date.now();
      return parsed;
    } catch (err) {
      console.error("[storage] AttentionAck Blob read failed:", err);
      return null;
    }
  }

  try {
    const raw = await fs.readFile(LOCAL_ACK_PATH, "utf8");
    const parsed = JSON.parse(raw) as AttentionAckState;
    memAck = parsed;
    memAckCachedAtMs = Date.now();
    return parsed;
  } catch {
    return null;
  }
}

export async function writeAttentionAck(incoming: AttentionAckState): Promise<AttentionAckState> {
  const serialized = JSON.stringify(incoming);

  if (hasBlobStorage()) {
    await put(ATTENTION_ACK_BLOB_PATH, serialized, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    memAck = incoming;
    memAckCachedAtMs = Date.now();
    return incoming;
  }

  await fs.writeFile(LOCAL_ACK_PATH, serialized, "utf8");
  memAck = incoming;
  memAckCachedAtMs = Date.now();
  return incoming;
}

export function invalidatePreferencesCache(): void {
  memPrefs = null;
  memPrefsCachedAtMs = 0;
}

export async function readPreferences(bypassCache = false): Promise<UserPreferences | null> {
  if (!bypassCache && memPrefs && Date.now() - memPrefsCachedAtMs < PREFS_MEM_CACHE_TTL_MS) {
    return memPrefs;
  }

  if (hasBlobStorage()) {
    try {
      const result = await get(PREFERENCES_BLOB_PATH, {
        access: "private",
        useCache: false,
      });
      if (!result || result.statusCode !== 200 || !result.stream) return null;
      const text = await new Response(result.stream).text();
      const parsed = JSON.parse(text) as UserPreferences;
      memPrefs = parsed;
      memPrefsCachedAtMs = Date.now();
      return parsed;
    } catch (err) {
      console.error("[storage] Preferences Blob read failed:", err);
      return null;
    }
  }

  try {
    const raw = await fs.readFile(LOCAL_PREFERENCES_PATH, "utf8");
    const parsed = JSON.parse(raw) as UserPreferences;
    memPrefs = parsed;
    memPrefsCachedAtMs = Date.now();
    return parsed;
  } catch {
    return null;
  }
}

export async function writePreferences(incoming: UserPreferences): Promise<UserPreferences> {
  const serialized = JSON.stringify(incoming);

  if (hasBlobStorage()) {
    await put(PREFERENCES_BLOB_PATH, serialized, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    memPrefs = incoming;
    memPrefsCachedAtMs = Date.now();
    return incoming;
  }

  await fs.writeFile(LOCAL_PREFERENCES_PATH, serialized, "utf8");
  memPrefs = incoming;
  memPrefsCachedAtMs = Date.now();
  return incoming;
}
