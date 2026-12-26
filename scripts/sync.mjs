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

const snapshot = await collectAll("sync");

// Always save local cache too so localhost dashboard stays instant
const localCachePath = path.join(projectRoot, ".usage-cache.json");
try {
  fs.writeFileSync(localCachePath, JSON.stringify(snapshot, null, 2), "utf8");
} catch (err) {
  console.error("[sync] Failed to write local cache:", err.message);
}

if (!syncUrl || !syncSecret) {
  console.error(
    "[sync] Missing DASHBOARD_SYNC_URL or SYNC_SECRET in .env.local — saved local cache only."
  );
  process.exit(1);
}

const endpoint = syncUrl.replace(/\/+$/, "") + "/api/usage";
const parsedEndpoint = new URL(endpoint);
const isLocalHost = ["localhost", "127.0.0.1"].includes(parsedEndpoint.hostname);
if (parsedEndpoint.protocol !== "https:" && !isLocalHost) {
  console.error("[sync] Refusing to push SYNC_SECRET over non-HTTPS remote URL:", endpoint);
  process.exit(1);
}
console.log(`[sync] Pushing snapshot (${snapshot.updatedAt}) to ${endpoint} ...`);

const res = await fetch(endpoint, {
  method: "POST",
  redirect: "error",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${syncSecret}`,
  },
  body: JSON.stringify(snapshot),
  signal: AbortSignal.timeout(20000),
});

if (!res.ok) {
  const text = await res.text().catch(() => "");
  console.error(`[sync] Push failed: HTTP ${res.status} ${text.slice(0, 300)}`);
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

// Incremental Local History Lake indexing + separate cloud push (non-fatal)
if (!process.argv.includes("--no-history")) {
  try {
    const historyPayload = await indexLocalHistory({ snapshot, projectRoot });
    if (historyPayload) {
      const historyEndpoint = syncUrl.replace(/\/+$/, "") + "/api/history";
      const hRes = await fetch(historyEndpoint, {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${syncSecret}`,
        },
        body: JSON.stringify(historyPayload),
        signal: AbortSignal.timeout(25000),
      });
      if (hRes.ok) {
        const hJson = await hRes.json().catch(() => ({}));
        console.log(
          `[sync] History Lake synced! indexed=${hJson.totalIndexedSessions ?? historyPayload.totalIndexedSessions} | days=${hJson.dailyRollupsCount ?? historyPayload.dailyRollups.length}`
        );
      } else {
        console.error(`[sync] History Lake push skipped (HTTP ${hRes.status}).`);
      }
    }
  } catch (err) {
    console.error("[sync] History Lake sync error (non-fatal):", err.message);
  }
}
process.exit(0);
