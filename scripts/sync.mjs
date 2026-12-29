import crypto from "node:crypto";
import dns from "node:dns/promises";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateAndSendAlerts } from "./alerts.mjs";
import { collectAll } from "./collect.mjs";
import { indexLocalHistory } from "./index-history.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(projectRoot, ".env.local"));
loadEnvFile(path.join(projectRoot, ".env"));

const syncUrl = process.env.DASHBOARD_SYNC_URL;
const syncSecret = process.env.SYNC_SECRET;

async function waitForDns(hostname, delaysMs = [0, 3000, 5000, 7000, 7000, 8000]) {
  for (let i = 0; i < delaysMs.length; i++) {
    if (delaysMs[i] > 0) await new Promise((r) => setTimeout(r, delaysMs[i]));
    try {
      await dns.lookup(hostname);
      return true;
    } catch {
      // network/DNS still coming up (e.g. wake from sleep)
    }
  }
  return false;
}

async function fetchWithRetry(url, options, { attempts = 3, baseDelayMs = 3000, timeoutMs = 20000 } = {}) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if ((res.status === 502 || res.status === 504) && i < attempts - 1) {
        await new Promise((r) => setTimeout(r, baseDelayMs * (i + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, baseDelayMs * (i + 1)));
      }
    }
  }
  throw lastErr;
}

let endpoint = null;
let parsedEndpoint = null;
let isLocalHost = false;
if (syncUrl && syncSecret) {
  endpoint = syncUrl.replace(/\/+$/, "") + "/api/usage";
  parsedEndpoint = new URL(endpoint);
  isLocalHost = ["localhost", "127.0.0.1"].includes(parsedEndpoint.hostname);
  if (parsedEndpoint.protocol !== "https:" && !isLocalHost) {
    console.error("[sync] Refusing to push SYNC_SECRET over non-HTTPS remote URL:", endpoint);
    process.exit(1);
  }
  if (!isLocalHost) {
    const ready = await waitForDns(parsedEndpoint.hostname);
    if (!ready) {
      console.log(`[sync] Offline (DNS unavailable for ${parsedEndpoint.hostname}) — skipping run cleanly.`);
      process.exit(0);
    }
  }
}

const snapshot = await collectAll("sync");

// Always save local cache too so localhost dashboard stays instant
const localCachePath = path.join(projectRoot, ".usage-cache.json");
try {
  fs.writeFileSync(localCachePath, JSON.stringify(snapshot, null, 2), "utf8");
} catch (err) {
  console.error("[sync] Failed to write local cache:", err.message);
}

if (!endpoint || !syncSecret) {
  console.error(
    "[sync] Missing DASHBOARD_SYNC_URL or SYNC_SECRET in .env.local — saved local cache only."
  );
  process.exit(1);
}

console.log(`[sync] Pushing snapshot (${snapshot.updatedAt}) to ${endpoint} ...`);

const res = await fetchWithRetry(
  endpoint,
  {
    method: "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${syncSecret}`,
    },
    body: JSON.stringify(snapshot),
  },
  { attempts: 3, baseDelayMs: 3000, timeoutMs: 20000 }
);

if (!res.ok) {
  if (res.status === 503) {
    console.error("[sync] Storage unavailable (HTTP 503) — aborting cleanly.");
  } else {
    const text = await res.text().catch(() => "");
    console.error(`[sync] Push failed: HTTP ${res.status} ${text.slice(0, 300)}`);
  }
  process.exit(1);
}

const result = await res.json().catch(() => ({}));
const statusLine = Object.entries(snapshot.providers || {})
  .map(([id, p]) => `${id}=${p?.status ?? "unknown"}`)
  .join(", ");
console.log(`[sync] Success! Providers: ${statusLine} | history=${result.historyCount ?? "?"}`);

try {
  const alertRes = await evaluateAndSendAlerts(snapshot, projectRoot);
  if (alertRes?.sent > 0) {
    console.log(`[sync] Sent ${alertRes.sent} alert transition(s).`);
  }
} catch (err) {
  console.error("[sync] Alert dispatch error (non-fatal):", err.message);
}

// Incremental Local History Lake indexing + separate cloud push (at most once every 6 hours & only if changed)
const HISTORY_PUSH_INTERVAL_MS = 6 * 60 * 60 * 1000;
const historyStatePath = path.join(projectRoot, ".history-sync-state.json");

function readHistorySyncState() {
  try {
    if (!fs.existsSync(historyStatePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(historyStatePath, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeHistorySyncState(state) {
  try {
    fs.writeFileSync(historyStatePath, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // non-fatal
  }
}

if (!process.argv.includes("--no-history")) {
  try {
    const forceHistory = process.argv.includes("--force-history");
    const prevState = readHistorySyncState();
    const lastMs = prevState.lastPushedAt ? new Date(prevState.lastPushedAt).getTime() : 0;
    const elapsedMs = lastMs > 0 && !Number.isNaN(lastMs) ? Date.now() - lastMs : Infinity;

    if (!forceHistory && elapsedMs < HISTORY_PUSH_INTERVAL_MS) {
      const hrsAgo = (elapsedMs / 3_600_000).toFixed(1);
      console.log(`[sync] History Lake push skipped (last synced ${hrsAgo}h ago; 6h interval).`);
    } else {
      const historyPayload = await indexLocalHistory({ snapshot, projectRoot });
      if (historyPayload) {
        const { updatedAt: _u, ...comparable } = historyPayload;
        const hash = crypto
          .createHash("sha256")
          .update(JSON.stringify(comparable))
          .digest("hex");

        if (!forceHistory && prevState.hash && prevState.hash === hash) {
          console.log("[sync] History Lake unchanged apart from updatedAt — skipping push.");
          writeHistorySyncState({ lastPushedAt: new Date().toISOString(), hash });
        } else {
          const historyEndpoint = syncUrl.replace(/\/+$/, "") + "/api/history";
          const hRes = await fetchWithRetry(
            historyEndpoint,
            {
              method: "POST",
              redirect: "error",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${syncSecret}`,
              },
              body: JSON.stringify(historyPayload),
            },
            { attempts: 3, baseDelayMs: 3000, timeoutMs: 25000 }
          );
          if (hRes.ok) {
            writeHistorySyncState({ lastPushedAt: new Date().toISOString(), hash });
            const hJson = await hRes.json().catch(() => ({}));
            console.log(
              `[sync] History Lake synced! indexed=${hJson.totalIndexedSessions ?? historyPayload.totalIndexedSessions} | days=${hJson.dailyRollupsCount ?? historyPayload.dailyRollups.length}`
            );
          } else if (hRes.status === 503) {
            console.error("[sync] History Lake push skipped — storage unavailable (HTTP 503).");
          } else {
            console.error(`[sync] History Lake push skipped (HTTP ${hRes.status}).`);
          }
        }
      }
    }
  } catch (err) {
    console.error("[sync] History Lake sync error (non-fatal):", err.message);
  }
}
process.exit(0);
