import fs from "node:fs/promises";
import path from "node:path";
import { Redis } from "@upstash/redis";
import type {
  AttentionAckState,
  HistoryLakePayload,
  HistoryPoint,
  UsageSnapshot,
  UserPreferences,
} from "./types";

const SNAPSHOT_KEY = "agentic-os:snapshot";
const SNAPSHOT_UPDATED_AT_KEY = "agentic-os:snapshot:updatedAt";
const HISTORY_KEY = "agentic-os:history";
const HISTORY_UPDATED_AT_KEY = "agentic-os:history:updatedAt";
const ACK_KEY = "agentic-os:attention-ack";
const ACK_UPDATED_AT_KEY = "agentic-os:attention-ack:updatedAt";
const PREFS_KEY = "agentic-os:preferences";
const PREFS_UPDATED_AT_KEY = "agentic-os:preferences:updatedAt";

const LOCAL_CACHE_PATH = path.join(process.cwd(), ".usage-cache.json");
const LOCAL_HISTORY_CACHE_PATH = path.join(process.cwd(), ".history-cache.json");
const LOCAL_ACK_PATH = path.join(process.cwd(), ".attention-ack.json");
const LOCAL_PREFERENCES_PATH = path.join(process.cwd(), ".preferences.json");

const MAX_HISTORY_POINTS = 72; // 18 hours at 15-minute intervals
const MEM_CACHE_TTL_MS = 15_000;
const HISTORY_MEM_CACHE_TTL_MS = 30_000;
const ACK_MEM_CACHE_TTL_MS = 15_000;
const PREFS_MEM_CACHE_TTL_MS = 15_000;

export class StorageError extends Error {
  readonly code = "STORAGE_UNAVAILABLE";
  constructor(message = "Storage unavailable", options?: { cause?: unknown }) {
    super(message, options);
    this.name = "StorageError";
  }
}

export function isStorageError(err: unknown): err is StorageError {
  return (
    err instanceof StorageError ||
    (typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: unknown }).code === "STORAGE_UNAVAILABLE")
  );
}

let cachedRedis: { url: string; token: string; client: Redis } | null = null;

function resolveRedisClient(): Redis | null {
  const url = (
    process.env.KV_REST_API_URL ||
    process.env.UPSTASH_REDIS_REST_URL ||
    ""
  ).trim();
  const token = (
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    ""
  ).trim();

  if (Boolean(url) !== Boolean(token)) {
    throw new StorageError("Storage unavailable");
  }

  if (!url || !token) {
    // On Vercel we must NEVER silently fall back to the ephemeral local filesystem.
    if (process.env.VERCEL === "1") {
      throw new StorageError("Storage unavailable");
    }
    return null;
  }

  if (cachedRedis && cachedRedis.url === url && cachedRedis.token === token) {
    return cachedRedis.client;
  }

  const client = new Redis({ url, token, retry: false });
  cachedRedis = { url, token, client };
  return client;
}

function logStorageError(op: string, err: unknown): void {
  // Never log URLs, tokens, headers, or request payloads.
  const msg = err instanceof Error ? err.name || "Error" : "UnknownError";
  console.error(`[storage] ${op} failed (${msg})`);
}

function parseJsonValue<T>(raw: unknown, op: string): T | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as T;
    } catch (err) {
      logStorageError(`${op} parse`, err);
      throw new StorageError("Storage unavailable", { cause: err });
    }
  }
  if (typeof raw === "object") {
    return raw as T;
  }
  throw new StorageError("Storage unavailable");
}

function normalizeTimestamp(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

async function readLocalFile<T>(filePath: string, op: string): Promise<T | null> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch (err) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: unknown }).code === "ENOENT"
    ) {
      return null;
    }
    logStorageError(op, err);
    throw new StorageError("Storage unavailable", { cause: err });
  }
}

async function writeLocalFile(filePath: string, content: string, op: string): Promise<void> {
  try {
    await fs.writeFile(filePath, content, "utf8");
  } catch (err) {
    logStorageError(op, err);
    throw new StorageError("Storage unavailable", { cause: err });
  }
}

let memSnapshot: UsageSnapshot | null = null;
let memCachedAtMs = 0;
let memHistory: HistoryLakePayload | null = null;
let memHistoryCachedAtMs = 0;
let memAck: AttentionAckState | null = null;
let memAckCachedAtMs = 0;
let memPrefs: UserPreferences | null = null;
let memPrefsCachedAtMs = 0;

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

export async function readSnapshotUpdatedAt(bypassCache = false): Promise<string | null> {
  if (!bypassCache && memSnapshot && Date.now() - memCachedAtMs < MEM_CACHE_TTL_MS) {
    return memSnapshot.updatedAt || null;
  }

  const redis = resolveRedisClient();
  if (redis) {
    try {
      const val = await redis.get<unknown>(SNAPSHOT_UPDATED_AT_KEY);
      return normalizeTimestamp(val);
    } catch (err) {
      logStorageError("snapshot updatedAt read", err);
      throw new StorageError("Storage unavailable", { cause: err });
    }
  }

  const local = await readLocalFile<UsageSnapshot>(LOCAL_CACHE_PATH, "local snapshot updatedAt read");
  return local?.updatedAt || null;
}

export async function readSnapshot(bypassCache = false): Promise<UsageSnapshot | null> {
  if (!bypassCache && memSnapshot && Date.now() - memCachedAtMs < MEM_CACHE_TTL_MS) {
    return memSnapshot;
  }

  const redis = resolveRedisClient();
  if (redis) {
    try {
      const raw = await redis.get<unknown>(SNAPSHOT_KEY);
      const parsed = parseJsonValue<UsageSnapshot>(raw, "snapshot read");
      memSnapshot = parsed;
      memCachedAtMs = Date.now();
      return parsed;
    } catch (err) {
      if (isStorageError(err)) throw err;
      logStorageError("snapshot read", err);
      throw new StorageError("Storage unavailable", { cause: err });
    }
  }

  const parsed = await readLocalFile<UsageSnapshot>(LOCAL_CACHE_PATH, "local snapshot read");
  memSnapshot = parsed;
  memCachedAtMs = Date.now();
  return parsed;
}

export async function writeSnapshot(incoming: UsageSnapshot): Promise<UsageSnapshot> {
  // Always read previous state first; if storage fails, abort without overwriting saved data.
  const previous = await readSnapshot(true);
  const merged = mergeHistory(previous, incoming);
  const serialized = JSON.stringify(merged);

  const redis = resolveRedisClient();
  if (redis) {
    try {
      const pipeline = redis.pipeline();
      pipeline.set(SNAPSHOT_KEY, serialized);
      pipeline.set(SNAPSHOT_UPDATED_AT_KEY, merged.updatedAt);
      await pipeline.exec();
      memSnapshot = merged;
      memCachedAtMs = Date.now();
      return merged;
    } catch (err) {
      logStorageError("snapshot write", err);
      throw new StorageError("Storage unavailable", { cause: err });
    }
  }

  await writeLocalFile(LOCAL_CACHE_PATH, JSON.stringify(merged, null, 2), "local snapshot write");
  memSnapshot = merged;
  memCachedAtMs = Date.now();
  return merged;
}

export function invalidateHistoryCache(): void {
  memHistory = null;
  memHistoryCachedAtMs = 0;
}

export async function readHistoryUpdatedAt(bypassCache = false): Promise<string | null> {
  if (!bypassCache && memHistory && Date.now() - memHistoryCachedAtMs < HISTORY_MEM_CACHE_TTL_MS) {
    return memHistory.updatedAt || null;
  }

  const redis = resolveRedisClient();
  if (redis) {
    try {
      const val = await redis.get<unknown>(HISTORY_UPDATED_AT_KEY);
      return normalizeTimestamp(val);
    } catch (err) {
      logStorageError("history updatedAt read", err);
      throw new StorageError("Storage unavailable", { cause: err });
    }
  }

  const local = await readLocalFile<HistoryLakePayload>(
    LOCAL_HISTORY_CACHE_PATH,
    "local history updatedAt read"
  );
  return local?.updatedAt || null;
}

export async function readHistoryLake(bypassCache = false): Promise<HistoryLakePayload | null> {
  if (!bypassCache && memHistory && Date.now() - memHistoryCachedAtMs < HISTORY_MEM_CACHE_TTL_MS) {
    return memHistory;
  }

  const redis = resolveRedisClient();
  if (redis) {
    try {
      const raw = await redis.get<unknown>(HISTORY_KEY);
      const parsed = parseJsonValue<HistoryLakePayload>(raw, "history read");
      memHistory = parsed;
      memHistoryCachedAtMs = Date.now();
      return parsed;
    } catch (err) {
      if (isStorageError(err)) throw err;
      logStorageError("history read", err);
      throw new StorageError("Storage unavailable", { cause: err });
    }
  }

  const parsed = await readLocalFile<HistoryLakePayload>(
    LOCAL_HISTORY_CACHE_PATH,
    "local history read"
  );
  memHistory = parsed;
  memHistoryCachedAtMs = Date.now();
  return parsed;
}

export async function writeHistoryLake(incoming: HistoryLakePayload): Promise<HistoryLakePayload> {
  const serialized = JSON.stringify(incoming);

  const redis = resolveRedisClient();
  if (redis) {
    try {
      const pipeline = redis.pipeline();
      pipeline.set(HISTORY_KEY, serialized);
      pipeline.set(HISTORY_UPDATED_AT_KEY, incoming.updatedAt);
      await pipeline.exec();
      memHistory = incoming;
      memHistoryCachedAtMs = Date.now();
      return incoming;
    } catch (err) {
      logStorageError("history write", err);
      throw new StorageError("Storage unavailable", { cause: err });
    }
  }

  await writeLocalFile(LOCAL_HISTORY_CACHE_PATH, serialized, "local history write");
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

  const redis = resolveRedisClient();
  if (redis) {
    try {
      const raw = await redis.get<unknown>(ACK_KEY);
      const parsed = parseJsonValue<AttentionAckState>(raw, "attention-ack read");
      memAck = parsed;
      memAckCachedAtMs = Date.now();
      return parsed;
    } catch (err) {
      if (isStorageError(err)) throw err;
      logStorageError("attention-ack read", err);
      throw new StorageError("Storage unavailable", { cause: err });
    }
  }

  const parsed = await readLocalFile<AttentionAckState>(LOCAL_ACK_PATH, "local attention-ack read");
  memAck = parsed;
  memAckCachedAtMs = Date.now();
  return parsed;
}

export async function writeAttentionAck(incoming: AttentionAckState): Promise<AttentionAckState> {
  const serialized = JSON.stringify(incoming);

  const redis = resolveRedisClient();
  if (redis) {
    try {
      const pipeline = redis.pipeline();
      pipeline.set(ACK_KEY, serialized);
      pipeline.set(ACK_UPDATED_AT_KEY, incoming.updatedAt);
      await pipeline.exec();
      memAck = incoming;
      memAckCachedAtMs = Date.now();
      return incoming;
    } catch (err) {
      logStorageError("attention-ack write", err);
      throw new StorageError("Storage unavailable", { cause: err });
    }
  }

  await writeLocalFile(LOCAL_ACK_PATH, serialized, "local attention-ack write");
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

  const redis = resolveRedisClient();
  if (redis) {
    try {
      const raw = await redis.get<unknown>(PREFS_KEY);
      const parsed = parseJsonValue<UserPreferences>(raw, "preferences read");
      memPrefs = parsed;
      memPrefsCachedAtMs = Date.now();
      return parsed;
    } catch (err) {
      if (isStorageError(err)) throw err;
      logStorageError("preferences read", err);
      throw new StorageError("Storage unavailable", { cause: err });
    }
  }

  const parsed = await readLocalFile<UserPreferences>(
    LOCAL_PREFERENCES_PATH,
    "local preferences read"
  );
  memPrefs = parsed;
  memPrefsCachedAtMs = Date.now();
  return parsed;
}

export async function writePreferences(incoming: UserPreferences): Promise<UserPreferences> {
  const serialized = JSON.stringify(incoming);

  const redis = resolveRedisClient();
  if (redis) {
    try {
      const pipeline = redis.pipeline();
      pipeline.set(PREFS_KEY, serialized);
      pipeline.set(PREFS_UPDATED_AT_KEY, incoming.updatedAt);
      await pipeline.exec();
      memPrefs = incoming;
      memPrefsCachedAtMs = Date.now();
      return incoming;
    } catch (err) {
      logStorageError("preferences write", err);
      throw new StorageError("Storage unavailable", { cause: err });
    }
  }

  await writeLocalFile(LOCAL_PREFERENCES_PATH, serialized, "local preferences write");
  memPrefs = incoming;
  memPrefsCachedAtMs = Date.now();
  return incoming;
}

export async function readWidgetMetaUpdatedAt(
  bypassCache = false
): Promise<{ snapshot: string | null; ack: string | null; prefs: string | null }> {
  const now = Date.now();
  if (
    !bypassCache &&
    memSnapshot &&
    now - memCachedAtMs < MEM_CACHE_TTL_MS &&
    now - memAckCachedAtMs < ACK_MEM_CACHE_TTL_MS &&
    now - memPrefsCachedAtMs < PREFS_MEM_CACHE_TTL_MS
  ) {
    return {
      snapshot: memSnapshot.updatedAt || null,
      ack: memAck?.updatedAt || null,
      prefs: memPrefs?.updatedAt || null,
    };
  }

  const redis = resolveRedisClient();
  if (redis) {
    try {
      const vals = await redis.mget<unknown[]>(
        SNAPSHOT_UPDATED_AT_KEY,
        ACK_UPDATED_AT_KEY,
        PREFS_UPDATED_AT_KEY
      );
      return {
        snapshot: normalizeTimestamp(vals?.[0]),
        ack: normalizeTimestamp(vals?.[1]),
        prefs: normalizeTimestamp(vals?.[2]),
      };
    } catch (err) {
      logStorageError("widget meta read", err);
      throw new StorageError("Storage unavailable", { cause: err });
    }
  }

  const [s, a, p] = await Promise.all([
    readLocalFile<UsageSnapshot>(LOCAL_CACHE_PATH, "local snapshot updatedAt read"),
    readLocalFile<AttentionAckState>(LOCAL_ACK_PATH, "local ack updatedAt read"),
    readLocalFile<UserPreferences>(LOCAL_PREFERENCES_PATH, "local prefs updatedAt read"),
  ]);
  return {
    snapshot: s?.updatedAt || null,
    ack: a?.updatedAt || null,
    prefs: p?.updatedAt || null,
  };
}
