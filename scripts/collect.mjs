import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { discoverAvailableModels } from "./discover-models.mjs";
import { readSpawnTreesFromHistoryDb } from "./index-history.mjs";
import { getLedgerSummary } from "./ledger.mjs";
import { listRecentMissions } from "./orchestrator.mjs";

const execFileAsync = promisify(execFile);

// ---------------------------------------------------------------------------
// Utility Helpers
// ---------------------------------------------------------------------------
function clampPercent(n) {
  if (typeof n !== "number" || Number.isNaN(n)) return 0;
  return Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;
}

function makeBucketFromUsed(usedPercent, resetsAt, windowLabel, description = null) {
  const used = clampPercent(Number(usedPercent));
  const remaining = clampPercent(100 - used);
  return {
    usedPercent: used,
    remainingPercent: remaining,
    resetsAt: resetsAt || null,
    windowLabel,
    description,
  };
}

function makeBucketFromRemainingFraction(
  remainingFraction,
  resetsAt,
  windowLabel,
  description = null
) {
  const remaining = clampPercent(Number(remainingFraction) * 100);
  const used = clampPercent(100 - remaining);
  return {
    usedPercent: used,
    remainingPercent: remaining,
    resetsAt: resetsAt || null,
    windowLabel,
    description,
  };
}

function sanitizeText(text, maxLen = 140) {
  if (typeof text !== "string") return "";
  // Strip any accidental bearer tokens, JWTs, OAuth tokens, private keys, or API key patterns before cloud sync
  const cleaned = text
    .replace(
      /(-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----|sk-ant-[a-zA-Z0-9_-]{16,}|sk-[a-zA-Z0-9_-]{16,}|gh[pousr]_[a-zA-Z0-9]{16,}|AIza[0-9A-Za-z_-]{20,}|ya29\.[0-9A-Za-z_-]{20,}|GOCSPX-[0-9A-Za-z_-]{10,}|vercel_blob_rw_[0-9A-Za-z_]{10,}|eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}|Bearer\s+[A-Za-z0-9._-]{16,})/g,
      "[REDACTED]"
    )
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return cleaned.slice(0, maxLen - 1) + "…";
}

function extractProjectName(rawPathOrFolder) {
  if (!rawPathOrFolder) return "workspace";
  // Handle Claude encoded project folder like "C--dev-projects-my-app"
  if (/^[A-Za-z]--/.test(rawPathOrFolder)) {
    const parts = rawPathOrFolder.slice(3).split("-").filter(Boolean);
    return parts.slice(-2).join("-") || rawPathOrFolder;
  }
  const normalized = rawPathOrFolder.replace(/\\/g, "/").replace(/\/+$/, "");
  const segments = normalized.split("/").filter(Boolean);
  return segments[segments.length - 1] || "workspace";
}

function estimateCostUsd(model, tokens) {
  const m = (model || "").toLowerCase();
  // Approximate USD per 1M tokens (input, output, cacheRead, cacheWrite)
  let inRate = 3.0;
  let outRate = 15.0;
  let cacheReadRate = 0.3;
  let cacheWriteRate = 3.75;

  if (m.includes("opus")) {
    inRate = 15.0;
    outRate = 75.0;
    cacheReadRate = 1.5;
    cacheWriteRate = 18.75;
  } else if (m.includes("haiku")) {
    inRate = 0.8;
    outRate = 4.0;
    cacheReadRate = 0.08;
    cacheWriteRate = 1.0;
  } else if (m.includes("sonnet")) {
    inRate = 3.0;
    outRate = 15.0;
    cacheReadRate = 0.3;
    cacheWriteRate = 3.75;
  } else if (m.includes("codex") || m.includes("gpt-5") || m.includes("o3") || m.includes("o4")) {
    inRate = 2.0;
    outRate = 8.0;
    cacheReadRate = 0.5;
    cacheWriteRate = 2.0;
  } else if (m.includes("gemini") || m.includes("neon") || m.includes("carbon")) {
    inRate = 1.25;
    outRate = 10.0;
    cacheReadRate = 0.31;
    cacheWriteRate = 1.25;
  }

  // Include reasoning tokens in output cost (Claude Code Monitor 2.4.6 methodology)
  const effectiveOutput = (tokens.output || 0) + (tokens.reasoning || 0);
  const cost =
    ((tokens.input || 0) * inRate +
      effectiveOutput * outRate +
      (tokens.cacheRead || 0) * cacheReadRate +
      (tokens.cacheWrite || 0) * cacheWriteRate) /
    1_000_000;
  return Math.round(cost * 10000) / 10000;
}

function findFileRecursive(dir, targetNames, maxDepth = 4, depth = 0) {
  if (depth > maxDepth || !fs.existsSync(dir)) return null;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const entry of entries) {
    if (entry.isFile() && targetNames.includes(entry.name.toLowerCase())) {
      return path.join(dir, entry.name);
    }
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const found = findFileRecursive(
        path.join(dir, entry.name),
        targetNames,
        maxDepth,
        depth + 1
      );
      if (found) return found;
    }
  }
  return null;
}

function resolveCommandOnWindows(names, extraDirs = []) {
  const pathDirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  for (const dir of [...extraDirs, ...pathDirs]) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function classifyLane(lastActivityMs, hadRecentError, isProcessAlive) {
  const ageMin = (Date.now() - lastActivityMs) / 60_000;
  if (hadRecentError && ageMin < 30) return "needs_attention";
  if (ageMin <= 3.5) return "active";
  if (ageMin <= 25 && isProcessAlive) return "waiting";
  if (ageMin <= 15) return "waiting";
  return "completed";
}

// Incremental JSONL session parse cache (skips re-reading unchanged session files)
const SESSION_CACHE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  ".session-parse-cache.json"
);

function readSessionCache() {
  try {
    if (!fs.existsSync(SESSION_CACHE_PATH)) return {};
    const parsed = JSON.parse(fs.readFileSync(SESSION_CACHE_PATH, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeSessionCache(cache) {
  try {
    const entries = Object.entries(cache || {})
      .sort((a, b) => (b[1]?.mtimeMs || 0) - (a[1]?.mtimeMs || 0))
      .slice(0, 500);
    fs.writeFileSync(SESSION_CACHE_PATH, JSON.stringify(Object.fromEntries(entries)), "utf8");
  } catch {}
}

function trimTimelineForPayload(timeline, lane, lastActivityMs) {
  if (!Array.isArray(timeline)) return [];
  const ageHours = (Date.now() - lastActivityMs) / 3_600_000;
  if (lane === "completed" && ageHours > 24) return timeline.slice(-3);
  return timeline.slice(-10);
}

// ---------------------------------------------------------------------------
// 1. QUOTA COLLECTORS
// ---------------------------------------------------------------------------
const CLAUDE_CACHE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  ".claude-quota-cache.json"
);
const CLAUDE_MIN_FETCH_INTERVAL_MS = 14 * 60_000; // Synced on a 15-minute schedule to avoid Anthropic 429

function readClaudeCache() {
  try {
    if (!fs.existsSync(CLAUDE_CACHE_PATH)) return null;
    return JSON.parse(fs.readFileSync(CLAUDE_CACHE_PATH, "utf8"));
  } catch {
    return null;
  }
}

function writeClaudeCache(obj) {
  try {
    fs.writeFileSync(CLAUDE_CACHE_PATH, JSON.stringify(obj, null, 2), "utf8");
  } catch {
    // non-fatal
  }
}

function locateClaudeExe() {
  const localAppData = process.env.LOCALAPPDATA || "";
  const direct = resolveCommandOnWindows(
    ["claude.exe", "claude.cmd", "claude"],
    [
      path.join(localAppData, "Microsoft", "WinGet", "Links"),
      path.join(os.homedir(), ".local", "bin"),
      path.join(process.env.APPDATA || "", "npm"),
    ]
  );
  if (direct) return direct;

  const wingetPkgs = path.join(localAppData, "Microsoft", "WinGet", "Packages");
  if (fs.existsSync(wingetPkgs)) {
    try {
      for (const entry of fs.readdirSync(wingetPkgs, { withFileTypes: true })) {
        if (entry.isDirectory() && /claude/i.test(entry.name)) {
          const candidate = path.join(wingetPkgs, entry.name, "claude.exe");
          if (fs.existsSync(candidate)) return candidate;
        }
      }
    } catch {
      // ignore
    }
  }
  return null;
}

async function runClaudeCmd(claudeBin, args, timeout) {
  const isCmd = process.platform === "win32" && claudeBin.toLowerCase().endsWith(".cmd");
  if (isCmd) {
    await execFileAsync("cmd.exe", ["/d", "/c", claudeBin, ...args], {
      timeout,
      windowsHide: true,
    });
  } else {
    await execFileAsync(claudeBin, args, {
      timeout,
      windowsHide: true,
    });
  }
}

async function refreshClaudeOAuthToken(credPath, prevToken = "") {
  const claudeBin = locateClaudeExe();
  if (!claudeBin) return null;

  // In Claude Code 2.1.x, `claude doctor` refreshes an expired 8h OAuth accessToken
  // using the 30-day refreshToken without consuming any inference quota (`claude auth status`
  // only inspects local metadata). Fall back to `claude auth status` if needed.
  const attempts = [
    { args: ["doctor"], timeout: 20000 },
    { args: ["auth", "status"], timeout: 15000 },
  ];

  for (const attempt of attempts) {
    try {
      await runClaudeCmd(claudeBin, attempt.args, attempt.timeout);
    } catch {
      // continue to re-read or try fallback
    }
    try {
      const refreshed = JSON.parse(fs.readFileSync(credPath, "utf8"));
      const oauth = refreshed.claudeAiOauth || refreshed.oauth || {};
      const token = typeof oauth.accessToken === "string" ? oauth.accessToken.trim() : "";
      const freshExpiry =
        typeof oauth.expiresAt === "number" && oauth.expiresAt > Date.now() + 5 * 60_000;
      if (token && ((prevToken && token !== prevToken) || freshExpiry)) {
        return { oauth, accessToken: token };
      }
    } catch {
      // ignore unreadable file and try next attempt
    }
  }
  return null;
}

export async function collectClaudeQuota() {
  const now = new Date().toISOString();
  const nowMs = Date.now();
  const claudeDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
  const credPath = path.join(claudeDir, ".credentials.json");

  if (!fs.existsSync(credPath)) {
    return {
      provider: "claude",
      name: "Claude Code",
      status: "signed_out",
      plan: null,
      error: null,
      hint: "הרץ claude auth login בטרמינל כדי לחבר את חשבון Claude Code",
      fiveHour: null,
      weekly: null,
      breakdowns: [],
      fetchedAt: now,
    };
  }

  let creds;
  try {
    creds = JSON.parse(fs.readFileSync(credPath, "utf8"));
  } catch (err) {
    return {
      provider: "claude",
      name: "Claude Code",
      status: "error",
      plan: null,
      error: `Failed to parse credentials: ${err.message}`,
      hint: null,
      fiveHour: null,
      weekly: null,
      breakdowns: [],
      fetchedAt: now,
    };
  }

  let oauth = creds.claudeAiOauth || creds.oauth || {};
  let accessToken = typeof oauth.accessToken === "string" ? oauth.accessToken.trim() : "";
  const plan = oauth.subscriptionType || oauth.rateLimitTier || null;

  // If the 8-hour OAuth accessToken is expired (or within 15 min of expiring), refresh it via `claude doctor`
  if (accessToken && typeof oauth.expiresAt === "number" && nowMs >= oauth.expiresAt - 15 * 60_000) {
    const refreshed = await refreshClaudeOAuthToken(credPath, accessToken);
    if (refreshed) {
      oauth = refreshed.oauth;
      accessToken = refreshed.accessToken;
    }
  }

  if (!accessToken) {
    return {
      provider: "claude",
      name: "Claude Code",
      status: "signed_out",
      plan,
      error: null,
      hint: "Claude Code מנותק כרגע. הרץ `claude auth login` בטרמינל ומגבלות ה-5 שעות והשבועית יופיעו אוטומטית (היסטוריית הסשנים עדיין מנוטרת!).",
      fiveHour: null,
      weekly: null,
      breakdowns: [],
      fetchedAt: now,
    };
  }

  // Respect local throttle & 429 backoff so Anthropic doesn't rate-limit our 5-minute sync loop
  const cached = readClaudeCache();
  if (cached?.snapshot?.status === "ok") {
    const withinInterval =
      typeof cached.fetchedAtMs === "number" &&
      nowMs - cached.fetchedAtMs < CLAUDE_MIN_FETCH_INTERVAL_MS;
    const withinBackoff =
      typeof cached.rateLimitedUntilMs === "number" && nowMs < cached.rateLimitedUntilMs;
    if (withinInterval || withinBackoff) {
      return cached.snapshot;
    }
  }

  try {
    const fetchUsage = (tok) =>
      fetch("https://api.anthropic.com/api/oauth/usage", {
        method: "GET",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${tok}`,
          "anthropic-beta": "oauth-2025-04-20",
          "User-Agent": "claude-code/2.1",
        },
        signal: AbortSignal.timeout(15000),
      });

    let res = await fetchUsage(accessToken);

    // Reactive retry: if Anthropic rejected the token with 401/403, refresh once via `claude doctor` and retry
    if (res.status === 401 || res.status === 403) {
      const refreshed = await refreshClaudeOAuthToken(credPath, accessToken);
      if (refreshed && refreshed.accessToken !== accessToken) {
        accessToken = refreshed.accessToken;
        res = await fetchUsage(accessToken);
      }
    }

    if (res.status === 401 || res.status === 403) {
      return {
        provider: "claude",
        name: "Claude Code",
        status: "signed_out",
        plan,
        error: `טוקן OAuth פג תוקף (HTTP ${res.status})`,
        hint: "פתח סשן של `claude` או הרץ `claude auth login` כדי לרענן את החיבור.",
        fiveHour: null,
        weekly: null,
        breakdowns: [],
        fetchedAt: now,
      };
    }

    if (res.status === 429) {
      const retryAfterSec = Number(res.headers.get("retry-after") || "0");
      const backoffMs = Math.min(
        30 * 60_000,
        Math.max(15 * 60_000, Number.isFinite(retryAfterSec) ? retryAfterSec * 1000 : 0)
      );
      writeClaudeCache({
        ...(cached || {}),
        rateLimitedUntilMs: nowMs + backoffMs,
      });
      if (cached?.snapshot?.status === "ok") {
        return cached.snapshot;
      }
      return {
        provider: "claude",
        name: "Claude Code",
        status: "error",
        plan,
        error: "הגבלת קצב זמנית מ-Anthropic (HTTP 429)",
        hint: "המערכת ממתינה אוטומטית ותנסה שוב בעוד כ-15 דקות (הסנכרון הורד לכל 12 דקות כדי למנוע חסימות).",
        fiveHour: null,
        weekly: null,
        breakdowns: [],
        fetchedAt: now,
      };
    }

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (cached?.snapshot?.status === "ok") {
        return cached.snapshot;
      }
      return {
        provider: "claude",
        name: "Claude Code",
        status: "error",
        plan,
        error: `HTTP ${res.status}: ${body.slice(0, 140)}`,
        hint: null,
        fiveHour: null,
        weekly: null,
        breakdowns: [],
        fetchedAt: now,
      };
    }

    const data = await res.json();
    const fiveHour = data.five_hour
      ? makeBucketFromUsed(data.five_hour.utilization ?? 0, data.five_hour.resets_at, "5 שעות")
      : null;
    const weekly = data.seven_day
      ? makeBucketFromUsed(data.seven_day.utilization ?? 0, data.seven_day.resets_at, "שבועי")
      : null;

    const breakdowns = [];
    for (const [key, val] of Object.entries(data)) {
      if (
        val &&
        typeof val === "object" &&
        "utilization" in val &&
        key !== "five_hour" &&
        key !== "seven_day" &&
        key !== "extra_usage"
      ) {
        const used = clampPercent(Number(val.utilization ?? 0));
        breakdowns.push({
          id: key,
          label: key
            .replace(/^seven_day_/, "שבועי · ")
            .replace(/^five_hour_/, "5 שעות · ")
            .replace(/_/g, " ")
            .replace(/\b[a-z]/g, (c) => c.toUpperCase()),
          usedPercent: used,
          remainingPercent: clampPercent(100 - used),
          resetsAt: val.resets_at || null,
        });
      }
    }

    const extraUsage = data.extra_usage
      ? {
          isEnabled: Boolean(data.extra_usage.is_enabled),
          monthlyLimit: data.extra_usage.monthly_limit ?? null,
          usedCredits: data.extra_usage.used_credits ?? null,
          utilization: data.extra_usage.utilization ?? null,
        }
      : null;

    const spendBalance =
      typeof data.spend?.balance === "number"
        ? data.spend.balance
        : typeof data.spend?.balance?.amount_minor === "number"
          ? data.spend.balance.amount_minor / Math.pow(10, data.spend.balance.exponent ?? 2)
          : null;
    const promoVal =
      typeof data.promo_credits === "number"
        ? data.promo_credits
        : typeof data.promo_credits?.amount_minor === "number"
          ? data.promo_credits.amount_minor / Math.pow(10, data.promo_credits.exponent ?? 2)
          : null;
    const usedExtra =
      typeof data.extra_usage?.used_credits === "number" ? data.extra_usage.used_credits : null;
    const limitExtra =
      typeof data.extra_usage?.monthly_limit === "number" ? data.extra_usage.monthly_limit : null;

    let claudeCreditsAvailable = spendBalance ?? promoVal ?? 0;
    let claudeCreditsLabel = "0 (לא מופעל)";
    if (data.extra_usage?.is_enabled) {
      if (limitExtra !== null && usedExtra !== null) {
        const rem = Math.max(0, Math.round((limitExtra - usedExtra) * 100) / 100);
        claudeCreditsAvailable = rem;
        claudeCreditsLabel = `נותרו ${rem} מתוך ${limitExtra}`;
      } else if (spendBalance !== null) {
        claudeCreditsLabel = `$${spendBalance.toFixed(2)}`;
      } else {
        claudeCreditsLabel = "מופעל";
      }
    } else if (promoVal && promoVal > 0) {
      claudeCreditsLabel = `$${promoVal.toFixed(2)} (פרומו)`;
    }

    const claudePurchaseUrl =
      typeof data.usage_credits_settings_path === "string" &&
      data.usage_credits_settings_path.startsWith("/")
        ? `https://claude.ai${data.usage_credits_settings_path}`
        : "https://claude.ai/settings/usage";

    const okSnapshot = {
      provider: "claude",
      name: "Claude Code",
      status: "ok",
      plan,
      error: null,
      hint: null,
      fiveHour,
      weekly,
      breakdowns,
      extraUsage,
      creditsInfo: {
        available: claudeCreditsAvailable,
        unit: "USD",
        enabled: Boolean(data.extra_usage?.is_enabled || (promoVal && promoVal > 0)),
        label: claudeCreditsLabel,
      },
      fetchedAt: now,
    };
    writeClaudeCache({
      snapshot: okSnapshot,
      fetchedAtMs: nowMs,
      rateLimitedUntilMs: 0,
    });
    return okSnapshot;
  } catch (err) {
    if (cached?.snapshot?.status === "ok") {
      return cached.snapshot;
    }
    return {
      provider: "claude",
      name: "Claude Code",
      status: "error",
      plan,
      error: err.message,
      hint: null,
      fiveHour: null,
      weekly: null,
      breakdowns: [],
      fetchedAt: now,
    };
  }
}

const CODEX_CACHE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  ".codex-quota-cache.json"
);
const CODEX_CACHE_MAX_STALE_MS = 2 * 60 * 60 * 1000; // 2 hours fallback for transient RPC timeouts

function readCodexCache() {
  try {
    if (!fs.existsSync(CODEX_CACHE_PATH)) return null;
    return JSON.parse(fs.readFileSync(CODEX_CACHE_PATH, "utf8"));
  } catch {
    return null;
  }
}

function writeCodexCache(data) {
  try {
    fs.writeFileSync(CODEX_CACHE_PATH, JSON.stringify(data), "utf8");
  } catch {
    // non-fatal
  }
}

function locateCodexNativeExe() {
  const appData = process.env.APPDATA || "";
  const nativePath = path.join(
    appData,
    "npm",
    "node_modules",
    "@openai",
    "codex",
    "node_modules",
    "@openai",
    "codex-win32-x64",
    "vendor",
    "x86_64-pc-windows-msvc",
    "bin",
    "codex.exe"
  );
  if (fs.existsSync(nativePath)) return nativePath;

  const hoistedPath = path.join(
    appData,
    "npm",
    "node_modules",
    "@openai",
    "codex-win32-x64",
    "vendor",
    "x86_64-pc-windows-msvc",
    "bin",
    "codex.exe"
  );
  if (fs.existsSync(hoistedPath)) return hoistedPath;

  const pkgDir = path.join(appData, "npm", "node_modules", "@openai", "codex");
  const found = findFileRecursive(pkgDir, ["codex.exe"], 6);
  if (found) return found;

  return resolveCommandOnWindows(["codex.exe", "codex.cmd", "codex"], [
    path.join(appData, "npm"),
  ]);
}

function parseCodexBucket(bucket, fallbackLabel) {
  if (!bucket) return null;
  const resetsRaw = bucket.resetsAt ?? bucket.resets_at ?? null;
  const resetsAt =
    typeof resetsRaw === "number"
      ? new Date(resetsRaw * 1000).toISOString()
      : resetsRaw;
  const usedPercent = Number(bucket.usedPercent ?? bucket.used_percent ?? 0);
  const mins = bucket.windowDurationMins ?? bucket.window_minutes ?? null;
  const label = mins === 300 ? "5 שעות" : mins === 10080 ? "שבועי" : fallbackLabel;
  return makeBucketFromUsed(usedPercent, resetsAt, label);
}

async function queryCodexAppServer(timeoutMs = 35000) {
  const codexBin = locateCodexNativeExe();
  if (!codexBin) {
    throw new Error("codex CLI not found");
  }

  return await new Promise((resolve, reject) => {
    const isCmd = codexBin.toLowerCase().endsWith(".cmd");
    const child = isCmd
      ? spawn("cmd.exe", ["/d", "/c", codexBin, "-c", "mcp_servers={}", "app-server"], {
          stdio: ["pipe", "pipe", "pipe"],
          windowsHide: true,
        })
      : spawn(codexBin, ["-c", "mcp_servers={}", "app-server"], {
          stdio: ["pipe", "pipe", "pipe"],
          windowsHide: true,
        });

    let stdoutBuf = "";
    let stderrBuf = "";
    const responses = new Map();
    let settled = false;

    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.stdin.end();
        child.stdout.destroy();
        child.stderr.destroy();
      } catch {
        // ignore
      }
      if (process.platform === "win32" && child.pid) {
        try {
          spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
            stdio: "ignore",
            windowsHide: true,
          }).unref();
        } catch {
          try {
            child.kill();
          } catch {}
        }
      } else {
        try {
          child.kill();
        } catch {}
      }
      if (err) reject(err);
      else resolve(val);
    };

    const timer = setTimeout(() => {
      finish(new Error(`codex app-server timed out (${stderrBuf.slice(0, 160)})`));
    }, timeoutMs);

    child.stdin.on("error", () => {});

    const send = (obj) => {
      try {
        child.stdin.write(JSON.stringify(obj) + "\n");
      } catch {
        // ignore EPIPE if process exited early
      }
    };

    child.stdout.on("data", (chunk) => {
      stdoutBuf += chunk.toString("utf8");
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("{")) continue;
        let msg;
        try {
          msg = JSON.parse(trimmed);
        } catch {
          continue;
        }
        if (msg.id !== undefined) {
          responses.set(msg.id, msg);
          if (msg.id === 1) {
            if (msg.error) {
              finish(new Error(`codex initialize error: ${JSON.stringify(msg.error)}`));
              return;
            }
            send({ jsonrpc: "2.0", method: "initialized" });
            send({ jsonrpc: "2.0", id: 2, method: "account/read", params: {} });
            send({ jsonrpc: "2.0", id: 3, method: "account/rateLimits/read", params: {} });
          } else if (responses.has(2) && responses.has(3)) {
            finish(null, {
              account: responses.get(2),
              rateLimits: responses.get(3),
            });
          }
        }
      }
    });

    child.stderr.on("data", (chunk) => {
      stderrBuf += chunk.toString("utf8");
    });
    child.on("error", (err) => finish(err));
    child.on("close", (code) => {
      if (!settled) {
        finish(new Error(`codex app-server exited (${code}): ${stderrBuf.slice(0, 160)}`));
      }
    });

    send({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        clientInfo: {
          name: "agentic-os-dashboard",
          title: "Agentic OS Dashboard",
          version: "2.4.0",
        },
        capabilities: {},
      },
    });
  });
}

async function queryCodexAppServerWithRetry() {
  try {
    return await queryCodexAppServer(35000);
  } catch (firstErr) {
    const msg = firstErr?.message || "";
    if (/not found|auth|login|unauthenticated|401/i.test(msg)) {
      throw firstErr;
    }
    await new Promise((r) => setTimeout(r, 1000));
    return await queryCodexAppServer(35000);
  }
}

export async function collectCodexQuota() {
  const now = new Date().toISOString();
  const cached = readCodexCache();
  try {
    const rpc = await queryCodexAppServerWithRetry();
    if (rpc.rateLimits?.error) {
      const msg = rpc.rateLimits.error.message || JSON.stringify(rpc.rateLimits.error);
      const isAuth = /auth|login|unauthenticated|401/i.test(msg);
      return {
        provider: "codex",
        name: "OpenAI Codex",
        status: isAuth ? "signed_out" : "error",
        plan: null,
        error: isAuth ? null : msg,
        hint: isAuth ? "הרץ `codex login` בטרמינל כדי לחבר את חשבון Codex." : null,
        fiveHour: null,
        weekly: null,
        breakdowns: [],
        fetchedAt: now,
      };
    }

    const result = rpc.rateLimits?.result || {};
    const rl = result.rateLimits || result.rate_limits || result;
    const byId = result.rateLimitsByLimitId || result.rate_limits_by_limit_id || {};
    const accountRes = rpc.account?.result || {};
    const plan =
      result.planType ||
      rl?.planType ||
      accountRes?.account?.planType ||
      accountRes?.planType ||
      null;

    const buckets = [rl?.primary, rl?.secondary].filter(Boolean);
    let fiveHour = null;
    let weekly = null;

    for (const b of buckets) {
      const mins = b.windowDurationMins ?? b.window_minutes;
      if (mins && mins <= 600 && !fiveHour) fiveHour = parseCodexBucket(b, "5 שעות");
      else if (mins && mins > 600 && !weekly) weekly = parseCodexBucket(b, "שבועי");
    }
    if (!fiveHour && rl?.primary) fiveHour = parseCodexBucket(rl.primary, "5 שעות");
    if (!weekly && rl?.secondary) weekly = parseCodexBucket(rl.secondary, "שבועי");

    const breakdowns = [];
    for (const [id, entry] of Object.entries(byId)) {
      if (!entry || id === rl?.limitId) continue;
      if (entry.primary) {
        const parsed = parseCodexBucket(entry.primary, "5 שעות");
        breakdowns.push({
          id: `${id}_primary`,
          label: `${entry.limitName || id} · ${parsed.windowLabel}`,
          usedPercent: parsed.usedPercent,
          remainingPercent: parsed.remainingPercent,
          resetsAt: parsed.resetsAt,
        });
      }
      if (entry.secondary) {
        const parsed = parseCodexBucket(entry.secondary, "שבועי");
        breakdowns.push({
          id: `${id}_secondary`,
          label: `${entry.limitName || id} · ${parsed.windowLabel}`,
          usedPercent: parsed.usedPercent,
          remainingPercent: parsed.remainingPercent,
          resetsAt: parsed.resetsAt,
        });
      }
    }

    const codexBalNum = Number(rl?.credits?.balance ?? 0);
    const codexUnlimited = Boolean(rl?.credits?.unlimited);
    const codexHasCredits = Boolean(rl?.credits?.hasCredits || codexBalNum > 0 || codexUnlimited);

    const okSnapshot = {
      provider: "codex",
      name: "OpenAI Codex",
      status: "ok",
      plan,
      error: null,
      hint: null,
      fiveHour,
      weekly,
      breakdowns,
      credits: rl?.credits
        ? {
            hasCredits: Boolean(rl.credits.hasCredits),
            unlimited: codexUnlimited,
            balance: rl.credits.balance ?? null,
          }
        : null,
      creditsInfo: {
        available: Number.isNaN(codexBalNum) ? 0 : codexBalNum,
        unit: "credits",
        enabled: codexHasCredits,
        unlimited: codexUnlimited,
        label: codexUnlimited
          ? "ללא הגבלה"
          : codexBalNum > 0
            ? `${codexBalNum} קרדיטים`
            : "0 קרדיטים",
      },
      fetchedAt: now,
    };
    writeCodexCache({
      snapshot: okSnapshot,
      fetchedAtMs: Date.now(),
    });
    return okSnapshot;
  } catch (err) {
    if (
      cached?.snapshot?.status === "ok" &&
      Date.now() - Number(cached.fetchedAtMs || 0) < CODEX_CACHE_MAX_STALE_MS
    ) {
      return cached.snapshot;
    }
    return {
      provider: "codex",
      name: "OpenAI Codex",
      status: "error",
      plan: null,
      error: err.message,
      hint: null,
      fiveHour: null,
      weekly: null,
      breakdowns: [],
      fetchedAt: now,
    };
  }
}

function locateAgyBinary() {
  const localAppData = process.env.LOCALAPPDATA || "";
  const inPath = resolveCommandOnWindows(["agy.exe", "agy.cmd", "agy"], [
    path.join(localAppData, "agy", "bin"),
    path.join(localAppData, "agy"),
  ]);
  if (inPath) return inPath;
  return findFileRecursive(path.join(localAppData, "agy"), ["agy.exe", "agy.cmd"], 4);
}

export async function collectAntigravityQuota() {
  const now = new Date().toISOString();
  const agyBin = locateAgyBinary();
  if (!agyBin) {
    return {
      provider: "antigravity",
      name: "Google Antigravity",
      status: "error",
      plan: null,
      error: "לא נמצא קובץ הרצה של agy CLI במחשב",
      hint: "התקן את Antigravity CLI באמצעות: irm https://antigravity.google/cli/install.ps1 | iex",
      fiveHour: null,
      weekly: null,
      groups: [],
      fetchedAt: now,
    };
  }

  try {
    const { stdout, stderr } = await execFileAsync(agyBin, ["usage", "--json"], {
      timeout: 20000,
      windowsHide: true,
    });

    const trimmed = stdout.trim();
    let raw;
    try {
      raw = JSON.parse(trimmed);
    } catch {
      const start = trimmed.indexOf("{");
      const end = trimmed.lastIndexOf("}");
      if (start !== -1 && end > start) {
        raw = JSON.parse(trimmed.slice(start, end + 1));
      } else {
        throw new Error(`Unexpected agy output: ${trimmed.slice(0, 160)} ${stderr.slice(0, 120)}`);
      }
    }

    const rawGroups = raw?.command?.data?.groups || [];
    const groups = rawGroups.map((g, idx) => {
      const buckets = Array.isArray(g.buckets) ? g.buckets : [];
      const b5h = buckets.find((b) => b.window === "5h" || /5h|five/i.test(b.id || b.name || ""));
      const b7d = buckets.find((b) => b.window === "weekly" || /week/i.test(b.id || b.name || ""));

      return {
        id: b5h?.id?.split("-")[0] || b7d?.id?.split("-")[0] || `group_${idx}`,
        name: g.name || `Group ${idx + 1}`,
        description: g.description || null,
        fiveHour: b5h
          ? makeBucketFromRemainingFraction(
              b5h.remaining_fraction ?? 1,
              b5h.reset_time || null,
              "5 שעות",
              b5h.description || null
            )
          : null,
        weekly: b7d
          ? makeBucketFromRemainingFraction(
              b7d.remaining_fraction ?? 1,
              b7d.reset_time || null,
              "שבועי",
              b7d.description || null
            )
          : null,
      };
    });

    // Primary Antigravity gauges should reflect Google's Gemini Models (not 3rd-party Claude/GPT models inside Antigravity)
    const geminiGroup =
      groups.find((g) => /gemini/i.test(g.name || g.id)) ||
      groups.find((g) => !/claude|gpt|3p/i.test(g.name || g.id)) ||
      groups[0] ||
      null;

    const fiveHour = geminiGroup?.fiveHour ?? groups.find((g) => g.fiveHour)?.fiveHour ?? null;
    const weekly = geminiGroup?.weekly ?? groups.find((g) => g.weekly)?.weekly ?? null;

    // Also query Antigravity AI Credits balance & official purchase URI
    let agyCreditsAvailable = 0;
    let agyPurchaseUrl = "https://antigravity.google/g1-upgrade";
    try {
      const { stdout: credOut } = await execFileAsync(
        agyBin,
        ["-p", "/credits", "--output-format", "json"],
        { timeout: 12000, windowsHide: true }
      );
      const credTrimmed = credOut.trim();
      const sIdx = credTrimmed.indexOf("{");
      const eIdx = credTrimmed.lastIndexOf("}");
      if (sIdx !== -1 && eIdx > sIdx) {
        const credJson = JSON.parse(credTrimmed.slice(sIdx, eIdx + 1));
        if (typeof credJson?.command?.data?.remaining_credits === "number") {
          agyCreditsAvailable = credJson.command.data.remaining_credits;
        }
        if (typeof credJson?.command?.data?.upgrade_uri === "string") {
          agyPurchaseUrl = credJson.command.data.upgrade_uri;
        }
      }
    } catch {
      // keep default 0 & official upgrade URL
    }

    return {
      provider: "antigravity",
      name: "Google Antigravity",
      status: "ok",
      plan: raw?.account_type || "Antigravity",
      error: null,
      hint: null,
      fiveHour,
      weekly,
      groups,
      creditsInfo: {
        available: agyCreditsAvailable,
        unit: "AI Credits",
        enabled: agyCreditsAvailable > 0,
        label:
          agyCreditsAvailable > 0
            ? `${agyCreditsAvailable.toLocaleString("en-US")} AI Credits`
            : "0 AI Credits",
      },
      fetchedAt: now,
    };
  } catch (err) {
    const msg = `${err.message || ""} ${(err.stderr || "").slice(0, 160)}`.trim();
    const isAuth = /login|unauthenticated|sign in|oauth/i.test(msg);
    return {
      provider: "antigravity",
      name: "Google Antigravity",
      status: isAuth ? "signed_out" : "error",
      plan: null,
      error: isAuth ? null : msg,
      hint: isAuth ? "התחבר ב-Antigravity CLI (`agy`) כדי לאפשר בדיקת מכסות." : null,
      fiveHour: null,
      weekly: null,
      groups: [],
      fetchedAt: now,
    };
  }
}

// ---------------------------------------------------------------------------
// 2. LIVE OS PROCESS TELEMETRY (Windows)
// ---------------------------------------------------------------------------
async function collectSystemTelemetry() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;

  const base = {
    platform: `${os.platform()} ${os.release()}`,
    cpuCount: os.cpus().length,
    memoryTotalGb: Math.round((totalMem / 1024 ** 3) * 10) / 10,
    memoryUsedGb: Math.round((usedMem / 1024 ** 3) * 10) / 10,
    memoryUsedPct: Math.round((usedMem / totalMem) * 100),
    uptimeHours: Math.round((os.uptime() / 3600) * 10) / 10,
    processes: [],
  };

  if (process.platform !== "win32") return base;

  try {
    // Detect Cursor IDE processes too
    const psScript = `
      Get-CimInstance Win32_Process | Where-Object {
        $_.Name -match '^(claude|codex|agy|antigravity|language_server|ollama|gemini|t3code|cursor)' -or
        $_.Name -match 'Claude Code Monitor' -or
        ($_.Name -eq 'node.exe' -and $_.CommandLine -match '(mcp|claude|codex|antigravity|gemini|cursor|agent-orchestrator|t3code|agentic-os-dashboard|ai-usage-dashboard)')
      } | Select-Object ProcessId, Name, WorkingSetSize, CreationDate, CommandLine | ConvertTo-Json -Compress
    `;

    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", psScript],
      { timeout: 8000, windowsHide: true }
    );

    const trimmed = stdout.trim();
    if (!trimmed) return base;
    const raw = JSON.parse(trimmed);
    const list = Array.isArray(raw) ? raw : [raw];

    const seen = new Set();
    const processes = [];
    for (const p of list) {
      if (!p || !p.ProcessId || seen.has(p.ProcessId)) continue;
      seen.add(p.ProcessId);
      const name = String(p.Name || "");
      const cmd = String(p.CommandLine || "");
      const lower = `${name} ${cmd}`.toLowerCase();

      let category = "other";
      let label = name;

      if (lower.includes("claude code monitor")) {
        category = "monitor";
        label = "Claude Code Monitor";
      } else if (name.toLowerCase().startsWith("claude")) {
        category = "claude";
        label = "Claude Code Agent";
      } else if (name.toLowerCase().startsWith("codex")) {
        category = "codex";
        label = "OpenAI Codex Agent";
      } else if (
        lower.includes("antigravity") ||
        name.toLowerCase().startsWith("agy") ||
        name.toLowerCase().startsWith("language_server")
      ) {
        category = "antigravity";
        label = name.toLowerCase().includes("language_server")
          ? "Antigravity Engine"
          : name.toLowerCase().startsWith("agy")
            ? "Antigravity CLI (agy)"
            : "Antigravity Desktop";
      } else if (name.toLowerCase().startsWith("cursor")) {
        category = "cursor";
        label = "Cursor IDE";
      } else if (lower.includes("ollama")) {
        category = "ollama";
        label = "Ollama Local LLM";
      } else if (lower.includes("mcp")) {
        category = "mcp";
        const mcpMatch = cmd.match(/([a-z0-9_-]*mcp[a-z0-9_-]*)/i);
        label = mcpMatch ? `MCP · ${mcpMatch[1]}` : "MCP Server";
      } else if (lower.includes("agentic-os-dashboard") || lower.includes("ai-usage-dashboard")) {
        category = "monitor";
        label = "Agentic OS Dashboard";
      } else if (lower.includes("agent-orchestrator") || lower.includes("t3code")) {
        category = "other";
        label = lower.includes("t3code") ? "t3code Agent" : "Agent Orchestrator";
      }

      // Skip Electron GPU/renderer duplicate spam — keep main/distinct meaningful entries (max 25)
      let startedAt = null;
      if (typeof p.CreationDate === "string") {
        const m = p.CreationDate.match(/\/Date\((\d+)\)\//);
        if (m) startedAt = new Date(Number(m[1])).toISOString();
      }

      processes.push({
        pid: Number(p.ProcessId),
        name,
        category,
        label,
        memoryMb: Math.round(Number(p.WorkingSetSize || 0) / (1024 * 1024)),
        startedAt,
      });
    }

    // Sort by RAM descending and cap to top 24 processes
    processes.sort((a, b) => b.memoryMb - a.memoryMb);
    base.processes = processes.slice(0, 24);
  } catch {
    // non-fatal
  }

  // Scan local Automations, MCP servers (names only, zero secrets), and enabled Claude plugins
  const automations = [];
  const mcpServers = [];
  const enabledPlugins = [];
  const seenMcp = new Set();

  const claudeDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");

  // 1. Claude settings.json -> enabledPlugins & mcpServers names only
  try {
    const settingsPath = path.join(claudeDir, "settings.json");
    if (fs.existsSync(settingsPath)) {
      const s = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
      if (s.enabledPlugins && typeof s.enabledPlugins === "object") {
        for (const [k, v] of Object.entries(s.enabledPlugins)) {
          if (v) enabledPlugins.push(k);
        }
      }
      if (s.mcpServers && typeof s.mcpServers === "object") {
        for (const name of Object.keys(s.mcpServers)) {
          const key = `claude:${name}`;
          if (!seenMcp.has(key)) {
            seenMcp.add(key);
            mcpServers.push({ name, source: "claude", status: "configured" });
          }
        }
      }
    }
  } catch {}

  // 2. Claude ~/.claude.json -> top-level mcpServers names only
  try {
    const claudeJson = path.join(os.homedir(), ".claude.json");
    if (fs.existsSync(claudeJson)) {
      const cj = JSON.parse(fs.readFileSync(claudeJson, "utf8"));
      if (cj.mcpServers && typeof cj.mcpServers === "object") {
        for (const name of Object.keys(cj.mcpServers)) {
          const key = `claude:${name}`;
          if (!seenMcp.has(key)) {
            seenMcp.add(key);
            mcpServers.push({ name, source: "claude", status: "configured" });
          }
        }
      }
    }
  } catch {}

  // 3. Codex config.toml -> [mcp_servers.<name>] headers only (never values)
  for (const cfgPath of [
    process.env.CODEX_HOME ? path.join(process.env.CODEX_HOME, "config.toml") : null,
    path.join(os.homedir(), ".codex", "config.toml"),
  ].filter(Boolean)) {
    try {
      if (!fs.existsSync(cfgPath)) continue;
      const toml = fs.readFileSync(cfgPath, "utf8");
      const matches = toml.matchAll(/^\[mcp_servers\.([A-Za-z0-9_.-]+)\]/gm);
      for (const m of matches) {
        const name = m[1];
        const key = `codex:${name}`;
        if (!seenMcp.has(key)) {
          seenMcp.add(key);
          mcpServers.push({ name, source: "codex", status: "configured" });
        }
      }
      break;
    } catch {}
  }

  // 3b. Cursor ~/.cursor/mcp.json -> server names only (never env/tokens)
  try {
    const cursorMcpPath = path.join(os.homedir(), ".cursor", "mcp.json");
    if (fs.existsSync(cursorMcpPath)) {
      const cm = JSON.parse(fs.readFileSync(cursorMcpPath, "utf8"));
      if (cm.mcpServers && typeof cm.mcpServers === "object") {
        for (const name of Object.keys(cm.mcpServers)) {
          const key = `cursor:${name}`;
          if (!seenMcp.has(key)) {
            seenMcp.add(key);
            mcpServers.push({ name, source: "cursor", status: "configured" });
          }
        }
      }
    }
  } catch {}

  // Mark running MCP processes
  for (const proc of base.processes) {
    if (proc.category === "mcp") {
      const cleanName = proc.label.replace(/^MCP\s*·\s*/i, "");
      const existing = mcpServers.find((m) =>
        m.name.toLowerCase().includes(cleanName.toLowerCase()) ||
        cleanName.toLowerCase().includes(m.name.toLowerCase())
      );
      if (existing) existing.status = "running";
      else mcpServers.push({ name: cleanName, source: "antigravity", status: "running" });
    }
  }

  // 4. Claude scheduled-tasks directory
  try {
    const schedDir = path.join(claudeDir, "scheduled-tasks");
    if (fs.existsSync(schedDir)) {
      for (const entry of fs.readdirSync(schedDir).slice(0, 12)) {
        automations.push({
          id: `claude-sched:${entry}`,
          name: entry.replace(/\.(json|md|yaml)$/i, ""),
          source: "claude",
          schedule: "Claude Scheduled",
          status: "active",
        });
      }
    }
  } catch {}

  // 5. Windows Agentic OS Sync Task
  automations.push({
    id: "win-sync-daemon",
    name: "AI-Usage-Dashboard-Sync",
    source: "windows",
    schedule: "כל 5 דקות (שקט)",
    status: "active",
  });

  base.automations = automations;
  base.mcpServers = mcpServers.slice(0, 24);
  base.enabledPlugins = enabledPlugins.slice(0, 24);

  return base;
}

// ---------------------------------------------------------------------------
// 3. UNIFIED MULTI-AGENT SESSION SCANNERS (Claude + Codex + Antigravity)
// ---------------------------------------------------------------------------
function readTailLines(filePath, maxBytes = 600_000) {
  const stat = fs.statSync(filePath);
  if (stat.size <= maxBytes) {
    return fs.readFileSync(filePath, "utf8").split(/\r?\n/).filter(Boolean);
  }
  const fd = fs.openSync(filePath, "r");
  try {
    // Read head (32KB) + tail (maxBytes) so we get session metadata & first prompt PLUS latest activity
    const headBuf = Buffer.alloc(32_768);
    const headRead = fs.readSync(fd, headBuf, 0, headBuf.length, 0);
    const tailLen = Math.min(maxBytes, stat.size - headRead);
    const tailBuf = Buffer.alloc(tailLen);
    fs.readSync(fd, tailBuf, 0, tailLen, stat.size - tailLen);

    const headLines = headBuf.subarray(0, headRead).toString("utf8").split(/\r?\n/);
    headLines.pop(); // drop potentially partial line
    const tailLines = tailBuf.toString("utf8").split(/\r?\n/);
    tailLines.shift(); // drop potentially partial first line
    return [...headLines, ...tailLines].filter(Boolean);
  } finally {
    fs.closeSync(fd);
  }
}

function extractTextFromContent(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const parts = [];
    for (const block of content) {
      if (typeof block === "string") parts.push(block);
      else if (block?.type === "text" && typeof block.text === "string") parts.push(block.text);
      else if (block?.type === "input_text" && typeof block.text === "string") parts.push(block.text);
    }
    return parts.join(" ");
  }
  return "";
}

function scanClaudeSessions(isClaudeRunning, sessionCache = null) {
  const projectsDir = path.join(
    process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"),
    "projects"
  );
  if (!fs.existsSync(projectsDir)) return [];

  const candidates = [];
  try {
    const projFolders = fs.readdirSync(projectsDir, { withFileTypes: true });
    for (const pf of projFolders) {
      if (!pf.isDirectory()) continue;
      const pDir = path.join(projectsDir, pf.name);
      let entries;
      try {
        entries = fs.readdirSync(pDir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const e of entries) {
        if (e.isFile() && e.name.endsWith(".jsonl")) {
          const full = path.join(pDir, e.name);
          try {
            const st = fs.statSync(full);
            if (st.size > 100) {
              candidates.push({
                file: full,
                projectFolder: pf.name,
                sessionId: e.name.replace(/\.jsonl$/, ""),
                mtimeMs: st.mtimeMs,
                size: st.size,
                birthtimeMs: st.birthtimeMs,
              });
            }
          } catch {}
        }
      }
    }
  } catch {
    return [];
  }

  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const recent = candidates.slice(0, 28);
  const sessions = [];

  for (const c of recent) {
    const cacheKey = `claude:${c.file}`;
    const cached = sessionCache?.[cacheKey];
    if (cached && cached.mtimeMs === c.mtimeMs && cached.size === c.size && cached.session) {
      const lane = classifyLane(c.mtimeMs, Boolean(cached.hadRecentError), isClaudeRunning);
      sessions.push({
        ...cached.session,
        lane,
        timeline: trimTimelineForPayload(cached.session.timeline, lane, c.mtimeMs),
      });
      continue;
    }
    try {
      const lines = readTailLines(c.file);
      let title = "";
      let firstUserPrompt = "";
      let model = null;
      let gitBranch = null;
      let cwd = null;
      let startedAt = null;
      let lastActivityAt = new Date(c.mtimeMs).toISOString();
      let turnsCount = 0;
      let toolCallsCount = 0;
      let errorCount = 0;
      let hadRecentError = false;
      const toolMap = new Map();
      const timeline = [];
      const todoTaskMap = new Map();
      let latestTodos = [];
      const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, total: 0 };

      for (const line of lines) {
        let obj;
        try {
          obj = JSON.parse(line);
        } catch {
          continue;
        }
        const ts = obj.timestamp || obj.created_at || null;
        if (ts) {
          if (!startedAt) startedAt = ts;
          lastActivityAt = ts;
        }
        if (!cwd && obj.cwd) cwd = obj.cwd;
        if (!gitBranch && obj.gitBranch) gitBranch = obj.gitBranch;
        if (obj.type === "custom-title" && obj.customTitle) {
          title = sanitizeText(obj.customTitle, 90);
        }

        if (obj.type === "user" && obj.message) {
          const text = sanitizeText(extractTextFromContent(obj.message.content), 120);
          if (text && !text.startsWith("<local-command") && !text.startsWith("[Request interrupted")) {
            turnsCount++;
            if (!firstUserPrompt) firstUserPrompt = text;
            timeline.push({ at: ts, kind: "user", label: "פרומפט משתמש", detail: text });
          }
          // Count tool errors inside user tool_result blocks
          if (Array.isArray(obj.message.content)) {
            for (const block of obj.message.content) {
              if (block?.type === "tool_result" && block.is_error) {
                errorCount++;
                hadRecentError = true;
              }
            }
          }
        }

        if (obj.type === "assistant" && obj.message) {
          hadRecentError = false;
          if (obj.message.model) model = obj.message.model;
          const u = obj.message.usage;
          if (u) {
            tokens.input += Number(u.input_tokens || 0);
            tokens.output += Number(u.output_tokens || 0);
            tokens.cacheRead += Number(u.cache_read_input_tokens || 0);
            tokens.cacheWrite += Number(u.cache_creation_input_tokens || 0);
            tokens.reasoning += Number(u.output_tokens_details?.thinking_tokens || 0);
          }

          if (Array.isArray(obj.message.content)) {
            for (const block of obj.message.content) {
              if (block?.type === "tool_use" && block.name) {
                toolCallsCount++;
                toolMap.set(block.name, (toolMap.get(block.name) || 0) + 1);
                if (block.name === "TodoWrite" && Array.isArray(block.input?.todos)) {
                  latestTodos = block.input.todos
                    .slice(0, 20)
                    .map((td, idx) => ({
                      id: String(td?.id || `t-${idx}`),
                      content: sanitizeText(String(td?.content || ""), 100),
                      status:
                        td?.status === "completed" || td?.status === "in_progress"
                          ? td.status
                          : "pending",
                    }))
                    .filter((td) => td.content);
                } else if (block.name === "TaskCreate" && block.input?.subject) {
                  const tid = `tc-${todoTaskMap.size + 1}`;
                  todoTaskMap.set(tid, {
                    id: tid,
                    content: sanitizeText(String(block.input.subject), 100),
                    status: "pending",
                  });
                } else if (block.name === "TaskUpdate" && block.input?.taskId) {
                  const existingTask = todoTaskMap.get(String(block.input.taskId));
                  if (existingTask && block.input?.status) {
                    existingTask.status =
                      block.input.status === "completed" || block.input.status === "in_progress"
                        ? block.input.status
                        : "pending";
                  }
                }
                const argHint =
                  block.input?.command ||
                  block.input?.file_path ||
                  block.input?.path ||
                  block.input?.pattern ||
                  block.input?.description ||
                  "";
                timeline.push({
                  at: ts,
                  kind: block.name === "Agent" || block.name === "Task" ? "subagent" : "tool",
                  label: block.name,
                  detail: sanitizeText(String(argHint), 90) || null,
                });
              } else if (block?.type === "text" && block.text) {
                const snippet = sanitizeText(block.text, 110);
                if (snippet) {
                  timeline.push({ at: ts, kind: "assistant", label: "Claude", detail: snippet });
                }
              }
            }
          }
        }
      }

      tokens.total = tokens.input + tokens.output + tokens.cacheRead + tokens.cacheWrite;

      // Scan Claude subagents directory if present
      const subagents = [];
      const subDir = path.join(path.dirname(c.file), c.sessionId, "subagents");
      if (fs.existsSync(subDir)) {
        try {
          const subFiles = fs
            .readdirSync(subDir)
            .filter((f) => f.endsWith(".jsonl"))
            .slice(0, 12);
          for (const sf of subFiles) {
            const fullSub = path.join(subDir, sf);
            const subStat = fs.statSync(fullSub);
            const subLines = readTailLines(fullSub, 120_000);
            let subTurns = 0;
            let subTools = 0;
            let subTokens = 0;
            let subRole = null;
            let subTask = null;
            let subModel = null;
            const subToolMap = new Map();
            for (const sl of subLines) {
              try {
                const so = JSON.parse(sl);
                if (so.type === "user") {
                  subTurns++;
                  if (!subTask && so.message) {
                    const txt = sanitizeText(extractTextFromContent(so.message.content), 110);
                    if (txt && !txt.startsWith("<system-reminder") && !txt.startsWith("<local-command")) {
                      subTask = txt;
                    }
                  }
                }
                if (so.agentName && !subRole) subRole = so.agentName;
                if (so.type === "assistant" && so.message) {
                  if (so.message.model && !subModel) subModel = so.message.model;
                  const su = so.message.usage;
                  if (su) {
                    subTokens +=
                      Number(su.input_tokens || 0) +
                      Number(su.output_tokens || 0) +
                      Number(su.cache_read_input_tokens || 0) +
                      Number(su.cache_creation_input_tokens || 0);
                  }
                  if (Array.isArray(so.message.content)) {
                    for (const b of so.message.content) {
                      if (b?.type === "tool_use") {
                        subTools++;
                        if (b.name) subToolMap.set(b.name, (subToolMap.get(b.name) || 0) + 1);
                      }
                    }
                  }
                }
              } catch {}
            }
            const ageMin = (Date.now() - subStat.mtimeMs) / 60_000;
            // Infer friendly role name from task prompt if agentName wasn't set
            const inferredRole =
              subRole ||
              (subTask && /red[- ]?team/i.test(subTask)
                ? "Red-Team Reviewer"
                : subTask && /review/i.test(subTask)
                  ? "Code Reviewer"
                  : subTask && /explore|search|find|fetch|research/i.test(subTask)
                    ? "Explorer / Researcher"
                    : subTask && /test|verify|audit/i.test(subTask)
                      ? "Verifier / QA"
                      : "Claude Subagent");
            subagents.push({
              id: sf.replace(/\.jsonl$/, ""),
              name: subRole || inferredRole,
              role: inferredRole,
              task: subTask,
              model: subModel,
              status: ageMin <= 3 ? "active" : "completed",
              turns: subTurns,
              toolCalls: subTools,
              topTools: [...subToolMap.entries()]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 4)
                .map(([name, count]) => ({ name, count })),
              tokens: subTokens,
              lastActivityAt: new Date(subStat.mtimeMs).toISOString(),
            });
          }
        } catch {}
      }

      const startMs = startedAt ? new Date(startedAt).getTime() : c.birthtimeMs;
      const endMs = new Date(lastActivityAt).getTime() || c.mtimeMs;
      const topTools = [...toolMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([name, count]) => ({ name, count }));

      const projectName = extractProjectName(cwd || c.projectFolder);
      const lane = classifyLane(c.mtimeMs, hadRecentError, isClaudeRunning);
      const sessionObj = {
        id: `claude:${c.sessionId}`,
        provider: "claude",
        title: title || firstUserPrompt || `Claude Session ${c.sessionId.slice(0, 8)}`,
        project: projectName,
        _cwd: cwd || null,
        gitBranch,
        model,
        lane,
        startedAt: startedAt || new Date(c.birthtimeMs).toISOString(),
        lastActivityAt: new Date(c.mtimeMs).toISOString(),
        durationSec: Math.max(0, Math.round((endMs - startMs) / 1000)),
        turnsCount,
        toolCallsCount,
        errorCount,
        topTools,
        tokens,
        estimatedCostUsd: estimateCostUsd(model, tokens),
        subagents,
        timeline: trimTimelineForPayload(timeline, lane, c.mtimeMs),
        ...(latestTodos.length > 0
          ? { todos: latestTodos }
          : todoTaskMap.size > 0
            ? { todos: [...todoTaskMap.values()].slice(0, 20) }
            : {}),
      };
      if (sessionCache) {
        sessionCache[cacheKey] = {
          mtimeMs: c.mtimeMs,
          size: c.size,
          hadRecentError,
          session: sessionObj,
        };
      }
      sessions.push(sessionObj);
    } catch {
      // skip unreadable session
    }
  }

  return sessions;
}

function collectFilesRecursive(dir, filterExt, out = [], depth = 0, maxDepth = 4) {
  if (depth > maxDepth || !fs.existsSync(dir)) return out;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) collectFilesRecursive(full, filterExt, out, depth + 1, maxDepth);
    else if (e.isFile() && e.name.endsWith(filterExt)) {
      try {
        const st = fs.statSync(full);
        out.push({ file: full, mtimeMs: st.mtimeMs, birthtimeMs: st.birthtimeMs, size: st.size });
      } catch {}
    }
  }
  return out;
}

function scanCodexSessions(isCodexRunning, sessionCache = null) {
  const candidateDirs = [
    process.env.CODEX_HOME ? path.join(process.env.CODEX_HOME, "sessions") : null,
    path.join(os.homedir(), ".codex", "sessions"),
  ].filter(Boolean);

  const seenDirs = new Set();
  const all = [];
  for (const dir of candidateDirs) {
    const key = dir.toLowerCase();
    if (seenDirs.has(key) || !fs.existsSync(dir)) continue;
    seenDirs.add(key);
    collectFilesRecursive(dir, ".jsonl", all, 0, 5);
  }
  if (all.length === 0) return [];
  all.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const recent = all.slice(0, 20);
  const sessions = [];

  for (const item of recent) {
    let fSize = 0;
    try {
      fSize = fs.statSync(item.file).size;
    } catch {
      continue;
    }
    const cacheKey = `codex:${item.file}`;
    const cached = sessionCache?.[cacheKey];
    if (cached && cached.mtimeMs === item.mtimeMs && cached.size === fSize && cached.session) {
      const lane = classifyLane(item.mtimeMs, (cached.session.errorCount || 0) > 0, isCodexRunning);
      sessions.push({
        ...cached.session,
        lane,
        timeline: trimTimelineForPayload(cached.session.timeline, lane, item.mtimeMs),
      });
      continue;
    }
    try {
      const lines = readTailLines(item.file);
      let id = path.basename(item.file, ".jsonl");
      let cwd = null;
      let gitBranch = null;
      let model = null;
      let firstUserPrompt = "";
      let startedAt = null;
      let lastActivityAt = new Date(item.mtimeMs).toISOString();
      let turnsCount = 0;
      let toolCallsCount = 0;
      let errorCount = 0;
      const toolMap = new Map();
      const timeline = [];
      let latestTodos = [];
      let tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, total: 0 };

      for (const line of lines) {
        let obj;
        try {
          obj = JSON.parse(line);
        } catch {
          continue;
        }
        const ts = obj.timestamp || null;
        if (ts) {
          if (!startedAt) startedAt = ts;
          lastActivityAt = ts;
        }

        if (obj.type === "session_meta" && obj.payload) {
          if (obj.payload.id) id = obj.payload.id;
          if (obj.payload.cwd) cwd = obj.payload.cwd;
          if (obj.payload.git?.branch) gitBranch = obj.payload.git.branch;
        } else if (obj.type === "turn_context" && obj.payload) {
          if (obj.payload.model) model = obj.payload.model;
          if (!cwd && obj.payload.cwd) cwd = obj.payload.cwd;
        } else if (obj.type === "event_msg" && obj.payload) {
          const pt = obj.payload.type;
          if (pt === "token_count" && obj.payload.info?.total_token_usage) {
            const u = obj.payload.info.total_token_usage;
            tokens = {
              input: Number(u.input_tokens || 0),
              output: Number(u.output_tokens || 0),
              cacheRead: Number(u.cached_input_tokens || 0),
              cacheWrite: 0,
              reasoning: Number(u.reasoning_output_tokens || 0),
              total: Number(u.total_tokens || 0),
            };
          } else if (pt === "user_message" && obj.payload.message) {
            turnsCount++;
            const text = sanitizeText(obj.payload.message, 120);
            if (!firstUserPrompt && text) firstUserPrompt = text;
            timeline.push({ at: ts, kind: "user", label: "פרומפט משתמש", detail: text });
          } else if (pt === "agent_message" && obj.payload.message) {
            timeline.push({
              at: ts,
              kind: "assistant",
              label: "Codex",
              detail: sanitizeText(obj.payload.message, 110),
            });
          } else if (pt === "error") {
            errorCount++;
            timeline.push({
              at: ts,
              kind: "error",
              label: "שגיאה",
              detail: sanitizeText(String(obj.payload.message || "Error"), 100),
            });
          }
        } else if (obj.type === "response_item" && obj.payload) {
          const p = obj.payload;
          if (p.type === "function_call" || p.type === "custom_tool_call") {
            const toolName = p.name || "tool";
            toolCallsCount++;
            toolMap.set(toolName, (toolMap.get(toolName) || 0) + 1);
            if (toolName === "update_plan") {
              try {
                const parsedArgs =
                  typeof p.arguments === "string" ? JSON.parse(p.arguments) : p.arguments || p.input;
                if (Array.isArray(parsedArgs?.plan)) {
                  latestTodos = parsedArgs.plan
                    .slice(0, 20)
                    .map((step, idx) => ({
                      id: `p-${idx}`,
                      content: sanitizeText(String(step?.step || step?.content || ""), 100),
                      status:
                        step?.status === "completed" || step?.status === "in_progress"
                          ? step.status
                          : "pending",
                    }))
                    .filter((td) => td.content);
                }
              } catch {}
            }
            timeline.push({
              at: ts,
              kind: "tool",
              label: toolName,
              detail: sanitizeText(String(p.arguments || p.input || ""), 80) || null,
            });
          } else if (p.type === "message" && p.role === "user" && !firstUserPrompt) {
            const text = sanitizeText(extractTextFromContent(p.content), 120);
            if (text && !text.startsWith("# AGENTS.md") && !text.startsWith("<environment_context")) {
              firstUserPrompt = text;
              turnsCount++;
            }
          }
        }
      }

      if (tokens.total === 0) {
        tokens.total = tokens.input + tokens.output + tokens.cacheRead + tokens.reasoning;
      }

      const startMs = startedAt ? new Date(startedAt).getTime() : item.birthtimeMs;
      const endMs = new Date(lastActivityAt).getTime() || item.mtimeMs;
      const topTools = [...toolMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([name, count]) => ({ name, count }));

      const lane = classifyLane(item.mtimeMs, errorCount > 0, isCodexRunning);
      const sessionObj = {
        id: `codex:${id}`,
        provider: "codex",
        title: firstUserPrompt || `Codex Session ${id.slice(0, 8)}`,
        project: extractProjectName(cwd),
        _cwd: cwd || null,
        gitBranch,
        model: model || "codex",
        lane,
        startedAt: startedAt || new Date(item.birthtimeMs).toISOString(),
        lastActivityAt: new Date(item.mtimeMs).toISOString(),
        durationSec: Math.max(0, Math.round((endMs - startMs) / 1000)),
        turnsCount,
        toolCallsCount,
        errorCount,
        topTools,
        tokens,
        estimatedCostUsd: estimateCostUsd(model || "codex", tokens),
        subagents: [],
        timeline: trimTimelineForPayload(timeline, lane, item.mtimeMs),
        ...(latestTodos.length > 0 ? { todos: latestTodos } : {}),
      };
      if (sessionCache) {
        sessionCache[cacheKey] = { mtimeMs: item.mtimeMs, size: fSize, session: sessionObj };
      }
      sessions.push(sessionObj);
    } catch {
      // skip
    }
  }

  return sessions;
}

function scanAntigravitySessions(isAgyRunning) {
  const brainDir = path.join(os.homedir(), ".gemini", "antigravity", "brain");
  if (!fs.existsSync(brainDir)) return [];

  let dirs;
  try {
    dirs = fs
      .readdirSync(brainDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => {
        const transcriptPath = path.join(
          brainDir,
          d.name,
          ".system_generated",
          "logs",
          "transcript.jsonl"
        );
        if (!fs.existsSync(transcriptPath)) return null;
        try {
          const st = fs.statSync(transcriptPath);
          return {
            convId: d.name,
            file: transcriptPath,
            mtimeMs: st.mtimeMs,
            birthtimeMs: st.birthtimeMs,
          };
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }

  dirs.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const recent = dirs.slice(0, 20);
  const sessions = [];

  for (const item of recent) {
    try {
      const lines = readTailLines(item.file, 350_000);
      let firstUserPrompt = "";
      let startedAt = null;
      let lastActivityAt = new Date(item.mtimeMs).toISOString();
      let turnsCount = 0;
      let toolCallsCount = 0;
      let errorCount = 0;
      let hadRecentError = false;
      const toolMap = new Map();
      const subagents = [];
      const timeline = [];

      for (const line of lines) {
        let obj;
        try {
          obj = JSON.parse(line);
        } catch {
          continue;
        }
        const ts = obj.created_at || null;
        if (ts) {
          if (!startedAt) startedAt = ts;
          lastActivityAt = ts;
        }
        if (obj.status === "ERROR" || obj.status === "FAILED") {
          errorCount++;
          hadRecentError = true;
        }

        if (obj.type === "USER_INPUT") {
          turnsCount++;
          hadRecentError = false;
          const rawText =
            typeof obj.content === "string"
              ? obj.content
              : obj.content?.text || obj.content?.message || JSON.stringify(obj.content || "");
          const cleaned = sanitizeText(rawText.replace(/<\/?USER_REQUEST>/g, ""), 120);
          if (cleaned && !firstUserPrompt) firstUserPrompt = cleaned;
          if (cleaned) {
            timeline.push({ at: ts, kind: "user", label: "בקשת משתמש", detail: cleaned });
          }
        } else if (obj.type === "PLANNER_RESPONSE") {
          hadRecentError = false;
          const toolCalls = obj.content?.tool_calls || obj.tool_calls || [];
          if (Array.isArray(toolCalls)) {
            for (const tc of toolCalls) {
              const tName = tc.name || tc.tool_name || "tool";
              toolCallsCount++;
              toolMap.set(tName, (toolMap.get(tName) || 0) + 1);
              if (tName === "invoke_subagent") {
                const role = tc.args?.Role || tc.arguments?.Role || tc.args?.TypeName || "Subagent";
                const promptPreview = sanitizeText(String(tc.args?.Prompt || tc.arguments?.Prompt || ""), 110);
                subagents.push({
                  id: `agy-sub-${subagents.length + 1}`,
                  name: String(role),
                  role: String(tc.args?.TypeName || "subagent"),
                  task: promptPreview || null,
                  model: tc.args?.Model || null,
                  status: (Date.now() - item.mtimeMs) / 60_000 <= 3 ? "active" : "completed",
                  turns: 1,
                  toolCalls: 1,
                  topTools: [],
                  tokens: 0,
                  lastActivityAt: ts,
                });
                timeline.push({ at: ts, kind: "subagent", label: `Subagent · ${role}`, detail: null });
              } else {
                timeline.push({ at: ts, kind: "tool", label: tName, detail: null });
              }
            }
          }
          const respText = obj.content?.response || obj.content?.text || "";
          if (typeof respText === "string" && respText.trim()) {
            timeline.push({
              at: ts,
              kind: "assistant",
              label: "Antigravity",
              detail: sanitizeText(respText, 110),
            });
          }
        }
      }

      const startMs = startedAt ? new Date(startedAt).getTime() : item.birthtimeMs;
      const endMs = new Date(lastActivityAt).getTime() || item.mtimeMs;
      const topTools = [...toolMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([name, count]) => ({ name, count }));

      sessions.push({
        id: `antigravity:${item.convId}`,
        provider: "antigravity",
        title: firstUserPrompt || `Antigravity · ${item.convId.slice(0, 8)}`,
        project: "Antigravity Workspace",
        gitBranch: null,
        model: "Gemini / Antigravity",
        lane: classifyLane(item.mtimeMs, hadRecentError, isAgyRunning),
        startedAt: startedAt || new Date(item.birthtimeMs).toISOString(),
        lastActivityAt: new Date(item.mtimeMs).toISOString(),
        durationSec: Math.max(0, Math.round((endMs - startMs) / 1000)),
        turnsCount,
        toolCallsCount,
        errorCount,
        topTools,
        tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, total: 0 },
        estimatedCostUsd: 0,
        subagents: subagents.slice(0, 10),
        timeline: timeline.slice(-14),
      });
    } catch {
      // skip
    }
  }

  return sessions;
}

function buildWasteCheckup(sessions, rawSessions, system) {
  const findings = [];
  const checkedDirs = new Set();

  // 1. Instruction file bloat (CLAUDE.md / AGENTS.md > 20KB inflates every prompt)
  for (const s of rawSessions || []) {
    if (!s._cwd) continue;
    const key = s._cwd.toLowerCase();
    if (checkedDirs.has(key)) continue;
    checkedDirs.add(key);
    for (const name of ["CLAUDE.md", "AGENTS.md"]) {
      const fp = path.join(s._cwd, name);
      try {
        if (!fs.existsSync(fp)) continue;
        const sizeKb = Math.round((fs.statSync(fp).size / 1024) * 10) / 10;
        if (sizeKb >= 20) {
          findings.push({
            id: `bloat:${s.project}:${name}`,
            severity: sizeKb >= 40 ? "high" : "medium",
            kind: "instruction_bloat",
            title: `${name} in ${s.project} is large`,
            detail: `Trimming or splitting verbose instructions reduces per-turn input token overhead.`,
            target: `${s.project}/${name}`,
            metric: `${sizeKb} KB (~${Math.round(sizeKb * 250)} tok)`,
          });
        }
      } catch {}
    }
  }

  // 2. MCP tool schema overhead (> 8 configured servers)
  const mcpCount = Array.isArray(system?.mcpServers) ? system.mcpServers.length : 0;
  if (mcpCount > 8) {
    findings.push({
      id: "mcp-overhead",
      severity: mcpCount > 14 ? "high" : "medium",
      kind: "mcp_overhead",
      title: `${mcpCount} MCP servers configured`,
      detail: "Each active MCP server injects tool schemas into agent context. Disable unused servers to save tokens.",
      metric: `${mcpCount} servers`,
    });
  }

  // 3. Low cache hit sessions (> 500K tokens and < 45% cache read ratio)
  for (const s of sessions) {
    const denom = (s.tokens?.input || 0) + (s.tokens?.cacheRead || 0) + (s.tokens?.cacheWrite || 0);
    if (denom >= 500_000) {
      const hitPct = Math.round(((s.tokens.cacheRead || 0) / denom) * 100);
      if (hitPct < 45) {
        findings.push({
          id: `lowcache:${s.id}`,
          severity: "medium",
          kind: "low_cache",
          title: `Low cache efficiency in ${s.project}`,
          detail: `Only ${hitPct}% cache hit across ${Math.round(denom / 1000)}K tokens. Keep sessions focused to maximize prompt caching.`,
          target: s.title,
          metric: `${hitPct}% cache`,
        });
      }
    }
  }

  // 4. Short Opus sessions that could use Sonnet/Haiku
  const shortOpus = sessions.filter(
    (s) =>
      typeof s.model === "string" &&
      /opus/i.test(s.model) &&
      (s.turnsCount || 0) <= 4 &&
      (s.tokens?.output || 0) < 15_000 &&
      (s.estimatedCostUsd || 0) >= 0.5
  );
  if (shortOpus.length > 0) {
    const sumCost = Math.round(shortOpus.reduce((acc, s) => acc + (s.estimatedCostUsd || 0), 0) * 100) / 100;
    findings.push({
      id: "opus-overkill",
      severity: "tip",
      kind: "opus_overkill",
      title: `${shortOpus.length} short Opus session(s)`,
      detail: "Short tasks with low output can often run on Sonnet/Haiku to preserve 5h & weekly quota.",
      metric: `$${sumCost.toFixed(2)} est.`,
    });
  }

  // 5. High error-loop session (>= 3 errors)
  const topErr = [...sessions]
    .filter((s) => (s.errorCount || 0) >= 3)
    .sort((a, b) => b.errorCount - a.errorCount)[0];
  if (topErr) {
    findings.push({
      id: `errloop:${topErr.id}`,
      severity: "high",
      kind: "error_loop",
      title: `Repeated errors in ${topErr.project}`,
      detail: `Session hit ${topErr.errorCount} errors across ${topErr.toolCallsCount} tool calls — inspect and break retry loops early.`,
      target: topErr.title,
      metric: `${topErr.errorCount} errors`,
    });
  }

  return findings.slice(0, 8);
}

function buildByBranch(sessions) {
  const map = new Map();
  for (const s of sessions) {
    const branch = (s.gitBranch || "").trim();
    if (!branch) continue;
    const key = `${s.project}:${branch}`;
    const cur = map.get(key) || {
      branch,
      project: s.project,
      providers: [],
      sessions: 0,
      tokens: 0,
      estimatedCostUsd: 0,
      lastActivityAt: s.lastActivityAt,
    };
    if (!cur.providers.includes(s.provider)) cur.providers.push(s.provider);
    cur.sessions += 1;
    cur.tokens += s.tokens?.total || 0;
    cur.estimatedCostUsd = Math.round((cur.estimatedCostUsd + (s.estimatedCostUsd || 0)) * 100) / 100;
    if (new Date(s.lastActivityAt).getTime() > new Date(cur.lastActivityAt).getTime()) {
      cur.lastActivityAt = s.lastActivityAt;
    }
    map.set(key, cur);
  }
  return [...map.values()]
    .sort((a, b) => b.estimatedCostUsd - a.estimatedCostUsd || b.tokens - a.tokens)
    .slice(0, 12);
}

// ---------------------------------------------------------------------------
// 4. ANALYTICS AGGREGATOR
// ---------------------------------------------------------------------------
function buildAnalytics(sessions, rawSessions = [], system = null) {
  const totalTokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, total: 0 };
  const byProvider = {
    claude: { sessions: 0, active: 0, subagents: 0, toolCalls: 0, tokens: 0, estimatedCostUsd: 0 },
    codex: { sessions: 0, active: 0, subagents: 0, toolCalls: 0, tokens: 0, estimatedCostUsd: 0 },
    antigravity: {
      sessions: 0,
      active: 0,
      subagents: 0,
      toolCalls: 0,
      tokens: 0,
      estimatedCostUsd: 0,
    },
    cursor: { sessions: 0, active: 0, subagents: 0, toolCalls: 0, tokens: 0, estimatedCostUsd: 0 },
    "gemini-cli": { sessions: 0, active: 0, subagents: 0, toolCalls: 0, tokens: 0, estimatedCostUsd: 0 },
    opencode: { sessions: 0, active: 0, subagents: 0, toolCalls: 0, tokens: 0, estimatedCostUsd: 0 },
  };
  const modelMap = new Map();
  const toolMap = new Map();
  const dailyMap = new Map();

  const todayKey = new Date().toISOString().slice(0, 10);
  let activeSessions = 0;
  let totalSubagents = 0;
  let totalToolCalls = 0;
  let totalErrors = 0;
  let totalEstimatedCostUsd = 0;
  let todayEstimatedCostUsd = 0;
  let todaySessions = 0;

  for (const s of sessions) {
    const bp = byProvider[s.provider] || (byProvider[s.provider] = { sessions: 0, active: 0, subagents: 0, toolCalls: 0, tokens: 0, estimatedCostUsd: 0 });
    bp.sessions++;
    if (s.lane === "active" || s.lane === "waiting") {
      bp.active++;
      activeSessions++;
    }
    bp.subagents += s.subagents.length;
    bp.toolCalls += s.toolCallsCount;
    bp.tokens += s.tokens.total;
    bp.estimatedCostUsd += s.estimatedCostUsd;

    totalSubagents += s.subagents.length;
    totalToolCalls += s.toolCallsCount;
    totalErrors += s.errorCount;
    totalEstimatedCostUsd += s.estimatedCostUsd;

    totalTokens.input += s.tokens.input;
    totalTokens.output += s.tokens.output;
    totalTokens.cacheRead += s.tokens.cacheRead;
    totalTokens.cacheWrite += s.tokens.cacheWrite;
    totalTokens.reasoning += s.tokens.reasoning;
    totalTokens.total += s.tokens.total;

    const dayKey = (s.lastActivityAt || "").slice(0, 10);
    if (dayKey === todayKey) {
      todaySessions++;
      todayEstimatedCostUsd += s.estimatedCostUsd;
    }
    if (dayKey) {
      const d = dailyMap.get(dayKey) || {
        date: dayKey,
        sessions: 0,
        tokens: 0,
        costUsd: 0,
        toolCalls: 0,
      };
      d.sessions++;
      d.tokens += s.tokens.total;
      d.costUsd += s.estimatedCostUsd;
      d.toolCalls += s.toolCallsCount;
      dailyMap.set(dayKey, d);
    }

    if (s.model) {
      const mKey = `${s.provider}:${s.model}`;
      const existing = modelMap.get(mKey) || {
        model: s.model,
        provider: s.provider,
        sessions: 0,
        tokens: 0,
        estimatedCostUsd: 0,
      };
      existing.sessions++;
      existing.tokens += s.tokens.total;
      existing.estimatedCostUsd += s.estimatedCostUsd;
      modelMap.set(mKey, existing);
    }

    for (const t of s.topTools) {
      const prev = toolMap.get(t.name) || { name: t.name, count: 0, provider: s.provider };
      prev.count += t.count;
      toolMap.set(t.name, prev);
    }
  }

  for (const p of Object.values(byProvider)) {
    p.estimatedCostUsd = Math.round(p.estimatedCostUsd * 100) / 100;
  }

  const cacheDenominator = totalTokens.input + totalTokens.cacheRead + totalTokens.cacheWrite;
  const cacheHitRatioPct =
    cacheDenominator > 0 ? Math.round((totalTokens.cacheRead / cacheDenominator) * 1000) / 10 : 0;

  const dailyActivity = [...dailyMap.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14)
    .map((d) => ({ ...d, costUsd: Math.round(d.costUsd * 100) / 100 }));

  const byModel = [...modelMap.values()]
    .sort((a, b) => b.tokens - a.tokens || b.sessions - a.sessions)
    .slice(0, 10)
    .map((m) => ({ ...m, estimatedCostUsd: Math.round(m.estimatedCostUsd * 100) / 100 }));

  const topTools = [...toolMap.values()].sort((a, b) => b.count - a.count).slice(0, 12);

  // Build 7x24 activity heatmap (Sunday=0 .. Saturday=6, hours 0..23)
  const hourlyHeatmap = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const s of sessions) {
    const d = new Date(s.lastActivityAt);
    if (!Number.isNaN(d.getTime())) {
      const dow = d.getDay();
      const hr = d.getHours();
      hourlyHeatmap[dow][hr] += Math.max(1, Math.min(8, Math.ceil((s.toolCallsCount || 1) / 8)));
    }
  }

  // Error & Retry Radar: sessions with errors or unusually high repeated single-tool counts
  const errorHotspots = sessions
    .filter((s) => s.errorCount > 0 || (s.topTools[0] && s.topTools[0].count >= 25))
    .map((s) => {
      const denom = Math.max(1, s.toolCallsCount);
      const repeated =
        s.topTools[0] && s.topTools[0].count >= 20
          ? `${s.topTools[0].name} ×${s.topTools[0].count}`
          : null;
      return {
        sessionId: s.id,
        provider: s.provider,
        title: s.title,
        project: s.project,
        errorCount: s.errorCount,
        toolCallsCount: s.toolCallsCount,
        errorRatePct: Math.min(100, Math.round((s.errorCount / denom) * 1000) / 10),
        lastActivityAt: s.lastActivityAt,
        repeatedTool: repeated,
      };
    })
    .sort((a, b) => b.errorCount - a.errorCount || b.errorRatePct - a.errorRatePct)
    .slice(0, 8);

  return {
    totalSessions: sessions.length,
    activeSessions,
    totalSubagents,
    totalToolCalls,
    totalErrors,
    totalTokens,
    cacheHitRatioPct,
    totalEstimatedCostUsd: Math.round(totalEstimatedCostUsd * 100) / 100,
    todayEstimatedCostUsd: Math.round(todayEstimatedCostUsd * 100) / 100,
    todaySessions,
    byProvider,
    byModel,
    topTools,
    dailyActivity,
    hourlyHeatmap,
    errorHotspots,
    wasteCheckup: buildWasteCheckup(sessions, rawSessions, system),
    byBranch: buildByBranch(sessions),
  };
}

// ---------------------------------------------------------------------------
// 4B. PROJECT SUBAGENT ARCHITECTURE SCANNER
// ---------------------------------------------------------------------------
function parseAgentMarkdownFile(filePath, scope) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const baseName = path.basename(filePath, path.extname(filePath));
    let name = baseName;
    let description = "";
    let model = null;
    let tools = [];

    const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (fmMatch) {
      const fm = fmMatch[1];
      const nameM = fm.match(/^name:\s*(.+)$/m);
      const descM = fm.match(/^description:\s*(.+)$/m);
      const modelM = fm.match(/^model:\s*(.+)$/m);
      const toolsM = fm.match(/^tools:\s*(.+)$/m);
      if (nameM) name = sanitizeText(nameM[1].replace(/^["']|["']$/g, ""), 60);
      if (descM) description = sanitizeText(descM[1].replace(/^["']|["']$/g, ""), 220);
      if (modelM) model = sanitizeText(modelM[1].replace(/^["']|["']$/g, ""), 40);
      if (toolsM) {
        tools = toolsM[1]
          .replace(/[\[\]"']/g, "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 12);
      }
    }
    if (!description) {
      const body = raw.replace(/^---\r?\n[\s\S]*?\r?\n---/, "").trim();
      description = sanitizeText(body.split(/\r?\n/).find((l) => l.trim() && !l.startsWith("#")) || "", 180);
    }

    return {
      id: `${scope}:${baseName}`,
      name,
      description,
      model,
      tools,
      scope,
    };
  } catch {
    return null;
  }
}

function scanAgentsInDir(dir, scope) {
  if (!dir || !fs.existsSync(dir)) return [];
  const results = [];
  try {
    for (const f of fs.readdirSync(dir)) {
      if (f.endsWith(".md")) {
        const parsed = parseAgentMarkdownFile(path.join(dir, f), scope);
        if (parsed) results.push(parsed);
      }
    }
  } catch {}
  return results;
}

function scanProjectWorkspaceMetadata(cwd) {
  const configuredAgents = [];
  const skillsSet = new Set();
  const instructionFiles = [];

  if (!cwd || !fs.existsSync(cwd)) {
    return { configuredAgents, skills: [], instructionFiles };
  }

  for (const agentDir of [
    path.join(cwd, ".claude", "agents"),
    path.join(cwd, "agents"),
    path.join(cwd, ".agents", "agents"),
  ]) {
    configuredAgents.push(...scanAgentsInDir(agentDir, "project"));
  }

  for (const skillDir of [
    path.join(cwd, ".claude", "skills"),
    path.join(cwd, ".agents", "skills"),
    path.join(cwd, "skills"),
  ]) {
    if (!fs.existsSync(skillDir)) continue;
    try {
      for (const entry of fs.readdirSync(skillDir)) {
        if (!entry.startsWith(".")) skillsSet.add(entry);
      }
    } catch {}
  }

  for (const doc of ["CLAUDE.md", "AGENTS.md", ".claude/CLAUDE.md"]) {
    if (fs.existsSync(path.join(cwd, doc))) instructionFiles.push(doc);
  }

  return {
    configuredAgents: configuredAgents.slice(0, 16),
    skills: [...skillsSet].sort().slice(0, 30),
    instructionFiles,
  };
}

function buildProjectsArchitecture(sessionsWithCwd) {
  const globalAgents = scanAgentsInDir(
    path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "agents"),
    "global"
  );

  const map = new Map();
  for (const s of sessionsWithCwd) {
    const key = s.project || "workspace";
    const entry = map.get(key) || {
      id: key.toLowerCase().replace(/[^a-z0-9_-]+/g, "-"),
      name: key,
      cwds: new Set(),
      providers: new Set(),
      sessionsCount: 0,
      activeSessions: 0,
      subagentsCount: 0,
      totalToolCalls: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      lastActivityAt: s.lastActivityAt,
      toolMap: new Map(),
    };

    if (s._cwd) entry.cwds.add(s._cwd);
    entry.providers.add(s.provider);
    entry.sessionsCount++;
    if (s.lane === "active" || s.lane === "waiting") entry.activeSessions++;
    entry.subagentsCount += s.subagents.length;
    entry.totalToolCalls += s.toolCallsCount;
    entry.totalTokens += s.tokens.total;
    entry.estimatedCostUsd += s.estimatedCostUsd;
    if (new Date(s.lastActivityAt).getTime() > new Date(entry.lastActivityAt).getTime()) {
      entry.lastActivityAt = s.lastActivityAt;
    }
    for (const t of s.topTools) {
      entry.toolMap.set(t.name, (entry.toolMap.get(t.name) || 0) + t.count);
    }
    map.set(key, entry);
  }

  const projects = [];
  for (const entry of map.values()) {
    // Find first existing cwd on disk to read its static skills/agents
    let meta = { configuredAgents: [], skills: [], instructionFiles: [] };
    for (const cwd of entry.cwds) {
      if (cwd && fs.existsSync(cwd)) {
        meta = scanProjectWorkspaceMetadata(cwd);
        break;
      }
    }

    projects.push({
      id: entry.id,
      name: entry.name,
      providers: [...entry.providers],
      sessionsCount: entry.sessionsCount,
      activeSessions: entry.activeSessions,
      subagentsCount: entry.subagentsCount,
      totalToolCalls: entry.totalToolCalls,
      totalTokens: entry.totalTokens,
      estimatedCostUsd: Math.round(entry.estimatedCostUsd * 100) / 100,
      lastActivityAt: entry.lastActivityAt,
      configuredAgents: meta.configuredAgents,
      skills: meta.skills,
      instructionFiles: meta.instructionFiles,
      topTools: [...entry.toolMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name, count]) => ({ name, count })),
    });
  }

  projects.sort(
    (a, b) =>
      b.subagentsCount - a.subagentsCount ||
      new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
  );

  return { projects, globalAgents };
}

// ---------------------------------------------------------------------------
// CURSOR IDE COLLECTOR (Quota + Local Sessions)
// ---------------------------------------------------------------------------
const ALL_PROVIDER_IDS = ["claude", "codex", "antigravity", "cursor", "gemini-cli", "opencode"];
const DEFAULT_PROVIDER_IDS = ["claude", "codex", "antigravity"];

function readEnvLocalValue(key) {
  try {
    const envPath = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "..",
      ".env.local"
    );
    if (!fs.existsSync(envPath)) return "";
    const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      if (line.slice(0, eq).trim() !== key) continue;
      return line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    }
  } catch {}
  return "";
}

function getConfiguredProviders() {
  const envRaw =
    process.env.ENABLED_PROVIDERS ||
    process.env.NEXT_PUBLIC_ENABLED_PROVIDERS ||
    readEnvLocalValue("ENABLED_PROVIDERS") ||
    readEnvLocalValue("NEXT_PUBLIC_ENABLED_PROVIDERS") ||
    "";
  if (envRaw.trim()) {
    const ids = envRaw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s) => ALL_PROVIDER_IDS.includes(s));
    if (ids.length > 0) return [...new Set(ids)];
  }
  try {
    const cfgPath = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "..",
      "agentic-os.config.json"
    );
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      if (Array.isArray(cfg.enabledProviders)) {
        const ids = cfg.enabledProviders
          .map((s) => String(s).trim().toLowerCase())
          .filter((s) => ALL_PROVIDER_IDS.includes(s));
        if (ids.length > 0) return [...new Set(ids)];
      }
    }
  } catch {}
  return [...DEFAULT_PROVIDER_IDS];
}

function getCursorStateDbPath() {
  if (process.platform === "win32") {
    return path.join(
      process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
      "Cursor",
      "User",
      "globalStorage",
      "state.vscdb"
    );
  }
  if (process.platform === "darwin") {
    return path.join(
      os.homedir(),
      "Library",
      "Application Support",
      "Cursor",
      "User",
      "globalStorage",
      "state.vscdb"
    );
  }
  return path.join(os.homedir(), ".config", "Cursor", "User", "globalStorage", "state.vscdb");
}

function extractJwtSub(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length < 2) return null;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

async function readCursorAuthFromStateDb() {
  const dbPath = getCursorStateDbPath();
  if (!fs.existsSync(dbPath)) return null;
  try {
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(dbPath, { open: true, readOnly: true });
    try {
      const row = db
        .prepare("SELECT value FROM ItemTable WHERE key = ? LIMIT 1")
        .get("cursorAuth/accessToken");
      const token = row && typeof row.value === "string" ? row.value.trim() : "";
      if (!token) return null;
      return { token, userId: extractJwtSub(token) };
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function collectCursorQuota() {
  const now = new Date().toISOString();
  const envCookie = (process.env.CURSOR_SESSION_TOKEN || "").trim();
  let cookieHeader = "";
  let userId = null;

  if (envCookie) {
    // Support either raw WorkosCursorSessionToken value or "<userId>%3A%3A<jwt>"
    let decoded = envCookie;
    try {
      decoded = decodeURIComponent(envCookie);
    } catch {
      decoded = envCookie;
    }
    if (decoded.includes("::")) {
      userId = decoded.split("::")[0];
    }
    cookieHeader = `WorkosCursorSessionToken=${envCookie}`;
  } else {
    const localAuth = await readCursorAuthFromStateDb();
    if (localAuth?.token && localAuth?.userId) {
      userId = localAuth.userId;
      cookieHeader = `WorkosCursorSessionToken=${encodeURIComponent(`${localAuth.userId}::${localAuth.token}`)}`;
    }
  }

  if (!cookieHeader || !userId) {
    return {
      provider: "cursor",
      name: "Cursor IDE",
      status: "signed_out",
      plan: null,
      error: null,
      hint: "התחבר ב-Cursor IDE או הגדר CURSOR_SESSION_TOKEN ב-.env.local כדי להציג מכסות Cursor.",
      fiveHour: null,
      weekly: null,
      breakdowns: [],
      fetchedAt: now,
    };
  }

  try {
    const usageUrl = `https://www.cursor.com/api/usage?user=${encodeURIComponent(userId)}`;
    const res = await fetch(usageUrl, {
      method: "GET",
      redirect: "error",
      headers: {
        Accept: "application/json",
        Cookie: cookieHeader,
      },
      signal: AbortSignal.timeout(12000),
    });

    if (res.status === 401 || res.status === 403) {
      return {
        provider: "cursor",
        name: "Cursor IDE",
        status: "signed_out",
        plan: null,
        error: `Cursor session token expired (HTTP ${res.status})`,
        hint: "התחבר מחדש ב-Cursor IDE או עדכן את CURSOR_SESSION_TOKEN ב-.env.local.",
        fiveHour: null,
        weekly: null,
        breakdowns: [],
        fetchedAt: now,
      };
    }

    if (!res.ok) {
      return {
        provider: "cursor",
        name: "Cursor IDE",
        status: "error",
        plan: null,
        error: `HTTP ${res.status}`,
        hint: null,
        fiveHour: null,
        weekly: null,
        breakdowns: [],
        fetchedAt: now,
      };
    }

    const data = await res.json();
    const primary = data["gpt-4"] || data["gpt-4o"] || data.fast || null;
    const usedCount = Number(primary?.numRequests ?? primary?.numRequestsTotal ?? 0);
    const maxCount = Number(primary?.maxRequestUsage ?? 500);
    const usedPct = maxCount > 0 ? clampPercent((usedCount / maxCount) * 100) : 0;

    let resetsAt = null;
    if (typeof data.startOfMonth === "string") {
      const start = new Date(data.startOfMonth);
      if (!Number.isNaN(start.getTime())) {
        const nextReset = new Date(start);
        nextReset.setUTCMonth(nextReset.getUTCMonth() + 1);
        resetsAt = nextReset.toISOString();
      }
    }

    const monthlyBucket = makeBucketFromUsed(usedPct, resetsAt, "חודשי", `${usedCount} / ${maxCount} בקשות`);
    const breakdowns = [];
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && typeof v.numRequests === "number" && k !== "gpt-4") {
        const m = Number(v.maxRequestUsage || 0);
        const u = m > 0 ? clampPercent((v.numRequests / m) * 100) : 0;
        breakdowns.push({
          id: k,
          label: `${k} (${v.numRequests}${m > 0 ? `/${m}` : ""})`,
          usedPercent: u,
          remainingPercent: clampPercent(100 - u),
          resetsAt,
        });
      }
    }

    return {
      provider: "cursor",
      name: "Cursor IDE",
      status: "ok",
      plan: primary?.maxRequestUsage ? (maxCount >= 500 ? "Pro" : "Hobby") : "Cursor",
      error: null,
      hint: null,
      fiveHour: monthlyBucket,
      weekly: monthlyBucket,
      breakdowns: breakdowns.slice(0, 6),
      creditsInfo: {
        available: Math.max(0, maxCount - usedCount),
        unit: "requests",
        enabled: true,
        label: `${usedCount} / ${maxCount} requests`,
      },
      fetchedAt: now,
    };
  } catch (err) {
    return {
      provider: "cursor",
      name: "Cursor IDE",
      status: "error",
      plan: null,
      error: err.message,
      hint: null,
      fiveHour: null,
      weekly: null,
      breakdowns: [],
      fetchedAt: now,
    };
  }
}

async function scanCursorSessions(isCursorRunning) {
  const dbPath = getCursorStateDbPath();
  if (!fs.existsSync(dbPath)) return [];
  const sessions = [];
  try {
    const wsStorageDir = path.join(path.dirname(path.dirname(dbPath)), "workspaceStorage");
    if (!fs.existsSync(wsStorageDir)) return [];
    const entries = fs
      .readdirSync(wsStorageDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => {
        const wsJson = path.join(wsStorageDir, e.name, "workspace.json");
        try {
          if (!fs.existsSync(wsJson)) return null;
          const st = fs.statSync(wsJson);
          return { id: e.name, file: wsJson, mtimeMs: st.mtimeMs };
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => b.mtimeMs - a.mtimeMs)
      .slice(0, 8);

    for (const item of entries) {
      try {
        const info = JSON.parse(fs.readFileSync(item.file, "utf8"));
        const rawFolder = typeof info.folder === "string" ? decodeURIComponent(info.folder) : "";
        const project = extractProjectName(rawFolder.replace(/^file:\/\/\/?/, "")) || "cursor-workspace";
        const lastActivityAt = new Date(item.mtimeMs).toISOString();
        sessions.push({
          id: `cursor-${item.id.slice(0, 12)}`,
          provider: "cursor",
          title: sanitizeText(`Cursor Workspace · ${project}`, 120),
          project,
          _cwd: null,
          gitBranch: null,
          model: "cursor-composer",
          lane: classifyLane(item.mtimeMs, false, isCursorRunning),
          startedAt: lastActivityAt,
          lastActivityAt,
          durationSec: 0,
          turnsCount: 0,
          toolCallsCount: 0,
          errorCount: 0,
          topTools: [],
          tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, total: 0 },
          estimatedCostUsd: 0,
          subagents: [],
          timeline: [],
        });
      } catch {}
    }
  } catch {}
  return sessions;
}

// ---------------------------------------------------------------------------
// OPTIONAL PROVIDERS: Gemini CLI & OpenCode (session-based local telemetry)
// ---------------------------------------------------------------------------
export async function collectGeminiCliQuota() {
  const now = new Date().toISOString();
  const dir = path.join(os.homedir(), ".gemini", "tmp");
  const exists = fs.existsSync(dir);
  return {
    provider: "gemini-cli",
    name: "Gemini CLI",
    status: exists ? "ok" : "signed_out",
    plan: "CLI",
    error: null,
    hint: exists ? null : "Install/sign in to Gemini CLI (`gemini`) to monitor local sessions.",
    fiveHour: null,
    weekly: null,
    breakdowns: [],
    creditsInfo: { available: null, unit: "sessions", enabled: false, label: exists ? "Local sessions" : "Not detected" },
    fetchedAt: now,
  };
}

function scanGeminiCliSessions() {
  const dir = path.join(os.homedir(), ".gemini", "tmp");
  if (!fs.existsSync(dir)) return [];
  const files = [];
  collectFilesRecursive(dir, ".json", files, 0, 3);
  return files
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .slice(0, 10)
    .map((f, idx) => ({
      id: `gemini-cli:${path.basename(f.file, ".json")}:${idx}`,
      provider: "gemini-cli",
      title: `Gemini CLI · ${path.basename(path.dirname(f.file))}`,
      project: path.basename(path.dirname(f.file)) || "workspace",
      _cwd: null,
      gitBranch: null,
      model: "gemini-cli",
      lane: classifyLane(f.mtimeMs, false, false),
      startedAt: new Date(f.birthtimeMs).toISOString(),
      lastActivityAt: new Date(f.mtimeMs).toISOString(),
      durationSec: 0,
      turnsCount: 1,
      toolCallsCount: 0,
      errorCount: 0,
      topTools: [],
      tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, total: 0 },
      estimatedCostUsd: 0,
      subagents: [],
      timeline: [],
    }));
}

export async function collectOpenCodeQuota() {
  const now = new Date().toISOString();
  const dirs = [
    path.join(os.homedir(), ".local", "share", "opencode"),
    path.join(os.homedir(), ".opencode"),
  ];
  const found = dirs.find((d) => fs.existsSync(d));
  return {
    provider: "opencode",
    name: "OpenCode",
    status: found ? "ok" : "signed_out",
    plan: "CLI",
    error: null,
    hint: found ? null : "Install OpenCode to monitor local agent sessions.",
    fiveHour: null,
    weekly: null,
    breakdowns: [],
    creditsInfo: { available: null, unit: "sessions", enabled: false, label: found ? "Local sessions" : "Not detected" },
    fetchedAt: now,
  };
}

function scanOpenCodeSessions() {
  const dirs = [
    path.join(os.homedir(), ".local", "share", "opencode"),
    path.join(os.homedir(), ".opencode"),
  ];
  const found = dirs.find((d) => fs.existsSync(d));
  if (!found) return [];
  const files = [];
  collectFilesRecursive(found, ".json", files, 0, 3);
  return files
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .slice(0, 10)
    .map((f, idx) => ({
      id: `opencode:${path.basename(f.file, ".json")}:${idx}`,
      provider: "opencode",
      title: `OpenCode · ${path.basename(f.file, ".json").slice(0, 24)}`,
      project: path.basename(path.dirname(f.file)) || "workspace",
      _cwd: null,
      gitBranch: null,
      model: "opencode",
      lane: classifyLane(f.mtimeMs, false, false),
      startedAt: new Date(f.birthtimeMs).toISOString(),
      lastActivityAt: new Date(f.mtimeMs).toISOString(),
      durationSec: 0,
      turnsCount: 1,
      toolCallsCount: 0,
      errorCount: 0,
      topTools: [],
      tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, total: 0 },
      estimatedCostUsd: 0,
      subagents: [],
      timeline: [],
    }));
}

function safeListNames(dirPath, maxItems = 30) {
  if (!fs.existsSync(dirPath)) return [];
  try {
    return fs
      .readdirSync(dirPath, { withFileTypes: true })
      .map((e) => e.name.replace(/\.(md|toml|json|yaml|yml)$/i, ""))
      .filter((n) => n && !n.startsWith("."))
      .slice(0, maxItems);
  } catch {
    return [];
  }
}

function safeFileSizeKb(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return Math.round((fs.statSync(filePath).size / 1024) * 10) / 10;
  } catch {
    return null;
  }
}

function collectConfigInventory(enabledProviders) {
  const home = os.homedir();
  const has = (id) => enabledProviders.includes(id);
  const out = [];

  if (has("claude")) {
    const claudeDir = process.env.CLAUDE_CONFIG_DIR || path.join(home, ".claude");
    const settingsPath = path.join(claudeDir, "settings.json");
    let defaultModel = null;
    let approvalMode = null;
    let hookEvents = [];
    let plugins = [];
    if (fs.existsSync(settingsPath)) {
      try {
        const j = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
        if (typeof j.model === "string") defaultModel = j.model.slice(0, 80);
        if (typeof j.permissions?.defaultMode === "string") approvalMode = j.permissions.defaultMode.slice(0, 40);
        if (j.hooks && typeof j.hooks === "object") hookEvents = Object.keys(j.hooks).slice(0, 20);
        if (j.enabledPlugins && typeof j.enabledPlugins === "object") {
          plugins = Object.entries(j.enabledPlugins)
            .filter(([, v]) => Boolean(v))
            .map(([k]) => k.slice(0, 60))
            .slice(0, 24);
        }
      } catch {}
    }
    const mcpServers = [];
    const claudeJson = path.join(home, ".claude.json");
    if (fs.existsSync(claudeJson)) {
      try {
        const j = JSON.parse(fs.readFileSync(claudeJson, "utf8"));
        if (j.mcpServers && typeof j.mcpServers === "object") {
          for (const k of Object.keys(j.mcpServers).slice(0, 24)) mcpServers.push(k);
        }
      } catch {}
    }
    const skills = safeListNames(path.join(claudeDir, "skills"), 40);
    const agents = safeListNames(path.join(claudeDir, "agents"), 30);
    const commands = safeListNames(path.join(claudeDir, "commands"), 30);
    const rules = safeListNames(path.join(claudeDir, "rules"), 30);
    const memoryFiles = [];
    const cmSize = safeFileSizeKb(path.join(claudeDir, "CLAUDE.md"));
    if (cmSize !== null) memoryFiles.push({ name: "CLAUDE.md", sizeKb: cmSize });

    out.push({
      provider: "claude",
      installed: fs.existsSync(claudeDir),
      configFile: fs.existsSync(settingsPath) ? "settings.json" : null,
      defaultModel,
      sandboxPolicy: null,
      approvalMode,
      reasoningEffort: null,
      hooksCount: hookEvents.length,
      hookEvents,
      skillsCount: skills.length,
      skills,
      agentsCount: agents.length,
      agents,
      commandsCount: commands.length,
      commands,
      rulesCount: rules.length,
      rules,
      mcpServers,
      plugins,
      memoryFiles,
    });
  }

  if (has("codex")) {
    const codexCandidates = [
      process.env.CODEX_HOME || path.join(home, ".codex"),
      ...String(process.env.CODEX_EXTRA_DIRS || "").split(path.delimiter).map((s) => s.trim()).filter(Boolean),
    ];
    const codexDir = codexCandidates.find((d) => fs.existsSync(path.join(d, "config.toml"))) || codexCandidates[0];
    const tomlPath = path.join(codexDir, "config.toml");
    let defaultModel = null;
    let sandboxPolicy = null;
    let approvalMode = null;
    let reasoningEffort = null;
    const mcpServers = [];
    if (fs.existsSync(tomlPath)) {
      try {
        const lines = fs.readFileSync(tomlPath, "utf8").split(/\r?\n/);
        for (const raw of lines) {
          const l = raw.trim();
          const sec = l.match(/^\[mcp_servers\.([A-Za-z0-9_"-]+)\]/);
          if (sec) mcpServers.push(sec[1].replace(/"/g, ""));
          const m = l.match(/^model\s*=\s*"([^"]+)"/);
          if (m && !defaultModel) defaultModel = m[1].slice(0, 80);
          const r = l.match(/^model_reasoning_effort\s*=\s*"([^"]+)"/);
          if (r && !reasoningEffort) reasoningEffort = r[1].slice(0, 40);
          const s = l.match(/^(?:sandbox_mode|sandbox_policy)\s*=\s*"([^"]+)"/);
          if (s && !sandboxPolicy) sandboxPolicy = s[1].slice(0, 40);
          const a = l.match(/^approval_policy\s*=\s*"([^"]+)"/);
          if (a && !approvalMode) approvalMode = a[1].slice(0, 40);
        }
      } catch {}
    }
    const skills = safeListNames(path.join(codexDir, "skills"), 40);
    const agents = safeListNames(path.join(codexDir, "agents"), 30);
    const rules = safeListNames(path.join(codexDir, "rules"), 30);
    const memoryFiles = [];
    const amSize = safeFileSizeKb(path.join(codexDir, "AGENTS.md"));
    if (amSize !== null) memoryFiles.push({ name: "AGENTS.md", sizeKb: amSize });

    out.push({
      provider: "codex",
      installed: fs.existsSync(codexDir),
      configFile: fs.existsSync(tomlPath) ? "config.toml" : null,
      defaultModel,
      sandboxPolicy,
      approvalMode,
      reasoningEffort,
      hooksCount: 0,
      hookEvents: [],
      skillsCount: skills.length,
      skills,
      agentsCount: agents.length,
      agents,
      commandsCount: 0,
      commands: [],
      rulesCount: rules.length,
      rules,
      mcpServers: mcpServers.slice(0, 24),
      plugins: [],
      memoryFiles,
    });
  }

  if (has("antigravity")) {
    const agyDir = path.join(home, ".gemini", "antigravity");
    const skills = [
      ...new Set([
        ...safeListNames(path.join(home, ".agents", "skills"), 30),
        ...safeListNames(path.join(agyDir, "builtin", "skills"), 30),
      ]),
    ].slice(0, 40);
    const plugins = safeListNames(path.join(agyDir, "plugins"), 24);
    out.push({
      provider: "antigravity",
      installed: fs.existsSync(agyDir),
      configFile: null,
      defaultModel: "gemini",
      sandboxPolicy: null,
      approvalMode: null,
      reasoningEffort: null,
      hooksCount: 0,
      hookEvents: [],
      skillsCount: skills.length,
      skills,
      agentsCount: 0,
      agents: [],
      commandsCount: 0,
      commands: [],
      rulesCount: 0,
      rules: [],
      mcpServers: [],
      plugins,
      memoryFiles: [],
    });
  }

  if (has("cursor")) {
    const cursorDir = path.join(home, ".cursor");
    const hooksPath = path.join(cursorDir, "hooks.json");
    let hookEvents = [];
    if (fs.existsSync(hooksPath)) {
      try {
        const j = JSON.parse(fs.readFileSync(hooksPath, "utf8"));
        if (j?.hooks && typeof j.hooks === "object") hookEvents = Object.keys(j.hooks).slice(0, 20);
      } catch {}
    }
    const mcpServers = [];
    const cursorMcp = path.join(cursorDir, "mcp.json");
    if (fs.existsSync(cursorMcp)) {
      try {
        const j = JSON.parse(fs.readFileSync(cursorMcp, "utf8"));
        if (j?.mcpServers && typeof j.mcpServers === "object") {
          for (const k of Object.keys(j.mcpServers).slice(0, 24)) mcpServers.push(k);
        }
      } catch {}
    }
    out.push({
      provider: "cursor",
      installed: fs.existsSync(cursorDir),
      configFile: fs.existsSync(hooksPath) ? "hooks.json" : null,
      defaultModel: null,
      sandboxPolicy: null,
      approvalMode: null,
      reasoningEffort: null,
      hooksCount: hookEvents.length,
      hookEvents,
      skillsCount: 0,
      skills: [],
      agentsCount: 0,
      agents: [],
      commandsCount: 0,
      commands: [],
      rulesCount: 0,
      rules: [],
      mcpServers,
      plugins: [],
      memoryFiles: [],
    });
  }

  return out;
}

// ---------------------------------------------------------------------------
// MAIN COLLECTOR
// ---------------------------------------------------------------------------
export async function collectAll(source = "local") {
  const enabledProviders = getConfiguredProviders();
  const has = (id) => enabledProviders.includes(id);
  const sessionCache = readSessionCache();

  const [claude, codex, antigravity, cursor, geminiCli, opencode, system] = await Promise.all([
    has("claude") ? collectClaudeQuota() : Promise.resolve(null),
    has("codex") ? collectCodexQuota() : Promise.resolve(null),
    has("antigravity") ? collectAntigravityQuota() : Promise.resolve(null),
    has("cursor") ? collectCursorQuota() : Promise.resolve(null),
    has("gemini-cli") ? collectGeminiCliQuota() : Promise.resolve(null),
    has("opencode") ? collectOpenCodeQuota() : Promise.resolve(null),
    collectSystemTelemetry(),
  ]);

  const isClaudeRunning = system.processes.some((p) => p.category === "claude");
  const isCodexRunning = system.processes.some((p) => p.category === "codex");
  const isAgyRunning = system.processes.some((p) => p.category === "antigravity");
  const isCursorRunning = system.processes.some((p) => p.category === "cursor");

  const cursorSessions = has("cursor") ? await scanCursorSessions(isCursorRunning) : [];

  const rawSessions = [
    ...(has("claude") ? scanClaudeSessions(isClaudeRunning, sessionCache) : []),
    ...(has("codex") ? scanCodexSessions(isCodexRunning, sessionCache) : []),
    ...(has("antigravity") ? scanAntigravitySessions(isAgyRunning) : []),
    ...cursorSessions,
    ...(has("gemini-cli") ? scanGeminiCliSessions() : []),
    ...(has("opencode") ? scanOpenCodeSessions() : []),
  ]
    .sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime())
    .slice(0, 50);

  writeSessionCache(sessionCache);

  const { projects, globalAgents } = buildProjectsArchitecture(rawSessions);

  // Strip internal local _cwd path before returning/uploading (never leak filesystem paths to cloud)
  const sessions = rawSessions.map(({ _cwd, ...rest }) => rest);

  const analytics = buildAnalytics(sessions, rawSessions, system);

  const providers = {};
  if (claude) providers.claude = claude;
  if (codex) providers.codex = codex;
  if (antigravity) providers.antigravity = antigravity;
  if (cursor) providers.cursor = cursor;
  if (geminiCli) providers["gemini-cli"] = geminiCli;
  if (opencode) providers.opencode = opencode;

  let availableModels = [];
  let missions = [];
  let ledgerSummary = [];
  let spawnTrees = [];
  try {
    availableModels = discoverAvailableModels({
      snapshotProviders: providers,
      enabledProviders,
    });
  } catch {
    // non-fatal
  }
  try {
    missions = listRecentMissions(15);
  } catch {
    // non-fatal
  }
  try {
    ledgerSummary = await getLedgerSummary(25);
  } catch {
    // non-fatal
  }
  try {
    spawnTrees = readSpawnTreesFromHistoryDb(12);
  } catch {
    // non-fatal
  }
  let configInventory = [];
  try {
    configInventory = collectConfigInventory(enabledProviders);
  } catch {
    // non-fatal
  }

  return {
    version: 2,
    updatedAt: new Date().toISOString(),
    source,
    enabledProviders,
    providers,
    sessions,
    projects,
    globalAgents,
    system,
    analytics,
    availableModels,
    missions,
    ledgerSummary,
    spawnTrees,
    configInventory,
  };
}

// CLI entrypoint
if (
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")).toLowerCase()
) {
  const snapshot = await collectAll("local");
  const summary = {};
  for (const [k, v] of Object.entries(snapshot.providers)) {
    summary[k] = {
      status: v.status,
      fiveHour: v.fiveHour?.usedPercent ?? null,
      weekly: v.weekly?.usedPercent ?? null,
    };
  }
  console.log(
    JSON.stringify(
      {
        updatedAt: snapshot.updatedAt,
        enabledProviders: snapshot.enabledProviders,
        providers: summary,
        sessionsCount: snapshot.sessions.length,
        liveProcesses: snapshot.system.processes.length,
        analytics: {
          totalSessions: snapshot.analytics.totalSessions,
          activeSessions: snapshot.analytics.activeSessions,
          totalSubagents: snapshot.analytics.totalSubagents,
          totalToolCalls: snapshot.analytics.totalToolCalls,
          cacheHitRatioPct: snapshot.analytics.cacheHitRatioPct,
          totalEstimatedCostUsd: snapshot.analytics.totalEstimatedCostUsd,
        },
      },
      null,
      2
    )
  );
  process.exit(0);
}
